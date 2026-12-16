import { describe, expect, it } from "vitest";
import {
  formatKnowledgeItemRef,
  mapKnowledgeItemsResponse,
  type KnowledgeItemsResponse,
} from "@/lib/knowledge-items";
import type { AgentConfigRecord } from "@/types/repositories";

function makeAgents(): AgentConfigRecord[] {
  return [
    {
      id: "a1",
      profile_name: "Sales Assistant",
      context_groups: ["g1"],
      asset_groups: ["g2"],
    },
    {
      id: "a2",
      profile_name: "  ",
      context_groups: [],
      asset_groups: ["g2"],
    },
  ] as unknown as AgentConfigRecord[];
}

function makeResponse(): KnowledgeItemsResponse {
  return {
    items: [
      {
        itemType: "fact",
        entryId: "e1",
        groupId: "g1",
        groupName: "Operating Hours",
        singleton: true,
        groupItemCount: 1,
        name: "Operating Hours",
        body: "Open Tue–Sun.",
        updatedAt: "2026-12-01T00:00:00.000Z",
      },
      {
        itemType: "file",
        id: "f1",
        groupId: "g2",
        kind: "doc",
        name: "acme-price-list.xlsx",
        description: "Live price list.",
        mimeType: "text/csv",
        updatedAt: "2026-12-02T00:00:00.000Z",
        singleton: true,
        groupItemCount: 1,
      },
    ],
    total: 2,
    attentionTotal: 1,
  };
}

describe("knowledge-items", () => {
  // The backend returns one merged, most-recent-first page; mapping must preserve
  // that exact order (facts and files interleaved), not regroup them by kind.
  it("mapKnowledgeItemsResponse → preserves page order and maps types", () => {
    const items = mapKnowledgeItemsResponse(makeResponse(), makeAgents());
    expect(items.map((item) => item.id)).toEqual(["e1", "f1"]);
    expect(items[0]).toMatchObject({
      type: "fact",
      name: "Operating Hours",
      snippet: "Open Tue–Sun.",
      usedByNames: ["Sales Assistant"],
      groupId: "g1",
      singleton: true,
      groupItemCount: 1,
    });
    expect(items[1]).toMatchObject({
      type: "reference",
      name: "acme-price-list.xlsx",
      snippet: "Live price list.",
      usedByNames: ["Sales Assistant", "Untitled agent"],
      groupId: "g2",
      singleton: true,
      groupItemCount: 1,
    });
  });

  // Citation continuity: refs read as `Type · name` so the chip format survives the redesign.
  it("formatKnowledgeItemRef → prefixes the type label", () => {
    const items = mapKnowledgeItemsResponse(makeResponse(), makeAgents());
    expect(formatKnowledgeItemRef(items[0])).toBe("Fact · Operating Hours");
    expect(formatKnowledgeItemRef(items[1])).toBe("Reference · acme-price-list.xlsx");
  });
});
