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
  onClose: () => void;
  onSubmit: (input: { name: string; body: string }) => Promise<KnowledgeActionResult>;
};

/** Add fact flow: name + body, saved as its own knowledge item. */
export function KnowledgeAddFactDialog({ open, onClose, onSubmit }: Props) {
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
          <DialogTitle>Add fact</DialogTitle>
          <DialogDescription>One fact the agent should know and repeat to customers.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="knowledge-add-fact-name">Name</Label>
            <Input
              id="knowledge-add-fact-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. Operating Hours"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="knowledge-add-fact-body">Fact</Label>
            <Textarea
              id="knowledge-add-fact-body"
              value={body}
              onChange={(event) => setBody(event.target.value)}
              rows={7}
              placeholder="What should the agent know?"
            />
          </div>
        </div>
        {error ? <p className="text-xs text-destructive">{error}</p> : null}
        <DialogFooter>
          <Button type="button" variant="outline" size="sm" disabled={submitting} onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" size="sm" disabled={!canSave} onClick={() => void handleSave()}>
            {submitting ? "Saving…" : "Save fact"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
