import { Link } from "react-router-dom";
import { Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { InlineHelpHint } from "@/components/ui/inline-help-hint";
import { AgentAttachCheckboxList } from "@/pages/dashboard/components/agent-attach-checkbox-list";
import type { AgentHandoffTopicAttachFieldsProps } from "@/types/ui";

/** Attach individual handoff topics to an agent; legacy imported bundles attach as a set. */
export function AgentHandoffTopicGroupsFields({
  topics,
  selectedIds,
  knowledgeHref,
  attachItemsLoading,
  subsectionDirty,
  saving,
}: AgentHandoffTopicAttachFieldsProps) {
  return (
    <fieldset className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Label className="flex shrink-0 items-center gap-2">
            <Users className="size-3.5 text-muted-foreground" />
            Handoff topics
          </Label>
          <InlineHelpHint label="About handoff topics">
            <p>
              Escalations that transfer the conversation to a human, with the topic passed to
              `handoff_to_human`. Notify teammates per agent below; manage topics on the Knowledge
              page.
            </p>
          </InlineHelpHint>
        </div>
        {subsectionDirty ? (
          <Button type="submit" size="sm" disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </Button>
        ) : null}
      </div>
      {attachItemsLoading ? (
        <>
          {[...selectedIds].map((id) => (
            <input key={id} type="hidden" name="handoffTopicGroups" value={id} />
          ))}
          <p className="text-xs text-muted-foreground">Loading topics…</p>
        </>
      ) : topics.length > 0 ? (
        <AgentAttachCheckboxList
          fieldName="handoffTopicGroups"
          items={topics.map((topic) => ({
            id: topic.id,
            value: topic.groupId,
            name: topic.name,
            hint: topic.singleton ? undefined : "Attaches with its import group",
          }))}
          selectedIds={selectedIds}
        />
      ) : (
        <p className="text-xs text-muted-foreground">
          None yet. Add handoff topics on the{" "}
          <Link to={knowledgeHref} className="font-medium text-primary underline-offset-4 hover:underline">
            Knowledge
          </Link>{" "}
          page, then return here to attach them.
        </p>
      )}
    </fieldset>
  );
}
