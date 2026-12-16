import { AgentConfigKnowledgeCapabilityFields } from "@/pages/dashboard/components/agent-config-knowledge-capability-fields";
import type { AgentConfigFormSectionDirtyState, AgentConfigKnowledgeCapabilityFieldsProps } from "@/types/ui";
import type { AgentConfigRecord } from "@/types/repositories";

type Props = {
  agent: AgentConfigRecord;
  sectionDirty: AgentConfigFormSectionDirtyState;
  saving: boolean;
  wsPath: (path: string) => string;
} & Pick<
  AgentConfigKnowledgeCapabilityFieldsProps,
  | "availableTools"
  | "availableSkills"
  | "facts"
  | "files"
  | "templates"
  | "handoffTopics"
  | "attachItemsLoading"
>;

function agentTabHref(wsPath: (path: string) => string, agentId: string, tab: string): string {
  const params = new URLSearchParams();
  params.set("tab", tab);
  params.set("agentId", agentId);
  return `${wsPath("/agent")}?${params.toString()}`;
}

export function AgentConfigFormKnowledgeBlock({
  agent,
  sectionDirty,
  saving,
  wsPath,
  ...lists
}: Props) {
  // All knowledge is flat items on the Knowledge page — facts, files, templates,
  // and handoff topics attach per item.
  const knowledgeHref = wsPath("/knowledge");
  return (
    <AgentConfigKnowledgeCapabilityFields
      {...lists}
      selectedTools={new Set(Array.isArray(agent.tools) ? agent.tools : [])}
      selectedSkills={new Set(Array.isArray(agent.skills) ? agent.skills : [])}
      selectedResponseTemplateGroups={new Set(
        Array.isArray(agent.response_template_groups) ? agent.response_template_groups : [],
      )}
      selectedContextGroups={new Set(Array.isArray(agent.context_groups) ? agent.context_groups : [])}
      selectedAssetGroups={new Set(Array.isArray(agent.asset_groups) ? agent.asset_groups : [])}
      selectedHandoffTopicGroups={new Set(
        Array.isArray(agent.handoff_topic_groups) ? agent.handoff_topic_groups : [],
      )}
      knowledgeHref={knowledgeHref}
      toolsTabHref={agentTabHref(wsPath, agent.id, "tools")}
      workspaceContextDirty={sectionDirty.workspaceContext}
      assetGroupsDirty={sectionDirty.assetGroups}
      responseTemplatesDirty={sectionDirty.responseTemplates}
      handoffTopicsDirty={sectionDirty.handoffTopics}
      toolsDirty={sectionDirty.tools}
      skillsDirty={sectionDirty.skills}
      saving={saving}
    />
  );
}
