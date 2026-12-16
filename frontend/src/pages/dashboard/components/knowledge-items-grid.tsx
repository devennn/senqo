import type { LucideIcon } from "lucide-react";
import { ExternalLink, MessagesSquare, Paperclip, ScrollText, User } from "lucide-react";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  type KnowledgeItem,
  type KnowledgeItemType,
} from "@/lib/knowledge-items";
import { formatKnowledgeUpdatedAt, isKnowledgeStale } from "@/lib/knowledge-updated-at";
import { cn } from "@/lib/utils";

const TYPE_ICONS: Record<KnowledgeItemType, LucideIcon> = {
  fact: ScrollText,
  file: Paperclip,
  reference: ExternalLink,
  template: MessagesSquare,
  handoff: User,
};

function TypeIconSquare({ type }: { type: KnowledgeItemType }) {
  const Icon = TYPE_ICONS[type];
  // Sendable files stand out with a solid primary tile; facts and references stay light.
  const sendable = type === "file";
  return (
    <span
      className={cn(
        "flex size-9 shrink-0 items-center justify-center rounded-md",
        sendable ? "bg-primary text-primary-foreground" : "bg-secondary text-primary",
      )}
      aria-hidden
    >
      <Icon className="size-4" />
    </span>
  );
}

function itemMeta(item: KnowledgeItem): { updated: string; stale: boolean; usedBy: string } {
  const usedBy =
    item.usedByNames.length === 0
      ? "Not attached to any agent"
      : item.usedByNames.length <= 2
        ? `Used by ${item.usedByNames.join(", ")}`
        : `Used by ${item.usedByNames.length} agents`;
  return { updated: formatKnowledgeUpdatedAt(item.updatedAt), stale: isKnowledgeStale(item.updatedAt), usedBy };
}

type GridProps = {
  items: KnowledgeItem[];
  onOpen: (item: KnowledgeItem) => void;
};

/** Drive-style tiles, five columns on wide screens: icon, name, snippet, recency and usage. */
export function KnowledgeItemsGrid({ items, onOpen }: GridProps) {
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {items.map((item) => {
        const meta = itemMeta(item);
        return (
          <li key={item.id}>
            <button
              type="button"
              onClick={() => onOpen(item)}
              className="group flex h-full w-full flex-col gap-2 rounded-xl border border-border/70 bg-card p-4 text-left shadow-soft transition-colors hover:border-primary/40"
            >
              <div className="flex min-w-0 items-center gap-2">
                <TypeIconSquare type={item.type} />
                <p className="min-w-0 truncate text-sm font-semibold text-foreground">{item.name}</p>
              </div>
              <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">{item.snippet}</p>
              <div className="mt-auto border-t border-border/50 pt-2 text-xs text-muted-foreground">
                <p className="truncate">
                  {meta.updated}
                  {meta.stale ? <span className="text-amber-700 dark:text-amber-400"> · May be outdated</span> : null}
                </p>
                <p className="mt-0.5 truncate">{meta.usedBy}</p>
              </div>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

type EmptyProps = {
  needsAttentionOnly: boolean;
  hasItems: boolean;
};

/** Empty states for the tile grid: nothing yet, filters matched nothing, or nothing needs attention. */
export function KnowledgeItemsEmpty({ needsAttentionOnly, hasItems }: EmptyProps) {
  return (
    <Card className="border-dashed">
      <CardHeader>
        <CardTitle>
          {needsAttentionOnly ? "Nothing needs attention" : hasItems ? "No items match" : "No knowledge yet"}
        </CardTitle>
        <CardDescription>
          {needsAttentionOnly
            ? "Every fact and file is recently updated and attached to at least one agent."
            : hasItems
              ? "Try a different search."
              : "Add a fact, add a doc or asset, or use Import docs to draft knowledge from files."}
        </CardDescription>
      </CardHeader>
    </Card>
  );
}
