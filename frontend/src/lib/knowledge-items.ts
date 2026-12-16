import { agentsUsingKnowledgeGroup } from "@/lib/knowledge-used-by";
import type { AgentConfigRecord } from "@/types/repositories";

/**
 * Knowledge is item-centric (Drive-style): every row is one fact or one file,
 * in one flat list with no folders and no tags. Under the hood facts are context
 * entries and files are assets; groups stay as invisible containers so agent
 * attach and citations keep working. Search, the needs-attention filter, and
 * pagination run in the backend — the page only renders what it fetched.
 */
export type KnowledgeItemType = "fact" | "file" | "reference" | "template" | "handoff";

export const KNOWLEDGE_ITEM_TYPE_LABELS: Record<KnowledgeItemType, string> = {
  fact: "Fact",
  file: "File",
  reference: "Reference",
  template: "Template",
  handoff: "Handoff",
};

/** Dashboard knowledge tiles: 7 rows × 5 columns per page. */
export const KNOWLEDGE_ITEMS_UI_PAGE_SIZE = 35;

/** One knowledge row: a fact, an uploaded file, or a linked doc the agent re-reads. */
export type KnowledgeItem = {
  id: string;
  type: KnowledgeItemType;
  name: string;
  snippet: string;
  updatedAt: string;
  usedByNames: string[];
  /** Backing records, needed by edit/delete actions. */
  groupId: string;
  /** True when the item is alone in its group (new items always are). */
  singleton: boolean;
  /** Total items sharing the backing group (drives the handoff settings affordance). */
  groupItemCount: number;
};

/** One row of the backend page payload (discriminated, already sorted). */
export type KnowledgeItemRecordApi =
  | {
      itemType: "fact";
      entryId: string;
      groupId: string;
      groupName: string;
      singleton: boolean;
      groupItemCount: number;
      name: string;
      body: string;
      updatedAt: string;
    }
  | {
      itemType: "file";
      id: string;
      groupId: string;
      kind: "file" | "doc";
      name: string;
      description: string;
      mimeType: string;
      updatedAt: string;
      singleton: boolean;
      groupItemCount: number;
    }
  | {
      itemType: "template";
      entryId: string;
      groupId: string;
      groupName: string;
      singleton: boolean;
      groupItemCount: number;
      question: string;
      answer: string;
      updatedAt: string;
    }
  | {
      itemType: "handoff";
      entryId: string;
      groupId: string;
      groupName: string;
      singleton: boolean;
      groupItemCount: number;
      topic: string;
      description: string;
      updatedAt: string;
    };

/** GET /api/user/knowledge-items response: one page plus totals for the pager. */
export type KnowledgeItemsResponse = {
  items: KnowledgeItemRecordApi[];
  total: number;
  attentionTotal: number;
};

function agentNames(agents: AgentConfigRecord[]): string[] {
  return agents.map((agent) => agent.profile_name.trim() || "Untitled agent");
}

/** Map the backend page into tile items, computing usage from agent attach lists. */
export function mapKnowledgeItemsResponse(
  response: KnowledgeItemsResponse,
  agents: AgentConfigRecord[],
): KnowledgeItem[] {
  return response.items.map((row) => {
    if (row.itemType === "fact") {
      return {
        id: row.entryId,
        type: "fact" as const,
        name: row.name,
        snippet: row.body,
        updatedAt: row.updatedAt,
        usedByNames: agentsUsingKnowledgeGroup(agents, row.groupId, "context"),
        groupId: row.groupId,
        singleton: row.singleton,
        groupItemCount: row.groupItemCount,
      };
    }
    if (row.itemType === "template") {
      return {
        id: row.entryId,
        type: "template" as const,
        name: row.question,
        snippet: row.answer,
        updatedAt: row.updatedAt,
        usedByNames: agentsUsingKnowledgeGroup(agents, row.groupId, "templates"),
        groupId: row.groupId,
        singleton: row.singleton,
        groupItemCount: row.groupItemCount,
      };
    }
    if (row.itemType === "handoff") {
      return {
        id: row.entryId,
        type: "handoff" as const,
        name: row.topic,
        snippet: row.description,
        updatedAt: row.updatedAt,
        usedByNames: agentsUsingKnowledgeGroup(agents, row.groupId, "handoff"),
        groupId: row.groupId,
        singleton: row.singleton,
        groupItemCount: row.groupItemCount,
      };
    }
    return {
      id: row.id,
      type: row.kind === "doc" ? ("reference" as const) : ("file" as const),
      name: row.name,
      snippet: row.description,
      updatedAt: row.updatedAt,
      usedByNames: agentNames(agents.filter((agent) => agent.asset_groups.includes(row.groupId))),
      groupId: row.groupId,
      singleton: row.singleton,
      groupItemCount: row.groupItemCount,
    };
  });
}

/** How an agent reply cites this item, e.g. `Fact · Operating Hours`. */
export function formatKnowledgeItemRef(item: KnowledgeItem): string {
  return `${KNOWLEDGE_ITEM_TYPE_LABELS[item.type]} · ${item.name}`;
}
