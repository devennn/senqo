import { useMemo, useState, type FormEvent } from "react";
import { useAgentConfigFormDirty } from "@/hooks/useAgentConfigFormDirty";
import { useTransientBooleanReset } from "@/hooks/useTransientBooleanReset";
import { TRANSIENT_SUCCESS_FEEDBACK_MS } from "@/lib/transient-feedback";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Bot } from "lucide-react";
import { api } from "@/lib/api";
import { AgentConnectionAttachFields } from "@/pages/dashboard/components/agent-connection-attach-fields";
import { AgentConfigFormAutoAssignLabelsField } from "@/pages/dashboard/components/agent-config-form-auto-assign-labels-field";
import {
  AgentAttachedKnowledgeFields,
  AgentCapabilityFields,
} from "@/pages/dashboard/components/agent-config-knowledge-capability-fields";
import { AgentProfileBehaviorFields } from "@/pages/dashboard/components/agent-profile-behavior-fields";
import { useWorkspace } from "@/context/workspace";
import type { AgentConfigFormProps } from "@/types/ui";

export function AgentConfigForm({
  agent,
  activeTab,
  connections,
  availableTools,
  availableSkills,
  facts,
  files,
  templates,
  handoffTopics,
  attachItemsLoading,
  onSaved,
}: AgentConfigFormProps) {
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const { wsPath } = useWorkspace();
  const { formRef, sectionDirty, formBaselineProps } = useAgentConfigFormDirty({
    agent,
    connections,
    availableTools,
    availableSkills,
    facts,
    files,
    templates,
    handoffTopics,
  });
  useTransientBooleanReset(saved, setSaved, TRANSIENT_SUCCESS_FEEDBACK_MS);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setSaved(false);
    setSaveError(null);
    try {
      const fd = new FormData(e.currentTarget);
      await api.put(`/api/user/agents/${agent.id}`, {
        profileName: String(fd.get("profileName") ?? ""),
        behavior: String(fd.get("behavior") ?? ""),
        tools: [...new Set(fd.getAll("tools").map(String))],
        skills: [...new Set(fd.getAll("skills").map(String))],
        responseTemplateGroups: [...new Set(fd.getAll("responseTemplateGroups").map(String))],
        contextGroups: [...new Set(fd.getAll("contextGroups").map(String))],
        assetGroups: [...new Set(fd.getAll("assetGroups").map(String))],
        handoffTopicGroups: [...new Set(fd.getAll("handoffTopicGroups").map(String))],
        attachedConnectionIds: [...new Set(fd.getAll("attachedConnectionIds").map(String))],
        autoAssignConversationLabels: fd.get("autoAssignConversationLabels") === "on",
      });
      setSaved(true);
      onSaved?.();
    } catch (submitError) {
      setSaved(false);
      setSaveError(submitError instanceof Error ? submitError.message : "Could not save agent.");
    } finally {
      setSaving(false);
    }
  }

  const attachedKey = connections
    .filter((c) => c.attachedAgentId === agent.id)
    .map((c) => c.id)
    .sort()
    .join(",");
  const knowledgeHref = wsPath("/knowledge");
  const toolsTabHref = useMemo(() => {
    const params = new URLSearchParams();
    params.set("tab", "tools");
    params.set("agentId", agent.id);
    return `${wsPath("/agent")}?${params.toString()}`;
  }, [wsPath, agent.id]);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Bot className="size-5 text-primary" />
          Agent Profile & Behavior
        </CardTitle>
        <CardDescription>
          Configure how your AI agent responds. A Save button appears next to what you changed.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          ref={formRef}
          onSubmit={(e) => { void handleSubmit(e); }}
          className="space-y-5"
          {...formBaselineProps}
        >
          <input type="hidden" name="agentId" value={agent.id} />
          {/* One form across all agent tabs; hidden sections keep their inputs in the payload. */}
          <div hidden={activeTab !== "profile"} className="space-y-5">
            <AgentProfileBehaviorFields
              agent={agent}
              profileNameDirty={sectionDirty.profileName}
              profileBehaviorDirty={sectionDirty.profileBehavior}
              saving={saving}
            />
            <AgentConnectionAttachFields
              key={`${agent.id}:${attachedKey}`}
              connections={connections}
              agentId={agent.id}
              sectionDirty={sectionDirty.connection}
              saving={saving}
            />
            <AgentConfigFormAutoAssignLabelsField
              defaultChecked={agent.auto_assign_conversation_labels !== false}
              sectionDirty={sectionDirty.autoAssign}
              saving={saving}
            />
          </div>
          <div hidden={activeTab !== "knowledge"} className="space-y-5">
            <AgentAttachedKnowledgeFields
              facts={facts}
              templates={templates}
              handoffTopics={handoffTopics}
              selectedContextGroups={new Set(Array.isArray(agent.context_groups) ? agent.context_groups : [])}
              selectedResponseTemplateGroups={new Set(
                Array.isArray(agent.response_template_groups) ? agent.response_template_groups : [],
              )}
              selectedHandoffTopicGroups={new Set(
                Array.isArray(agent.handoff_topic_groups) ? agent.handoff_topic_groups : [],
              )}
              knowledgeHref={knowledgeHref}
              attachItemsLoading={attachItemsLoading}
              workspaceContextDirty={sectionDirty.workspaceContext}
              responseTemplatesDirty={sectionDirty.responseTemplates}
              handoffTopicsDirty={sectionDirty.handoffTopics}
              saving={saving}
            />
          </div>
          <div hidden={activeTab !== "capability"} className="space-y-5">
            <AgentCapabilityFields
              files={files}
              availableTools={availableTools}
              availableSkills={availableSkills}
              selectedAssetGroups={new Set(Array.isArray(agent.asset_groups) ? agent.asset_groups : [])}
              selectedTools={new Set(Array.isArray(agent.tools) ? agent.tools : [])}
              selectedSkills={new Set(Array.isArray(agent.skills) ? agent.skills : [])}
              knowledgeHref={knowledgeHref}
              toolsTabHref={toolsTabHref}
              attachItemsLoading={attachItemsLoading}
              assetGroupsDirty={sectionDirty.assetGroups}
              toolsDirty={sectionDirty.tools}
              skillsDirty={sectionDirty.skills}
              saving={saving}
            />
          </div>
          {saveError ? (
            <p className="text-sm text-destructive">{saveError}</p>
          ) : saved ? (
            <p className="text-sm text-primary">Saved successfully.</p>
          ) : null}
        </form>
      </CardContent>
    </Card>
  );
}
