import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import type {
  AgentConfigRecord,
  WorkspaceCustomToolListItem,
  WorkspaceSkillDefinitionRecord,
} from "@/types/repositories";
import type { AgentConfigConnectionOption, AgentConfigFormSectionDirtyState } from "@/types/ui";
import type { KnowledgeItem } from "@/lib/knowledge-items";
import {
  agentAutoAssignSectionDirty,
  agentConfigFormSnapshotsEqual,
  agentConnectionSectionDirty,
  agentAssetGroupsDirty,
  agentHandoffTopicGroupsDirty,
  agentProfileBehaviorDirty,
  agentProfileNameDirty,
  agentResponseTemplateGroupsDirty,
  agentSkillsDirty,
  agentToolsDirty,
  agentWorkspaceContextGroupsDirty,
  buildAgentConfigFormBaseline,
  readAgentConfigFormSnapshot,
} from "@/lib/agent-config-form-snapshot";

type Args = {
  agent: AgentConfigRecord;
  connections: AgentConfigConnectionOption[];
  availableTools: WorkspaceCustomToolListItem[];
  availableSkills: WorkspaceSkillDefinitionRecord[];
  facts: KnowledgeItem[];
  files: KnowledgeItem[];
  templates: KnowledgeItem[];
  handoffTopics: KnowledgeItem[];
};

const emptySections: AgentConfigFormSectionDirtyState = {
  profileName: false,
  profileBehavior: false,
  connection: false,
  workspaceContext: false,
  assetGroups: false,
  responseTemplates: false,
  handoffTopics: false,
  tools: false,
  skills: false,
  autoAssign: false,
};

export function useAgentConfigFormDirty({
  agent,
  connections,
  availableTools,
  availableSkills,
  facts,
  files,
  templates,
  handoffTopics,
}: Args): {
  formRef: RefObject<HTMLFormElement | null>;
  isDirty: boolean;
  sectionDirty: AgentConfigFormSectionDirtyState;
  formBaselineProps: { onChange: () => void; onInput: () => void };
} {
  const formRef = useRef<HTMLFormElement>(null);
  const [isDirty, setIsDirty] = useState(false);
  const [sectionDirty, setSectionDirty] = useState<AgentConfigFormSectionDirtyState>(emptySections);

  const contextGroupOptions = useMemo(() => facts.map((fact) => ({ id: fact.groupId })), [facts]);
  const assetGroupOptions = useMemo(() => files.map((file) => ({ id: file.groupId })), [files]);
  const templateGroupOptions = useMemo(() => templates.map((t) => ({ id: t.groupId })), [templates]);
  const handoffGroupOptions = useMemo(() => handoffTopics.map((t) => ({ id: t.groupId })), [handoffTopics]);

  const baseline = useMemo(
    () =>
      buildAgentConfigFormBaseline({
        agent,
        connections,
        availableTools,
        availableSkills,
        responseTemplateGroups: templateGroupOptions,
        contextGroupOptions,
        assetGroupOptions,
        handoffTopicGroups: handoffGroupOptions,
      }),
    [
      agent,
      connections,
      availableTools,
      availableSkills,
      templateGroupOptions,
      contextGroupOptions,
      assetGroupOptions,
      handoffGroupOptions,
    ],
  );

  useEffect(() => {
    setIsDirty(false);
    setSectionDirty(emptySections);
  }, [baseline]);

  const reconcileDirty = useCallback(() => {
    const form = formRef.current;
    if (!form) return;
    const current = readAgentConfigFormSnapshot(form);
    setIsDirty(!agentConfigFormSnapshotsEqual(baseline, current));
    setSectionDirty({
      profileName: agentProfileNameDirty(baseline, current),
      profileBehavior: agentProfileBehaviorDirty(baseline, current),
      connection: agentConnectionSectionDirty(baseline, current),
      workspaceContext: agentWorkspaceContextGroupsDirty(baseline, current),
      assetGroups: agentAssetGroupsDirty(baseline, current),
      responseTemplates: agentResponseTemplateGroupsDirty(baseline, current),
      handoffTopics: agentHandoffTopicGroupsDirty(baseline, current),
      tools: agentToolsDirty(baseline, current),
      skills: agentSkillsDirty(baseline, current),
      autoAssign: agentAutoAssignSectionDirty(baseline, current),
    });
  }, [baseline]);

  const formBaselineProps = useMemo(
    () => ({
      onChange: reconcileDirty,
      onInput: reconcileDirty,
    }),
    [reconcileDirty],
  );

  return { formRef, isDirty, sectionDirty, formBaselineProps };
}
