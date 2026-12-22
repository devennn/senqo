import { and, eq, inArray } from "drizzle-orm";
import { db } from "../db/index.js";
import { listAgentConfigs } from "./agent.js";
import type { AgentConfigRecord } from "../types/repositories.js";
import {
  agentAssets,
  workspaceAssetGroups,
  workspaceContextEntries,
  workspaceContextGroups,
  workspaceHandoffTopicEntries,
  workspaceHandoffTopicGroups,
  workspaceResponseTemplateEntries,
  workspaceResponseTemplateGroups,
} from "../db/schema/index.js";

const scope = "KnowledgeItemsRepository";

/** Matches the frontend staleness rule for knowledge items (90 days). */
export const KNOWLEDGE_ITEM_STALE_DAYS = 90;

export type KnowledgeFactItem = {
  entryId: string;
  groupId: string;
  groupName: string;
  singleton: boolean;
  name: string;
  body: string;
  updatedAt: string;
};

export type KnowledgeFileItem = {
  id: string;
  groupId: string;
  kind: "file" | "doc";
  name: string;
  description: string;
  mimeType: string;
  updatedAt: string;
  singleton: boolean;
};

export type KnowledgeTemplateItem = {
  entryId: string;
  groupId: string;
  groupName: string;
  singleton: boolean;
  question: string;
  answer: string;
  updatedAt: string;
};

export type KnowledgeHandoffItem = {
  entryId: string;
  groupId: string;
  groupName: string;
  singleton: boolean;
  topic: string;
  description: string;
  updatedAt: string;
};

export type KnowledgeItemRow =
  | ({ itemType: "fact" } & KnowledgeFactItem)
  | ({ itemType: "file" } & KnowledgeFileItem)
  | ({ itemType: "template" } & KnowledgeTemplateItem)
  | ({ itemType: "handoff" } & KnowledgeHandoffItem);

export type KnowledgeItemsQuery = {
  query: string;
  needsAttentionOnly: boolean;
  sendableOnly: boolean;
  page: number;
  pageSize: number;
};

export type WorkspaceKnowledgeItemsPage = {
  items: KnowledgeItemRow[];
  total: number;
  attentionTotal: number;
};

type MergedItem =
  | (KnowledgeFactItem & { itemType: "fact"; updatedAtMs: number; needsAttention: boolean })
  | (KnowledgeFileItem & { itemType: "file"; updatedAtMs: number; needsAttention: boolean })
  | (KnowledgeTemplateItem & { itemType: "template"; updatedAtMs: number; needsAttention: boolean })
  | (KnowledgeHandoffItem & { itemType: "handoff"; updatedAtMs: number; needsAttention: boolean });

function calendarDaysSince(from: Date, to: Date): number {
  const utcFrom = Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate());
  const utcTo = Date.UTC(to.getUTCFullYear(), to.getUTCMonth(), to.getUTCDate());
  return Math.round((utcTo - utcFrom) / 86_400_000);
}

function toAssetKind(kind: string): "file" | "doc" {
  return kind === "doc" ? "doc" : "file";
}

function itemName(item: MergedItem): string {
  if (item.itemType === "template") return item.question;
  if (item.itemType === "handoff") return item.topic;
  return item.name;
}

function itemSnippet(item: MergedItem): string {
  if (item.itemType === "fact") return item.body;
  if (item.itemType === "template") return item.answer;
  if (item.itemType === "handoff") return item.description;
  return item.description;
}

function matchesItemQuery(item: MergedItem, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (q === "") return true;
  return itemName(item).toLowerCase().includes(q) || itemSnippet(item).toLowerCase().includes(q);
}

/**
 * Flattened knowledge for the Drive-style Knowledge page: every context entry is a
 * fact item and every asset is a file/reference item. Search, the needs-attention
 * filter (stale or unattached), and pagination run here so the page only fetches
 * what it shows. `singleton` marks items alone in their group — deleting one removes
 * the whole group, detaching agents and freeing storage.
 */
export async function listWorkspaceKnowledgeItems(
  workspaceId: string,
  options: KnowledgeItemsQuery,
): Promise<WorkspaceKnowledgeItemsPage> {
  try {
    const factRows = await db
      .select({
        entryId: workspaceContextEntries.id,
        groupId: workspaceContextGroups.id,
        groupName: workspaceContextGroups.name,
        name: workspaceContextEntries.title,
        body: workspaceContextEntries.body,
        updatedAt: workspaceContextEntries.updatedAt,
      })
      .from(workspaceContextEntries)
      .innerJoin(workspaceContextGroups, eq(workspaceContextEntries.groupId, workspaceContextGroups.id))
      .where(eq(workspaceContextGroups.workspaceId, workspaceId));

    const fileRows = await db
      .select({
        id: agentAssets.id,
        groupId: workspaceAssetGroups.id,
        kind: agentAssets.kind,
        name: agentAssets.fileName,
        description: agentAssets.description,
        mimeType: agentAssets.mimeType,
        updatedAt: agentAssets.updatedAt,
      })
      .from(agentAssets)
      .innerJoin(workspaceAssetGroups, eq(agentAssets.groupId, workspaceAssetGroups.id))
      .where(eq(workspaceAssetGroups.workspaceId, workspaceId));

    const templateRows = await db
      .select({
        entryId: workspaceResponseTemplateEntries.id,
        groupId: workspaceResponseTemplateGroups.id,
        groupName: workspaceResponseTemplateGroups.name,
        question: workspaceResponseTemplateEntries.title,
        answer: workspaceResponseTemplateEntries.body,
        updatedAt: workspaceResponseTemplateEntries.updatedAt,
      })
      .from(workspaceResponseTemplateEntries)
      .innerJoin(workspaceResponseTemplateGroups, eq(workspaceResponseTemplateEntries.groupId, workspaceResponseTemplateGroups.id))
      .where(eq(workspaceResponseTemplateGroups.workspaceId, workspaceId));

    const handoffRows = await db
      .select({
        entryId: workspaceHandoffTopicEntries.id,
        groupId: workspaceHandoffTopicGroups.id,
        groupName: workspaceHandoffTopicGroups.name,
        topic: workspaceHandoffTopicEntries.title,
        description: workspaceHandoffTopicEntries.description,
        updatedAt: workspaceHandoffTopicEntries.updatedAt,
      })
      .from(workspaceHandoffTopicEntries)
      .innerJoin(workspaceHandoffTopicGroups, eq(workspaceHandoffTopicEntries.groupId, workspaceHandoffTopicGroups.id))
      .where(eq(workspaceHandoffTopicGroups.workspaceId, workspaceId));

    const { listAgentConfigs } = await import("./agent.js");
    const agents = await listAgentConfigs(workspaceId);
    const attachedContextGroups = new Set<string>();
    const attachedAssetGroups = new Set<string>();
    const attachedTemplateGroups = new Set<string>();
    const attachedHandoffGroups = new Set<string>();
    for (const agent of agents) {
      if (Array.isArray(agent.context_groups)) {
        for (const id of agent.context_groups) attachedContextGroups.add(id);
      }
      if (Array.isArray(agent.asset_groups)) {
        for (const id of agent.asset_groups) attachedAssetGroups.add(id);
      }
      if (Array.isArray(agent.response_template_groups)) {
        for (const id of agent.response_template_groups) attachedTemplateGroups.add(id);
      }
      if (Array.isArray(agent.handoff_topic_groups)) {
        for (const id of agent.handoff_topic_groups) attachedHandoffGroups.add(id);
      }
    }
    const factCounts = new Map<string, number>();
    for (const row of factRows) {
      factCounts.set(row.groupId, (factCounts.get(row.groupId) ?? 0) + 1);
    }
    const fileCounts = new Map<string, number>();
    for (const row of fileRows) {
      fileCounts.set(row.groupId, (fileCounts.get(row.groupId) ?? 0) + 1);
    }
    const templateCounts = new Map<string, number>();
    for (const row of templateRows) {
      templateCounts.set(row.groupId, (templateCounts.get(row.groupId) ?? 0) + 1);
    }
    const handoffCounts = new Map<string, number>();
    for (const row of handoffRows) {
      handoffCounts.set(row.groupId, (handoffCounts.get(row.groupId) ?? 0) + 1);
    }

    const now = new Date();
    const merged: MergedItem[] = [
      ...factRows.map<MergedItem>((row) => ({
        itemType: "fact" as const,
        entryId: row.entryId,
        groupId: row.groupId,
        groupName: row.groupName,
        singleton: (factCounts.get(row.groupId) ?? 0) === 1,
        name: row.name,
        body: row.body,
        updatedAt: row.updatedAt.toISOString(),
        updatedAtMs: row.updatedAt.getTime(),
        needsAttention:
          calendarDaysSince(row.updatedAt, now) >= KNOWLEDGE_ITEM_STALE_DAYS ||
          !attachedContextGroups.has(row.groupId),
      })),
      ...fileRows.map<MergedItem>((row) => ({
        itemType: "file" as const,
        id: row.id,
        groupId: row.groupId,
        kind: toAssetKind(row.kind),
        name: row.name,
        description: row.description,
        mimeType: row.mimeType,
        updatedAt: row.updatedAt.toISOString(),
        singleton: (fileCounts.get(row.groupId) ?? 0) === 1,
        updatedAtMs: row.updatedAt.getTime(),
        needsAttention:
          calendarDaysSince(row.updatedAt, now) >= KNOWLEDGE_ITEM_STALE_DAYS ||
          !attachedAssetGroups.has(row.groupId),
      })),
      ...templateRows.map<MergedItem>((row) => ({
        itemType: "template" as const,
        entryId: row.entryId,
        groupId: row.groupId,
        groupName: row.groupName,
        singleton: (templateCounts.get(row.groupId) ?? 0) === 1,
        question: row.question,
        answer: row.answer,
        updatedAt: row.updatedAt.toISOString(),
        updatedAtMs: row.updatedAt.getTime(),
        needsAttention:
          calendarDaysSince(row.updatedAt, now) >= KNOWLEDGE_ITEM_STALE_DAYS ||
          !attachedTemplateGroups.has(row.groupId),
      })),
      ...handoffRows.map<MergedItem>((row) => ({
        itemType: "handoff" as const,
        entryId: row.entryId,
        groupId: row.groupId,
        groupName: row.groupName,
        singleton: (handoffCounts.get(row.groupId) ?? 0) === 1,
        topic: row.topic,
        description: row.description,
        updatedAt: row.updatedAt.toISOString(),
        updatedAtMs: row.updatedAt.getTime(),
        needsAttention:
          calendarDaysSince(row.updatedAt, now) >= KNOWLEDGE_ITEM_STALE_DAYS ||
          !attachedHandoffGroups.has(row.groupId),
      })),
    ];

    const matching = merged.filter((item) => matchesItemQuery(item, options.query));
    // "Can be sent" filters to upload files the agent may send on WhatsApp
    // (kind "file"); references and facts are excluded.
    const sendableMatching = options.sendableOnly
      ? matching.filter((item) => item.itemType === "file" && item.kind === "file")
      : matching;
    const attentionMatching = sendableMatching.filter((item) => item.needsAttention);
    const visible = options.needsAttentionOnly ? attentionMatching : sendableMatching;
    const sorted = visible.slice().sort((a, b) => b.updatedAtMs - a.updatedAtMs);

    const start = (options.page - 1) * options.pageSize;
    const items: KnowledgeItemRow[] = sorted.slice(start, start + options.pageSize).map((item) => {
      const { updatedAtMs: _ms, needsAttention: _flag, ...row } = item;
      return row;
    });

    console.info(
      `[${scope}/listWorkspaceKnowledgeItems] Success: workspaceId=${workspaceId} total=${visible.length}`,
    );
    return { items, total: visible.length, attentionTotal: attentionMatching.length };
  } catch (error) {
    console.error(`[${scope}/listWorkspaceKnowledgeItems] Unexpected error: ${String(error)}`);
    return { items: [], total: 0, attentionTotal: 0 };
  }
}

/** Single item lookup for `?item=` deep links, regardless of which page it lands on. */
export async function getWorkspaceKnowledgeItem(
  workspaceId: string,
  itemId: string,
): Promise<{
  fact: KnowledgeFactItem | null;
  file: KnowledgeFileItem | null;
  template: KnowledgeTemplateItem | null;
  handoff: KnowledgeHandoffItem | null;
}> {
  try {
    const [factRow] = await db
      .select({
        entryId: workspaceContextEntries.id,
        groupId: workspaceContextGroups.id,
        groupName: workspaceContextGroups.name,
        name: workspaceContextEntries.title,
        body: workspaceContextEntries.body,
        updatedAt: workspaceContextEntries.updatedAt,
      })
      .from(workspaceContextEntries)
      .innerJoin(workspaceContextGroups, eq(workspaceContextEntries.groupId, workspaceContextGroups.id))
      .where(and(eq(workspaceContextGroups.workspaceId, workspaceId), eq(workspaceContextEntries.id, itemId)))
      .limit(1);

    if (factRow) {
      const siblings = await db
        .select({ id: workspaceContextEntries.id })
        .from(workspaceContextEntries)
        .where(eq(workspaceContextEntries.groupId, factRow.groupId));

      console.info(`[${scope}/getWorkspaceKnowledgeItem] Success: workspaceId=${workspaceId}`);
      return {
        fact: {
          entryId: factRow.entryId,
          groupId: factRow.groupId,
          groupName: factRow.groupName,
          singleton: siblings.length === 1,
          name: factRow.name,
          body: factRow.body,
          updatedAt: factRow.updatedAt.toISOString(),
        },
        file: null,
        template: null,
        handoff: null,
      };
    }

    const [fileRow] = await db
      .select({
        id: agentAssets.id,
        groupId: workspaceAssetGroups.id,
        kind: agentAssets.kind,
        name: agentAssets.fileName,
        description: agentAssets.description,
        mimeType: agentAssets.mimeType,
        updatedAt: agentAssets.updatedAt,
      })
      .from(agentAssets)
      .innerJoin(workspaceAssetGroups, eq(agentAssets.groupId, workspaceAssetGroups.id))
      .where(and(eq(workspaceAssetGroups.workspaceId, workspaceId), eq(agentAssets.id, itemId)))
      .limit(1);

    if (fileRow) {
      const siblings = await db
        .select({ id: agentAssets.id })
        .from(agentAssets)
        .where(eq(agentAssets.groupId, fileRow.groupId));

      console.info(`[${scope}/getWorkspaceKnowledgeItem] Success: workspaceId=${workspaceId}`);
      return {
        fact: null,
        file: {
          id: fileRow.id,
          groupId: fileRow.groupId,
          kind: toAssetKind(fileRow.kind),
          name: fileRow.name,
          description: fileRow.description,
          mimeType: fileRow.mimeType,
          updatedAt: fileRow.updatedAt.toISOString(),
          singleton: siblings.length === 1,
        },
        template: null,
        handoff: null,
      };
    }

    const [templateRow] = await db
      .select({
        entryId: workspaceResponseTemplateEntries.id,
        groupId: workspaceResponseTemplateGroups.id,
        groupName: workspaceResponseTemplateGroups.name,
        question: workspaceResponseTemplateEntries.title,
        answer: workspaceResponseTemplateEntries.body,
        updatedAt: workspaceResponseTemplateEntries.updatedAt,
      })
      .from(workspaceResponseTemplateEntries)
      .innerJoin(workspaceResponseTemplateGroups, eq(workspaceResponseTemplateEntries.groupId, workspaceResponseTemplateGroups.id))
      .where(and(eq(workspaceResponseTemplateGroups.workspaceId, workspaceId), eq(workspaceResponseTemplateEntries.id, itemId)))
      .limit(1);

    if (templateRow) {
      const siblings = await db
        .select({ id: workspaceResponseTemplateEntries.id })
        .from(workspaceResponseTemplateEntries)
        .where(eq(workspaceResponseTemplateEntries.groupId, templateRow.groupId));

      console.info(`[${scope}/getWorkspaceKnowledgeItem] Success: workspaceId=${workspaceId}`);
      return {
        fact: null,
        file: null,
        template: {
          entryId: templateRow.entryId,
          groupId: templateRow.groupId,
          groupName: templateRow.groupName,
          singleton: siblings.length === 1,
          question: templateRow.question,
          answer: templateRow.answer,
          updatedAt: templateRow.updatedAt.toISOString(),
        },
        handoff: null,
      };
    }

    const [handoffRow] = await db
      .select({
        entryId: workspaceHandoffTopicEntries.id,
        groupId: workspaceHandoffTopicGroups.id,
        groupName: workspaceHandoffTopicGroups.name,
        topic: workspaceHandoffTopicEntries.title,
        description: workspaceHandoffTopicEntries.description,
        updatedAt: workspaceHandoffTopicEntries.updatedAt,
      })
      .from(workspaceHandoffTopicEntries)
      .innerJoin(workspaceHandoffTopicGroups, eq(workspaceHandoffTopicEntries.groupId, workspaceHandoffTopicGroups.id))
      .where(and(eq(workspaceHandoffTopicGroups.workspaceId, workspaceId), eq(workspaceHandoffTopicEntries.id, itemId)))
      .limit(1);

    if (handoffRow) {
      const siblings = await db
        .select({ id: workspaceHandoffTopicEntries.id })
        .from(workspaceHandoffTopicEntries)
        .where(eq(workspaceHandoffTopicEntries.groupId, handoffRow.groupId));

      console.info(`[${scope}/getWorkspaceKnowledgeItem] Success: workspaceId=${workspaceId}`);
      return {
        fact: null,
        file: null,
        template: null,
        handoff: {
          entryId: handoffRow.entryId,
          groupId: handoffRow.groupId,
          groupName: handoffRow.groupName,
          singleton: siblings.length === 1,
          topic: handoffRow.topic,
          description: handoffRow.description,
          updatedAt: handoffRow.updatedAt.toISOString(),
        },
      };
    }

    console.error(`[${scope}/getWorkspaceKnowledgeItem] Failed query: item not found workspaceId=${workspaceId}`);
    return { fact: null, file: null, template: null, handoff: null };
  } catch (error) {
    console.error(`[${scope}/getWorkspaceKnowledgeItem] Unexpected error: ${String(error)}`);
    return { fact: null, file: null, template: null, handoff: null };
  }
}

export type KnowledgeItemType = "fact" | "template" | "handoff" | "file";

export type KnowledgeAttachedAgent = {
  id: string;
  profileName: string;
};

/** Flat, normalized item shape served by the public API and MCP tools. */
export type PublicKnowledgeItem = {
  id: string;
  type: KnowledgeItemType;
  title: string;
  body: string;
  groupId: string;
  groupName: string;
  singleton: boolean;
  updatedAt: string;
  needsAttention: boolean;
  attachedAgents: KnowledgeAttachedAgent[];
  /** Present on file/reference items only. */
  file?: { kind: "file" | "doc"; mimeType: string };
};

export type SearchKnowledgeItemsOptions = {
  query?: string;
  itemType?: KnowledgeItemType;
  page: number;
  pageSize: number;
};

export type SearchKnowledgeItemsResult = {
  items: PublicKnowledgeItem[];
  total: number;
};

type AgentAttachmentMaps = {
  fact: Map<string, KnowledgeAttachedAgent[]>;
  template: Map<string, KnowledgeAttachedAgent[]>;
  handoff: Map<string, KnowledgeAttachedAgent[]>;
  file: Map<string, KnowledgeAttachedAgent[]>;
};

function pushAttachment(
  map: Map<string, KnowledgeAttachedAgent[]>,
  groupId: string,
  agent: KnowledgeAttachedAgent,
): void {
  const existing = map.get(groupId);
  if (existing) {
    existing.push(agent);
  } else {
    map.set(groupId, [agent]);
  }
}

function buildAgentAttachmentMaps(agents: AgentConfigRecord[]): AgentAttachmentMaps {
  const maps: AgentAttachmentMaps = {
    fact: new Map(),
    template: new Map(),
    handoff: new Map(),
    file: new Map(),
  };
  for (const agent of agents) {
    const ref: KnowledgeAttachedAgent = { id: agent.id, profileName: agent.profile_name };
    for (const groupId of agent.context_groups) pushAttachment(maps.fact, groupId, ref);
    for (const groupId of agent.response_template_groups) pushAttachment(maps.template, groupId, ref);
    for (const groupId of agent.handoff_topic_groups) pushAttachment(maps.handoff, groupId, ref);
    for (const groupId of agent.asset_groups) pushAttachment(maps.file, groupId, ref);
  }
  return maps;
}

type PublicItemWithSort = PublicKnowledgeItem & { updatedAtMs: number };

/**
 * Search the flat Knowledge library (facts, files/references, response templates,
 * handoff topics) for the public API. Every item includes the agents it is
 * attached to so callers can answer "what do we tell customers about X".
 */
export async function searchWorkspaceKnowledgeItems(
  workspaceId: string,
  options: SearchKnowledgeItemsOptions,
): Promise<SearchKnowledgeItemsResult> {
  try {
    const [factRows, fileRows, templateRows, handoffRows, agents] = await Promise.all([
      db
        .select({
          entryId: workspaceContextEntries.id,
          groupId: workspaceContextGroups.id,
          groupName: workspaceContextGroups.name,
          name: workspaceContextEntries.title,
          body: workspaceContextEntries.body,
          updatedAt: workspaceContextEntries.updatedAt,
        })
        .from(workspaceContextEntries)
        .innerJoin(workspaceContextGroups, eq(workspaceContextEntries.groupId, workspaceContextGroups.id))
        .where(eq(workspaceContextGroups.workspaceId, workspaceId)),
      db
        .select({
          id: agentAssets.id,
          groupId: workspaceAssetGroups.id,
          groupName: workspaceAssetGroups.name,
          kind: agentAssets.kind,
          name: agentAssets.fileName,
          description: agentAssets.description,
          mimeType: agentAssets.mimeType,
          updatedAt: agentAssets.updatedAt,
        })
        .from(agentAssets)
        .innerJoin(workspaceAssetGroups, eq(agentAssets.groupId, workspaceAssetGroups.id))
        .where(eq(workspaceAssetGroups.workspaceId, workspaceId)),
      db
        .select({
          entryId: workspaceResponseTemplateEntries.id,
          groupId: workspaceResponseTemplateGroups.id,
          groupName: workspaceResponseTemplateGroups.name,
          question: workspaceResponseTemplateEntries.title,
          answer: workspaceResponseTemplateEntries.body,
          updatedAt: workspaceResponseTemplateEntries.updatedAt,
        })
        .from(workspaceResponseTemplateEntries)
        .innerJoin(
          workspaceResponseTemplateGroups,
          eq(workspaceResponseTemplateEntries.groupId, workspaceResponseTemplateGroups.id),
        )
        .where(eq(workspaceResponseTemplateGroups.workspaceId, workspaceId)),
      db
        .select({
          entryId: workspaceHandoffTopicEntries.id,
          groupId: workspaceHandoffTopicGroups.id,
          groupName: workspaceHandoffTopicGroups.name,
          topic: workspaceHandoffTopicEntries.title,
          description: workspaceHandoffTopicEntries.description,
          updatedAt: workspaceHandoffTopicEntries.updatedAt,
        })
        .from(workspaceHandoffTopicEntries)
        .innerJoin(
          workspaceHandoffTopicGroups,
          eq(workspaceHandoffTopicEntries.groupId, workspaceHandoffTopicGroups.id),
        )
        .where(eq(workspaceHandoffTopicGroups.workspaceId, workspaceId)),
      listAgentConfigs(workspaceId),
    ]);

    const maps = buildAgentAttachmentMaps(agents);
    const now = new Date();
    const factCounts = new Map<string, number>();
    for (const row of factRows) factCounts.set(row.groupId, (factCounts.get(row.groupId) ?? 0) + 1);
    const fileCounts = new Map<string, number>();
    for (const row of fileRows) fileCounts.set(row.groupId, (fileCounts.get(row.groupId) ?? 0) + 1);
    const templateCounts = new Map<string, number>();
    for (const row of templateRows) templateCounts.set(row.groupId, (templateCounts.get(row.groupId) ?? 0) + 1);
    const handoffCounts = new Map<string, number>();
    for (const row of handoffRows) handoffCounts.set(row.groupId, (handoffCounts.get(row.groupId) ?? 0) + 1);

    const all: PublicItemWithSort[] = [
      ...factRows.map<PublicItemWithSort>((row) => ({
        id: row.entryId,
        type: "fact",
        title: row.name,
        body: row.body,
        groupId: row.groupId,
        groupName: row.groupName,
        singleton: (factCounts.get(row.groupId) ?? 0) === 1,
        updatedAt: row.updatedAt.toISOString(),
        updatedAtMs: row.updatedAt.getTime(),
        needsAttention:
          calendarDaysSince(row.updatedAt, now) >= KNOWLEDGE_ITEM_STALE_DAYS ||
          !maps.fact.has(row.groupId),
        attachedAgents: maps.fact.get(row.groupId) ?? [],
      })),
      ...fileRows.map<PublicItemWithSort>((row) => ({
        id: row.id,
        type: "file",
        title: row.name,
        body: row.description,
        groupId: row.groupId,
        groupName: row.groupName,
        singleton: (fileCounts.get(row.groupId) ?? 0) === 1,
        updatedAt: row.updatedAt.toISOString(),
        updatedAtMs: row.updatedAt.getTime(),
        needsAttention:
          calendarDaysSince(row.updatedAt, now) >= KNOWLEDGE_ITEM_STALE_DAYS ||
          !maps.file.has(row.groupId),
        attachedAgents: maps.file.get(row.groupId) ?? [],
        file: { kind: toAssetKind(row.kind), mimeType: row.mimeType },
      })),
      ...templateRows.map<PublicItemWithSort>((row) => ({
        id: row.entryId,
        type: "template",
        title: row.question,
        body: row.answer,
        groupId: row.groupId,
        groupName: row.groupName,
        singleton: (templateCounts.get(row.groupId) ?? 0) === 1,
        updatedAt: row.updatedAt.toISOString(),
        updatedAtMs: row.updatedAt.getTime(),
        needsAttention:
          calendarDaysSince(row.updatedAt, now) >= KNOWLEDGE_ITEM_STALE_DAYS ||
          !maps.template.has(row.groupId),
        attachedAgents: maps.template.get(row.groupId) ?? [],
      })),
      ...handoffRows.map<PublicItemWithSort>((row) => ({
        id: row.entryId,
        type: "handoff",
        title: row.topic,
        body: row.description,
        groupId: row.groupId,
        groupName: row.groupName,
        singleton: (handoffCounts.get(row.groupId) ?? 0) === 1,
        updatedAt: row.updatedAt.toISOString(),
        updatedAtMs: row.updatedAt.getTime(),
        needsAttention:
          calendarDaysSince(row.updatedAt, now) >= KNOWLEDGE_ITEM_STALE_DAYS ||
          !maps.handoff.has(row.groupId),
        attachedAgents: maps.handoff.get(row.groupId) ?? [],
      })),
    ];

    const q = (options.query ?? "").trim().toLowerCase();
    const filtered = all.filter((item) => {
      if (options.itemType && item.type !== options.itemType) return false;
      if (q === "") return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.body.toLowerCase().includes(q) ||
        item.groupName.toLowerCase().includes(q)
      );
    });
    filtered.sort((a, b) => b.updatedAtMs - a.updatedAtMs);

    const start = (options.page - 1) * options.pageSize;
    const items: PublicKnowledgeItem[] = filtered
      .slice(start, start + options.pageSize)
      .map(({ updatedAtMs: _ms, ...item }) => item);

    console.info(
      `[${scope}/searchWorkspaceKnowledgeItems] Success: workspaceId=${workspaceId} total=${filtered.length}`,
    );
    return { items, total: filtered.length };
  } catch (error) {
    console.error(`[${scope}/searchWorkspaceKnowledgeItems] Unexpected error: ${String(error)}`);
    return { items: [], total: 0 };
  }
}

/** Single flat knowledge item with attachment info, regardless of item type. */
export async function getPublicKnowledgeItem(
  workspaceId: string,
  itemId: string,
): Promise<PublicKnowledgeItem | null> {
  try {
    const raw = await getWorkspaceKnowledgeItem(workspaceId, itemId);
    const agents = await listAgentConfigs(workspaceId);
    const maps = buildAgentAttachmentMaps(agents);
    const now = new Date();
    const stale = (updatedAt: string): boolean =>
      calendarDaysSince(new Date(updatedAt), now) >= KNOWLEDGE_ITEM_STALE_DAYS;

    if (raw.fact) {
      const item = raw.fact;
      console.info(`[${scope}/getPublicKnowledgeItem] Success: workspaceId=${workspaceId}`);
      return {
        id: item.entryId,
        type: "fact",
        title: item.name,
        body: item.body,
        groupId: item.groupId,
        groupName: item.groupName,
        singleton: item.singleton,
        updatedAt: item.updatedAt,
        needsAttention: stale(item.updatedAt) || !maps.fact.has(item.groupId),
        attachedAgents: maps.fact.get(item.groupId) ?? [],
      };
    }
    if (raw.file) {
      const item = raw.file;
      console.info(`[${scope}/getPublicKnowledgeItem] Success: workspaceId=${workspaceId}`);
      return {
        id: item.id,
        type: "file",
        title: item.name,
        body: item.description,
        groupId: item.groupId,
        groupName: item.name,
        singleton: item.singleton,
        updatedAt: item.updatedAt,
        needsAttention: stale(item.updatedAt) || !maps.file.has(item.groupId),
        attachedAgents: maps.file.get(item.groupId) ?? [],
        file: { kind: item.kind, mimeType: item.mimeType },
      };
    }
    if (raw.template) {
      const item = raw.template;
      console.info(`[${scope}/getPublicKnowledgeItem] Success: workspaceId=${workspaceId}`);
      return {
        id: item.entryId,
        type: "template",
        title: item.question,
        body: item.answer,
        groupId: item.groupId,
        groupName: item.groupName,
        singleton: item.singleton,
        updatedAt: item.updatedAt,
        needsAttention: stale(item.updatedAt) || !maps.template.has(item.groupId),
        attachedAgents: maps.template.get(item.groupId) ?? [],
      };
    }
    if (raw.handoff) {
      const item = raw.handoff;
      console.info(`[${scope}/getPublicKnowledgeItem] Success: workspaceId=${workspaceId}`);
      return {
        id: item.entryId,
        type: "handoff",
        title: item.topic,
        body: item.description,
        groupId: item.groupId,
        groupName: item.groupName,
        singleton: item.singleton,
        updatedAt: item.updatedAt,
        needsAttention: stale(item.updatedAt) || !maps.handoff.has(item.groupId),
        attachedAgents: maps.handoff.get(item.groupId) ?? [],
      };
    }
    return null;
  } catch (error) {
    console.error(`[${scope}/getPublicKnowledgeItem] Unexpected error: ${String(error)}`);
    return null;
  }
}

export type AttachedKnowledgeSummary = {
  facts: { id: string; title: string; groupId: string }[];
  templates: { id: string; title: string; groupId: string }[];
  handoffTopics: { id: string; title: string; groupId: string }[];
  files: { id: string; title: string; groupId: string; kind: "file" | "doc" }[];
};

/** Resolves the individual knowledge items an agent is attached to (its attach lists hold group ids). */
export async function listAttachedKnowledgeForAgent(
  workspaceId: string,
  agent: Pick<
    AgentConfigRecord,
    "context_groups" | "response_template_groups" | "handoff_topic_groups" | "asset_groups"
  >,
): Promise<AttachedKnowledgeSummary> {
  try {
    const contextGroupIds = Array.isArray(agent.context_groups) ? agent.context_groups : [];
    const templateGroupIds = Array.isArray(agent.response_template_groups)
      ? agent.response_template_groups
      : [];
    const handoffGroupIds = Array.isArray(agent.handoff_topic_groups)
      ? agent.handoff_topic_groups
      : [];
    const assetGroupIds = Array.isArray(agent.asset_groups) ? agent.asset_groups : [];

    const [facts, templates, handoffTopics, files] = await Promise.all([
      contextGroupIds.length === 0
        ? Promise.resolve([])
        : db
            .select({
              id: workspaceContextEntries.id,
              title: workspaceContextEntries.title,
              groupId: workspaceContextEntries.groupId,
            })
            .from(workspaceContextEntries)
            .innerJoin(workspaceContextGroups, eq(workspaceContextEntries.groupId, workspaceContextGroups.id))
            .where(
              and(
                eq(workspaceContextGroups.workspaceId, workspaceId),
                inArray(workspaceContextEntries.groupId, contextGroupIds),
              ),
            ),
      templateGroupIds.length === 0
        ? Promise.resolve([])
        : db
            .select({
              id: workspaceResponseTemplateEntries.id,
              title: workspaceResponseTemplateEntries.title,
              groupId: workspaceResponseTemplateEntries.groupId,
            })
            .from(workspaceResponseTemplateEntries)
            .innerJoin(
              workspaceResponseTemplateGroups,
              eq(workspaceResponseTemplateEntries.groupId, workspaceResponseTemplateGroups.id),
            )
            .where(
              and(
                eq(workspaceResponseTemplateGroups.workspaceId, workspaceId),
                inArray(workspaceResponseTemplateEntries.groupId, templateGroupIds),
              ),
            ),
      handoffGroupIds.length === 0
        ? Promise.resolve([])
        : db
            .select({
              id: workspaceHandoffTopicEntries.id,
              title: workspaceHandoffTopicEntries.title,
              groupId: workspaceHandoffTopicEntries.groupId,
            })
            .from(workspaceHandoffTopicEntries)
            .innerJoin(
              workspaceHandoffTopicGroups,
              eq(workspaceHandoffTopicEntries.groupId, workspaceHandoffTopicGroups.id),
            )
            .where(
              and(
                eq(workspaceHandoffTopicGroups.workspaceId, workspaceId),
                inArray(workspaceHandoffTopicEntries.groupId, handoffGroupIds),
              ),
            ),
      assetGroupIds.length === 0
        ? Promise.resolve([])
        : db
            .select({
              id: agentAssets.id,
              title: agentAssets.fileName,
              groupId: agentAssets.groupId,
              kind: agentAssets.kind,
            })
            .from(agentAssets)
            .innerJoin(workspaceAssetGroups, eq(agentAssets.groupId, workspaceAssetGroups.id))
            .where(
              and(
                eq(workspaceAssetGroups.workspaceId, workspaceId),
                inArray(agentAssets.groupId, assetGroupIds),
              ),
            ),
    ]);

    console.info(
      `[${scope}/listAttachedKnowledgeForAgent] Success: workspaceId=${workspaceId}`,
    );
    return {
      facts: facts.map((row) => ({ id: row.id, title: row.title, groupId: row.groupId })),
      templates: templates.map((row) => ({ id: row.id, title: row.title, groupId: row.groupId })),
      handoffTopics: handoffTopics.map((row) => ({
        id: row.id,
        title: row.title,
        groupId: row.groupId,
      })),
      files: files.map((row) => ({
        id: row.id,
        title: row.title,
        groupId: row.groupId,
        kind: toAssetKind(row.kind),
      })),
    };
  } catch (error) {
    console.error(`[${scope}/listAttachedKnowledgeForAgent] Unexpected error: ${String(error)}`);
    return { facts: [], templates: [], handoffTopics: [], files: [] };
  }
}
