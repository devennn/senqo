import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { KnowledgeActionResult } from "@/hooks/useKnowledgeItems";

type Props = {
  open: boolean;
  /** Dialog + field labels; ids are prefixed with `idPrefix` for tests. */
  title: string;
  description: string;
  nameFieldLabel: string;
  bodyFieldLabel: string;
  bodyPlaceholder: string;
  idPrefix: "template" | "handoff";
  saveLabel: string;
  onClose: () => void;
  onSubmit: (input: { name: string; body: string }) => Promise<KnowledgeActionResult>;
};

/** Shared add dialog for text-based knowledge items (reply templates, handoff topics). */
export function KnowledgeAddTextItemDialog({
  open,
  title,
  description,
  nameFieldLabel,
  bodyFieldLabel,
  bodyPlaceholder,
  idPrefix,
  saveLabel,
  onClose,
  onSubmit,
}: Props) {
  const [name, setName] = useState("");
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function reset() {
    setName("");
    setBody("");
    setError(null);
  }

  const canSave = name.trim() !== "" && body.trim() !== "" && !submitting;

  async function handleSave() {
    if (!canSave) return;
    setSubmitting(true);
    setError(null);
    const result = await onSubmit({ name: name.trim(), body: body.trim() });
    setSubmitting(false);
    if (result.ok) {
      reset();
      onClose();
      return;
    }
    setError(result.error ?? "Unexpected error. Please check logs.");
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !submitting) {
          reset();
          onClose();
        }
      }}
    >
      <DialogContent className="sm:max-w-lg" showCloseButton>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`knowledge-add-${idPrefix}-name`}>{nameFieldLabel}</Label>
            <Input
              id={`knowledge-add-${idPrefix}-name`}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`knowledge-add-${idPrefix}-body`}>{bodyFieldLabel}</Label>
            <Textarea
              id={`knowledge-add-${idPrefix}-body`}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              rows={4}
              placeholder={bodyPlaceholder}
            />
          </div>
        </div>
        {error ? <p className="text-xs text-destructive">{error}</p> : null}
        <DialogFooter>
          <Button type="button" variant="outline" size="sm" disabled={submitting} onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" size="sm" disabled={!canSave} onClick={() => void handleSave()}>
            {submitting ? "Saving…" : saveLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
