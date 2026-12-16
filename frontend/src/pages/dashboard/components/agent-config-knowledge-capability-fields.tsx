import { AgentToolsFields } from "@/pages/dashboard/components/agent-tools-fields";
import { AgentResponseTemplateGroupsFields } from "@/pages/dashboard/components/agent-response-template-groups-fields";
import { AgentHandoffTopicGroupsFields } from "@/pages/dashboard/components/agent-handoff-topic-groups-fields";
import { AgentFilesAttachFields } from "@/pages/dashboard/components/agent-files-attach-fields";
import { AgentFactsAttachFields } from "@/pages/dashboard/components/agent-facts-attach-fields";
import type {
  AgentAttachedKnowledgeFieldsProps,
  AgentCapabilityFieldsProps,
} from "@/types/ui";

/** Attached knowledge tab: facts, reply templates, and handoff topics. */
export function AgentAttachedKnowledgeFields({
  facts,
  templates,
  handoffTopics,
  selectedContextGroups,
  selectedResponseTemplateGroups,
  selectedHandoffTopicGroups,
  knowledgeHref,
  attachItemsLoading,
  workspaceContextDirty,
  responseTemplatesDirty,
  handoffTopicsDirty,
  saving,
}: AgentAttachedKnowledgeFieldsProps) {
  return (
    <>
      <AgentFactsAttachFields
        facts={facts}
        selectedIds={selectedContextGroups}
        knowledgeHref={knowledgeHref}
        attachItemsLoading={attachItemsLoading}
        subsectionDirty={workspaceContextDirty}
        saving={saving}
      />
      <AgentResponseTemplateGroupsFields
        templates={templates}
        selectedIds={selectedResponseTemplateGroups}
        knowledgeHref={knowledgeHref}
        attachItemsLoading={attachItemsLoading}
        subsectionDirty={responseTemplatesDirty}
        saving={saving}
      />
      <AgentHandoffTopicGroupsFields
        topics={handoffTopics}
        selectedIds={selectedHandoffTopicGroups}
        knowledgeHref={knowledgeHref}
        attachItemsLoading={attachItemsLoading}
        subsectionDirty={handoffTopicsDirty}
        saving={saving}
      />
    </>
  );
}

/** Capability tab: files & references plus tools and skills. */
export function AgentCapabilityFields({
  files,
  availableTools,
  availableSkills,
  selectedAssetGroups,
  selectedTools,
  selectedSkills,
  knowledgeHref,
  toolsTabHref,
  attachItemsLoading,
  assetGroupsDirty,
  toolsDirty,
  skillsDirty,
  saving,
}: AgentCapabilityFieldsProps) {
  return (
    <>
      <AgentFilesAttachFields
        files={files}
        selectedIds={selectedAssetGroups}
        knowledgeHref={knowledgeHref}
        attachItemsLoading={attachItemsLoading}
        subsectionDirty={assetGroupsDirty}
        saving={saving}
      />
      <AgentToolsFields
        tools={availableTools}
        skills={availableSkills}
        selectedTools={selectedTools}
        selectedSkills={selectedSkills}
        toolsDirty={toolsDirty}
        skillsDirty={skillsDirty}
        saving={saving}
        toolsTabHref={toolsTabHref}
      />
    </>
  );
}
