import { describe, it, expect } from "vitest";
import type { AgentConfigRecord, WorkspaceCustomToolListItem, WorkspaceSkillDefinitionRecord } from "@/types/repositories";

const { buildAgentConfigFormBaseline, agentProfileNameDirty, agentProfileBehaviorDirty } =
  await import("@/lib/agent-config-form-snapshot");

const agent: AgentConfigRecord = {
  id: "a1",
  profile_name: "My Agent",
  behavior: "Be helpful",
  tools: ["tool_a"],
  skills: ["skill_a"],
  updated_at: "2026-01-01T00:00:00.000Z",
  first_used_at: null,
  response_template_groups: ["rt1"],
  context_groups: ["ctx1"],
  asset_groups: [],
  handoff_topic_groups: [],
  handoff_notify_user_ids: [],
  evals_enabled: true,
  auto_assign_conversation_labels: true,
};
const tool: WorkspaceCustomToolListItem = {
  id: "t1",
  workspace_id: "ws1",
  tool_key: "tool_a",
  display_name: "Tool A",
  description: "",
  required_env: [],
  is_active: true,
  source_hash: "abc",
  created_at: "",
  updated_at: "",
};
const skill: WorkspaceSkillDefinitionRecord = {
  id: "s1",
  workspace_id: "ws1",
  skill_key: "skill_a",
  display_name: "Skill A",
  description: "",
  is_active: true,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
};

describe("useAgentConfigFormDirty helpers", () => {
  it("agentProfileNameDirty detects a name change from baseline", () => {
    const baseline = buildAgentConfigFormBaseline({
      agent,
      connections: [],
      availableTools: [tool],
      availableSkills: [skill],
      responseTemplateGroups: [],
      contextGroupOptions: [],
      assetGroupOptions: [],
      handoffTopicGroups: [],
    });
    expect(agentProfileNameDirty(baseline, { ...baseline, profileName: "Different" })).toBe(true);
    expect(agentProfileNameDirty(baseline, { ...baseline })).toBe(false);
  });

  it("agentProfileBehaviorDirty detects a behavior change from baseline", () => {
    const baseline = buildAgentConfigFormBaseline({
      agent,
      connections: [],
      availableTools: [tool],
      availableSkills: [skill],
      responseTemplateGroups: [],
      contextGroupOptions: [],
      assetGroupOptions: [],
      handoffTopicGroups: [],
    });
    expect(agentProfileBehaviorDirty(baseline, { ...baseline, behavior: "Changed" })).toBe(true);
    expect(agentProfileBehaviorDirty(baseline, { ...baseline })).toBe(false);
  });
});
