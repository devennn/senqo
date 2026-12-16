import { Link } from "react-router-dom";
import { ScrollText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { InlineHelpHint } from "@/components/ui/inline-help-hint";
import { AgentAttachCheckboxList } from "@/pages/dashboard/components/agent-attach-checkbox-list";
import type { AgentFactsAttachFieldsProps } from "@/types/ui";

/** Attach individual facts to an agent; legacy imported bundles attach as a set. */
export function AgentFactsAttachFields({
  facts,
  selectedIds,
  knowledgeHref,
  attachItemsLoading,
  subsectionDirty,
  saving,
}: AgentFactsAttachFieldsProps) {
  return (
    <fieldset className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Label className="flex shrink-0 items-center gap-2">
            <ScrollText className="size-3.5 text-muted-foreground" />
            Facts
          </Label>
          <InlineHelpHint label="About facts">
            <p>
              Individual facts from the Knowledge library. Select the ones this agent should know;
              edit them on the Knowledge page. Facts that arrived together (for example via
              Import docs) attach as a set — checking one attaches the whole set.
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
            <input key={id} type="hidden" name="contextGroups" value={id} />
          ))}
          <p className="text-xs text-muted-foreground">Loading facts…</p>
        </>
      ) : facts.length > 0 ? (
        <AgentAttachCheckboxList
          fieldName="contextGroups"
          items={facts.map((fact) => ({
            id: fact.id,
            value: fact.groupId,
            name: fact.name,
            hint:
              fact.groupItemCount > 1
                ? `Also attaches ${fact.groupItemCount - 1} more fact${fact.groupItemCount === 2 ? "" : "s"} as a set`
                : undefined,
          }))}
          selectedIds={selectedIds}
        />
      ) : (
        <p className="text-xs text-muted-foreground">
          None yet. Add facts on the{" "}
          <Link to={knowledgeHref} className="font-medium text-primary underline-offset-4 hover:underline">
            Knowledge
          </Link>{" "}
          page, then return here to attach them.
        </p>
      )}
    </fieldset>
  );
}
