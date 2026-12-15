import { AlertCircle, Search, Send } from "lucide-react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Props = {
  query: string;
  onQueryChange: (query: string) => void;
  needsAttentionOnly: boolean;
  onNeedsAttentionChange: (value: boolean) => void;
  sendableOnly: boolean;
  onSendableOnlyChange: (value: boolean) => void;
  attentionCount: number;
};

export function chipClassName(selected: boolean): string {
  return cn(
    "inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
    selected
      ? "border-primary/40 bg-secondary text-primary"
      : "border-border bg-transparent text-muted-foreground hover:border-primary/30 hover:text-foreground",
  );
}

/** Toolbar above the tiles: search, then the "can be sent" and needs-attention filters. */
export function KnowledgeItemsToolbar({
  query,
  onQueryChange,
  needsAttentionOnly,
  onNeedsAttentionChange,
  sendableOnly,
  onSendableOnlyChange,
  attentionCount,
}: Props) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative w-full sm:w-72">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden
        />
        <Input
          type="search"
          value={query}
          onChange={(event) => onQueryChange(event.target.value)}
          placeholder="Search facts and files"
          aria-label="Search knowledge items"
          className="pl-8"
        />
      </div>
      <div className="flex shrink-0 items-center gap-1.5 sm:ml-auto">
        <button
          type="button"
          aria-pressed={sendableOnly}
          onClick={() => onSendableOnlyChange(!sendableOnly)}
          className={chipClassName(sendableOnly)}
        >
          <Send className="size-3.5" aria-hidden />
          Can be sent
        </button>
        <button
          type="button"
          aria-pressed={needsAttentionOnly}
          onClick={() => onNeedsAttentionChange(!needsAttentionOnly)}
          className={chipClassName(needsAttentionOnly)}
        >
          <AlertCircle className="size-3.5" aria-hidden />
          Needs attention
          {attentionCount > 0 ? <span className="tabular-nums">({attentionCount})</span> : null}
        </button>
      </div>
    </div>
  );
}
