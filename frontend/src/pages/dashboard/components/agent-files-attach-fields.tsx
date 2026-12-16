import { Link } from "react-router-dom";
import { Paperclip } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { InlineHelpHint } from "@/components/ui/inline-help-hint";
import { AgentAttachCheckboxList } from "@/pages/dashboard/components/agent-attach-checkbox-list";
import type { AgentFilesAttachFieldsProps } from "@/types/ui";

/** Attach individual files and references to an agent; legacy imported bundles attach as a set. */
export function AgentFilesAttachFields({
  files,
  selectedIds,
  knowledgeHref,
  attachItemsLoading,
  subsectionDirty,
  saving,
}: AgentFilesAttachFieldsProps) {
  function fileHint(file: AgentFilesAttachFieldsProps["files"][number]): string {
    if (file.groupItemCount > 1) {
      return `Also attaches ${file.groupItemCount - 1} more item${file.groupItemCount === 2 ? "" : "s"} as a set`;
    }
    return file.type === "reference" ? "Reference · re-read at chat time" : "Sendable";
  }

  return (
    <fieldset className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Label className="flex shrink-0 items-center gap-2">
            <Paperclip className="size-3.5 text-muted-foreground" />
            Files &amp; references
          </Label>
          <InlineHelpHint label="About files and references">
            <p>
              Sendable files go out on WhatsApp when the agent decides to; references are re-read at
              chat time so spreadsheets stay fresh. Files that arrived together (for example via
              Import docs) attach as a set — checking one attaches the whole set. Manage them on the
              Knowledge page.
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
            <input key={id} type="hidden" name="assetGroups" value={id} />
          ))}
          <p className="text-xs text-muted-foreground">Loading files…</p>
        </>
      ) : files.length > 0 ? (
        <AgentAttachCheckboxList
          fieldName="assetGroups"
          items={files.map((file) => ({
            id: file.id,
            value: file.groupId,
            name: file.name,
            hint: fileHint(file),
          }))}
          selectedIds={selectedIds}
        />
      ) : (
        <p className="text-xs text-muted-foreground">
          None yet. Add docs or assets on the{" "}
          <Link to={knowledgeHref} className="font-medium text-primary underline-offset-4 hover:underline">
            Knowledge
          </Link>{" "}
          page, then return here to attach them.
        </p>
      )}
    </fieldset>
  );
}
