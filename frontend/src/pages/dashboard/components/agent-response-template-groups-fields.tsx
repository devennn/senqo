import { Link } from "react-router-dom";
import { MessagesSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { InlineHelpHint } from "@/components/ui/inline-help-hint";
import { AgentAttachCheckboxList } from "@/pages/dashboard/components/agent-attach-checkbox-list";
import type { AgentResponseTemplateAttachFieldsProps } from "@/types/ui";

/** Attach individual reply templates to an agent; legacy imported bundles attach as a set. */
export function AgentResponseTemplateGroupsFields({
  templates,
  selectedIds,
  knowledgeHref,
  attachItemsLoading,
  subsectionDirty,
  saving,
}: AgentResponseTemplateAttachFieldsProps) {
  return (
    <fieldset className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Label className="flex shrink-0 items-center gap-2">
            <MessagesSquare className="size-3.5 text-muted-foreground" />
            Reply templates
          </Label>
          <InlineHelpHint label="About reply templates">
            <p>
              Question-and-answer replies the agent must send exactly on WhatsApp (same facts and
              wording), translated to match the customer&apos;s language when needed. Manage them on
              the Knowledge page.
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
            <input key={id} type="hidden" name="responseTemplateGroups" value={id} />
          ))}
          <p className="text-xs text-muted-foreground">Loading templates…</p>
        </>
      ) : templates.length > 0 ? (
        <AgentAttachCheckboxList
          fieldName="responseTemplateGroups"
          items={templates.map((template) => ({
            id: template.id,
            value: template.groupId,
            name: template.name,
            hint: template.singleton ? undefined : "Attaches with its import group",
          }))}
          selectedIds={selectedIds}
        />
      ) : (
        <p className="text-xs text-muted-foreground">
          None yet. Add reply templates on the{" "}
          <Link to={knowledgeHref} className="font-medium text-primary underline-offset-4 hover:underline">
            Knowledge
          </Link>{" "}
          page, then return here to attach them.
        </p>
      )}
    </fieldset>
  );
}
