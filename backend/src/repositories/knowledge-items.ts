import { and, eq } from "drizzle-orm";
import { db } from "../db/index.js";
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
