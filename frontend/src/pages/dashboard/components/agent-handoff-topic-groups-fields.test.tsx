import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AgentHandoffTopicGroupsFields } from "@/pages/dashboard/components/agent-handoff-topic-groups-fields";
import type { KnowledgeItem } from "@/lib/knowledge-items";

const topics: KnowledgeItem[] = [
  {
    id: "t1",
    type: "handoff",
    name: "Billing",
    snippet: "Billing escalations",
    updatedAt: "2026-01-01T00:00:00.000Z",
    usedByNames: [],
    groupId: "g1",
    singleton: true,
  },
];

describe("AgentHandoffTopicGroupsFields", () => {
  it("renders topic checkboxes with selected defaults", () => {
    render(
      <MemoryRouter>
        <AgentHandoffTopicGroupsFields
          topics={topics}
          selectedIds={new Set(["g1"])}
          knowledgeHref="/ws/knowledge"
          attachItemsLoading={false}
          subsectionDirty={false}
          saving={false}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole("checkbox", { name: /Billing/ })).toBeChecked();
  });

  it("links to the Knowledge page when no topics exist", () => {
    render(
      <MemoryRouter>
        <AgentHandoffTopicGroupsFields
          topics={[]}
          selectedIds={new Set()}
          knowledgeHref="/ws/knowledge"
          attachItemsLoading={false}
          subsectionDirty={false}
          saving={false}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole("link", { name: /Knowledge/i })).toHaveAttribute(
      "href",
      "/ws/knowledge",
    );
  });

  it("shows Save when subsectionDirty is true", () => {
    render(
      <MemoryRouter>
        <AgentHandoffTopicGroupsFields
          topics={[]}
          selectedIds={new Set()}
          knowledgeHref="/ws/knowledge"
          attachItemsLoading={false}
          subsectionDirty
          saving={false}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole("button", { name: "Save" })).toBeEnabled();
  });
});
