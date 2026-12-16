import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { InlineHelpHint } from "@/components/ui/inline-help-hint";
import {
  formatKnowledgeItemRef,
  KNOWLEDGE_ITEM_TYPE_LABELS,
  type KnowledgeItem,
} from "@/lib/knowledge-items";
import { formatKnowledgeUpdatedAt, formatKnowledgeUpdatedAtTitle, isKnowledgeStale } from "@/lib/knowledge-updated-at";
import type { KnowledgeActionResult } from "@/hooks/useKnowledgeItems";
import { AddKnowledgeToEvalButton } from "@/pages/dashboard/evals/components/add-knowledge-to-eval-button";
import { AgentHandoffAttachDialog } from "@/pages/dashboard/components/agent-handoff-attach-dialog";
import type { AgentConfigRecord, WorkspaceHandoffTopicGroupSummary } from "@/types/repositories";

type Props = {
  item: KnowledgeItem | null;
  agents: AgentConfigRecord[];
  onClose: () => void;
  onSave: (item: KnowledgeItem, name: string, body: string) => Promise<KnowledgeActionResult>;
  onDelete: (item: KnowledgeItem) => Promise<KnowledgeActionResult>;
  onReloadAgents: () => Promise<void>;
};

const EVAL_KINDS: Partial<Record<KnowledgeItem["type"], "context" | "template" | "handoff">> = {
  fact: "context",
  template: "template",
  handoff: "handoff",
};

const FIELD_LABELS: Record<KnowledgeItem["type"], { primary: string; secondary: string }> = {
  fact: { primary: "Name", secondary: "Fact" },
  file: { primary: "File", secondary: "Description" },
  reference: { primary: "File", secondary: "Description" },
  template: { primary: "Question", secondary: "Answer" },
  handoff: { primary: "Topic", secondary: "Description" },
};

/**
 * Edit dialog opened from a tile, with fields per item type. Save stays disabled
 * until something changed; delete asks for a second click.
 */
export function KnowledgeItemEditDialog({ item, agents, onClose, onSave, onDelete, onReloadAgents }: Props) {
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [handoffSettingsOpen, setHandoffSettingsOpen] = useState(false);

  const handoffGroupSummary: WorkspaceHandoffTopicGroupSummary | null =
    item?.type === "handoff"
      ? {
          id: item.groupId,
          name: item.name,
          updated_at: item.updatedAt,
          entry_count: item.groupItemCount,
        }
      : null;

  useEffect(() => {
    setName(item?.name ?? "");
    setBody(item?.snippet ?? "");
    setConfirmDelete(false);
    setError(null);
  }, [item]);

  const nameEditable = item?.type === "fact" || item?.type === "template" || item?.type === "handoff";
  const labels = item ? FIELD_LABELS[item.type] : FIELD_LABELS.fact;
  const dirty = item !== null && (name !== item.name || body !== item.snippet);

  function reset() {
    setName("");
    setBody("");
    setError(null);
    setConfirmDelete(false);
  }

  async function handleSave() {
    if (!item || !dirty || saving) return;
    setSaving(true);
    setError(null);
    const result = await onSave(item, name.trim(), body.trim());
    setSaving(false);
    if (result.ok) {
      reset();
      onClose();
      return;
    }
    setError(result.error ?? "Unexpected error. Please check logs.");
  }

  async function handleDelete() {
    if (!item) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setDeleting(true);
    setError(null);
    const result = await onDelete(item);
    setDeleting(false);
    if (result.ok) {
      reset();
      onClose();
      return;
    }
    setConfirmDelete(false);
    setError(result.error ?? "Unexpected error. Please check logs.");
  }

  return (
    <Dialog
      open={item !== null}
      onOpenChange={(open) => {
        if (!open && !saving && !deleting) {
          reset();
          onClose();
        }
      }}
    >
      <DialogContent className="sm:max-w-lg" showCloseButton>
        {item ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex flex-wrap items-center gap-2">
                <span className="min-w-0">{nameEditable ? name : item.name}</span>
                <Badge variant="secondary">{KNOWLEDGE_ITEM_TYPE_LABELS[item.type]}</Badge>
                <InlineHelpHint className="size-6 shrink-0" label="How replies cite this">
                  <p>
                    When a reply uses this item, operator insights show a chip like{" "}
                    <span className="font-mono text-xs">{formatKnowledgeItemRef(item)}</span> that links back here.
                  </p>
                </InlineHelpHint>
              </DialogTitle>
              <DialogDescription>
                {formatKnowledgeUpdatedAt(item.updatedAt)} ·{" "}
                <span title={formatKnowledgeUpdatedAtTitle(item.updatedAt) || undefined}>
                  {isKnowledgeStale(item.updatedAt) ? "May be outdated · " : ""}
                </span>
                {item.usedByNames.length === 0
                  ? "Not attached to any agent"
                  : `Used by ${item.usedByNames.join(", ")}`}
              </DialogDescription>
            </DialogHeader>
            <div className="flex flex-col gap-4">
              {nameEditable ? (
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="knowledge-edit-item-name">{labels.primary}</Label>
                  <Input
                    id="knowledge-edit-item-name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                  />
                </div>
              ) : (
                <div className="flex flex-col gap-1.5">
                  <Label>{labels.primary}</Label>
                  <p className="text-sm font-medium text-foreground">{item.name}</p>
                </div>
              )}
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="knowledge-edit-item-body">{labels.secondary}</Label>
                <Textarea
                  id="knowledge-edit-item-body"
                  value={body}
                  onChange={(event) => setBody(event.target.value)}
                  rows={item.type === "fact" ? 7 : 4}
                  placeholder={
                    item.type === "template"
                      ? "The reply the agent should send verbatim."
                      : item.type === "handoff"
                        ? "When should a human take over?"
                        : item.type === "fact"
                          ? "What should the agent know?"
                          : "What is in this file?"
                  }
                />
              </div>
            </div>
            {error ? <p className="text-xs text-destructive">{error}</p> : null}
            <DialogFooter className="items-center gap-2 sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  disabled={saving || deleting}
                  onClick={() => void handleDelete()}
                >
                  {deleting ? "Deleting…" : confirmDelete ? "Confirm delete" : "Delete"}
                </Button>
                {item && EVAL_KINDS[item.type] ? (
                  <AddKnowledgeToEvalButton
                    kind={EVAL_KINDS[item.type]!}
                    entryId={item.id}
                    disabled={saving || deleting}
                  />
                ) : null}
                {item?.type === "handoff" ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={saving || deleting}
                    onClick={() => setHandoffSettingsOpen(true)}
                  >
                    Handoff settings
                  </Button>
                ) : null}
              </div>
              <div className="flex gap-2">
                <Button type="button" variant="outline" size="sm" disabled={saving || deleting} onClick={onClose}>
                  Cancel
                </Button>
                <Button type="button" size="sm" disabled={!dirty || saving || deleting} onClick={() => void handleSave()}>
                  {saving ? "Saving…" : "Save"}
                </Button>
              </div>
            </DialogFooter>
            {item?.type === "handoff" ? (
              <AgentHandoffAttachDialog
                open={handoffSettingsOpen}
                onOpenChange={setHandoffSettingsOpen}
                group={handoffGroupSummary}
                agents={agents}
                onSaved={onReloadAgents}
              />
            ) : null}
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
