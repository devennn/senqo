import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import {
  agentWorkspaceContextGroupsDirty,
  buildAgentConfigFormBaseline,
  readAgentConfigFormSnapshot,
} from "@/lib/agent-config-form-snapshot";
import { AGENT_ATTACH_UI_PAGE_SIZE } from "@/lib/agent-attach-limits";
import { AgentFactsAttachFields } from "@/pages/dashboard/components/agent-facts-attach-fields";
import type { KnowledgeItem } from "@/lib/knowledge-items";

function makeFact(overrides: Partial<KnowledgeItem>): KnowledgeItem {
  return {
    id: "entry-x",
    type: "fact",
    name: "Fact X",
    snippet: "Body",
    updatedAt: "2026-12-01T00:00:00.000Z",
    usedByNames: [],
    groupId: "group-x",
    singleton: true,
    groupItemCount: 1,
    ...overrides,
  };
}

function makeFacts(count: number): KnowledgeItem[] {
  return Array.from({ length: count }, (_, index) =>
    makeFact({ id: `e${index + 1}`, groupId: `g${index + 1}`, name: `Fact ${index + 1}` }),
  );
}

describe("AgentFactsAttachFields", () => {
  // Long fact lists stay short (one page of rows), and a selected fact paged out of
  // view must still be attached by its group id when the profile form saves.
  it("pages facts and keeps an off-page selection attached by group id", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <MemoryRouter>
        <form>
          <AgentFactsAttachFields
            facts={makeFacts(10)}
            selectedIds={new Set(["g9"])}
            knowledgeHref="/ws/knowledge"
            attachItemsLoading={false}
            subsectionDirty={false}
            saving={false}
          />
        </form>
      </MemoryRouter>,
    );

    expect(screen.getAllByRole("checkbox")).toHaveLength(AGENT_ATTACH_UI_PAGE_SIZE);

    await user.click(screen.getByRole("button", { name: "Next page" }));

    expect(screen.getByRole("checkbox", { name: /^Fact 9\b/ })).toBeChecked();
    const form = container.querySelector("form");
    expect(form).not.toBeNull();
    expect(new FormData(form!).getAll("contextGroups").map(String)).toEqual(["g9"]);
  });

  // Legacy imported bundles share one backing group: checking one member checks its
  // siblings, and the shared group id lands in the payload (the form submit dedupes).
  it("toggles imported-bundle siblings together through their shared group id", async () => {
    const user = userEvent.setup();
    const { container } = render(
      <MemoryRouter>
        <form>
          <AgentFactsAttachFields
            facts={[
              makeFact({ id: "e1", groupId: "g-bundle", name: "Entry A", singleton: false, groupItemCount: 2 }),
              makeFact({ id: "e2", groupId: "g-bundle", name: "Entry B", singleton: false, groupItemCount: 2 }),
            ]}
            selectedIds={new Set()}
            knowledgeHref="/ws/knowledge"
            attachItemsLoading={false}
            subsectionDirty={false}
            saving={false}
          />
        </form>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("checkbox", { name: /^Entry A\b/ }));

    expect(screen.getByRole("checkbox", { name: /^Entry B\b/ })).toBeChecked();
    // Both bundle members carry the set hint so the shared behavior is explicit.
    expect(screen.getAllByText("Also attaches 1 more fact as a set")).toHaveLength(2);
    expect([...new Set(new FormData(container.querySelector("form")!).getAll("contextGroups").map(String))]).toEqual([
      "g-bundle",
    ]);
  });

  // While the item list is still loading, attached ids must survive a save via hidden inputs.
  it("keeps attached ids in the payload while items are loading", () => {
    const { container } = render(
      <MemoryRouter>
        <form>
          <AgentFactsAttachFields
            facts={[]}
            selectedIds={new Set(["g-attached"])}
            knowledgeHref="/ws/knowledge"
            attachItemsLoading={true}
            subsectionDirty={false}
            saving={false}
          />
        </form>
      </MemoryRouter>,
    );

    expect(screen.getByText("Loading facts…")).toBeVisible();
    expect(new FormData(container.querySelector("form")!).getAll("contextGroups")).toEqual(["g-attached"]);
  });

  // The profile form recomputes dirty sections from FormData inside the same change event, so the
  // inline Save must appear on the first click of a controlled checkbox.
  it("marks the facts section dirty on the first check", async () => {
    const user = userEvent.setup();
    const baseline = buildAgentConfigFormBaseline({
      agent: {
        id: "a1",
        profile_name: "Agent",
        behavior: "",
        tools: [],
        skills: [],
        updated_at: "2026-01-01T00:00:00.000Z",
        first_used_at: null,
        auto_assign_conversation_labels: true,
        response_template_groups: [],
        handoff_topic_groups: [],
        context_groups: [],
        asset_groups: [],
        handoff_notify_user_ids: [],
      },
      connections: [],
      availableTools: [],
      availableSkills: [],
      responseTemplateGroups: [],
      contextGroupOptions: [],
      assetGroupOptions: [],
      handoffTopicGroups: [],
    });
    let dirty = false;
    render(
      <MemoryRouter>
        <form
          onChange={(event) => {
            dirty = agentWorkspaceContextGroupsDirty(
              baseline,
              readAgentConfigFormSnapshot(event.currentTarget),
            );
          }}
        >
          <AgentFactsAttachFields
            facts={makeFacts(6)}
            selectedIds={new Set()}
            knowledgeHref="/ws/knowledge"
            attachItemsLoading={false}
            subsectionDirty={false}
            saving={false}
          />
        </form>
      </MemoryRouter>,
    );

    await user.click(screen.getByRole("checkbox", { name: /^Fact 1\b/ }));

    expect(dirty).toBe(true);
  });
});
