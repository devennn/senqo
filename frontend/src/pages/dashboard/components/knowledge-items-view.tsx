import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { KNOWLEDGE_ITEMS_UI_PAGE_SIZE, type KnowledgeItem } from "@/lib/knowledge-items";
import { TablePagination } from "@/pages/dashboard/components/table-pagination";
import { KnowledgeItemsEmpty, KnowledgeItemsGrid } from "@/pages/dashboard/components/knowledge-items-grid";
import { KnowledgeItemsToolbar } from "@/pages/dashboard/components/knowledge-items-toolbar";
import { KnowledgeItemEditDialog } from "@/pages/dashboard/components/knowledge-item-edit-dialog";
import type { KnowledgeActionResult, KnowledgeItemsActions } from "@/hooks/useKnowledgeItems";
import type { AgentConfigRecord } from "@/types/repositories";

type Props = {
  items: KnowledgeItem[];
  total: number;
  attentionCount: number;
  agents: AgentConfigRecord[];
  query: string;
  onQueryChange: (query: string) => void;
  needsAttentionOnly: boolean;
  onNeedsAttentionChange: (value: boolean) => void;
  sendableOnly: boolean;
  onSendableOnlyChange: (value: boolean) => void;
  page: number;
  onPageChange: (page: number) => void;
  actions: KnowledgeItemsActions;
  reloadAgents: () => Promise<void>;
  loadItem: (itemId: string) => Promise<KnowledgeItem | null>;
};

/** Drive-style knowledge space: a tile grid of facts and files, no folders, no tags. */
export function KnowledgeItemsView({
  items,
  total,
  attentionCount,
  agents,
  query,
  onQueryChange,
  needsAttentionOnly,
  onNeedsAttentionChange,
  sendableOnly,
  onSendableOnlyChange,
  page,
  onPageChange,
  actions,
  reloadAgents,
  loadItem,
}: Props) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [editItem, setEditItem] = useState<KnowledgeItem | null>(null);

  // Citation chips deep-link here with ?item=<id>; open that item even when the
  // backend did not include it on the current page.
  const itemParam = searchParams.get("item");
  const requestedItemRef = useRef<string | null>(null);
  useEffect(() => {
    if (!itemParam) {
      requestedItemRef.current = null;
      return;
    }
    if (editItem || requestedItemRef.current === itemParam) return;
    requestedItemRef.current = itemParam;
    const local = items.find((item) => item.id === itemParam);
    if (local) {
      setEditItem(local);
      return;
    }
    void loadItem(itemParam).then((found) => {
      if (found) setEditItem(found);
    });
  }, [itemParam, items, editItem, loadItem]);

  function closeEdit() {
    setEditItem(null);
    if (searchParams.get("item")) {
      const params = new URLSearchParams(searchParams);
      params.delete("item");
      setSearchParams(params, { replace: true });
    }
  }

  async function handleSave(
    item: KnowledgeItem,
    name: string,
    body: string,
  ): Promise<KnowledgeActionResult> {
    if (item.type === "fact") return actions.updateFact(item, name, body);
    if (item.type === "template") return actions.updateTemplate(item, name, body);
    if (item.type === "handoff") return actions.updateHandoffTopic(item, name, body);
    return actions.updateFileDescription(item, body);
  }

  async function handleDelete(item: KnowledgeItem): Promise<KnowledgeActionResult> {
    const result =
      item.type === "fact"
        ? await actions.deleteFact(item)
        : item.type === "template"
          ? await actions.deleteTemplate(item)
          : item.type === "handoff"
            ? await actions.deleteHandoffTopic(item)
            : await actions.deleteFile(item);
    // Deleting strips the group from agent attach lists, so refresh usage info too.
    if (result.ok) await reloadAgents();
    return result;
  }

  return (
    <div className="mt-6 flex min-w-0 flex-col gap-4">
      <KnowledgeItemsToolbar
        query={query}
        onQueryChange={onQueryChange}
        needsAttentionOnly={needsAttentionOnly}
        onNeedsAttentionChange={onNeedsAttentionChange}
        sendableOnly={sendableOnly}
        onSendableOnlyChange={onSendableOnlyChange}
        attentionCount={attentionCount}
      />
      {items.length === 0 ? (
        <KnowledgeItemsEmpty needsAttentionOnly={needsAttentionOnly} hasItems={total > 0} />
      ) : (
        <>
          <KnowledgeItemsGrid items={items} onOpen={setEditItem} />
          <TablePagination
            page={page}
            total={total}
            pageSize={KNOWLEDGE_ITEMS_UI_PAGE_SIZE}
            onPage={onPageChange}
          />
        </>
      )}
      <KnowledgeItemEditDialog
        item={editItem}
        agents={agents}
        onClose={closeEdit}
        onSave={handleSave}
        onDelete={handleDelete}
        onReloadAgents={reloadAgents}
      />
    </div>
  );
}
