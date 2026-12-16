import { useCallback, useEffect, useMemo, useState } from "react";
import { ApiError, api } from "@/lib/api";
import {
  KNOWLEDGE_ITEMS_UI_PAGE_SIZE,
  mapKnowledgeItemsResponse,
  type KnowledgeItem,
  type KnowledgeItemsResponse,
} from "@/lib/knowledge-items";
import { useWorkspace } from "@/context/workspace";
import type { AgentConfigRecord } from "@/types/repositories";

export type KnowledgeActionResult = { ok: boolean; error?: string };

function actionError(err: unknown): string {
  if (err instanceof ApiError && err.message.trim().length > 0 && err.message !== "Unauthorized") {
    return err.message;
  }
  return "Unexpected error. Please check logs.";
}

const SEARCH_DEBOUNCE_MS = 300;

export type KnowledgeItemsActions = {
  addFact(input: { name: string; body: string }): Promise<KnowledgeActionResult>;
  updateFact(item: KnowledgeItem, name: string, body: string): Promise<KnowledgeActionResult>;
  deleteFact(item: KnowledgeItem): Promise<KnowledgeActionResult>;
  updateFileDescription(item: KnowledgeItem, description: string): Promise<KnowledgeActionResult>;
  deleteFile(item: KnowledgeItem): Promise<KnowledgeActionResult>;
  addTemplate(input: { question: string; answer: string }): Promise<KnowledgeActionResult>;
  updateTemplate(item: KnowledgeItem, question: string, answer: string): Promise<KnowledgeActionResult>;
  deleteTemplate(item: KnowledgeItem): Promise<KnowledgeActionResult>;
  addHandoffTopic(input: { topic: string; description: string }): Promise<KnowledgeActionResult>;
  updateHandoffTopic(item: KnowledgeItem, topic: string, description: string): Promise<KnowledgeActionResult>;
  deleteHandoffTopic(item: KnowledgeItem): Promise<KnowledgeActionResult>;
  createDocGroup(): Promise<{ ok: true; groupId: string } | { ok: false; error: string }>;
  finalizeDocGroup(groupId: string): Promise<void>;
  discardDocGroup(groupId: string): Promise<void>;
};

type UseKnowledgeItemsOptions = {
  query: string;
  needsAttentionOnly: boolean;
  sendableOnly: boolean;
  page: number;
  agents: AgentConfigRecord[];
};

/**
 * Loads one server-filtered, server-paginated page of flattened knowledge items and
 * exposes create/edit/delete actions. Facts are context entries (new ones in singleton
 * groups), files are assets; the underlying group endpoints keep agent attach and
 * citations working.
 */
export function useKnowledgeItems(options: UseKnowledgeItemsOptions): {
  items: KnowledgeItem[];
  total: number;
  attentionTotal: number;
  loading: boolean;
  reload: () => Promise<void>;
  actions: KnowledgeItemsActions;
  loadItem: (itemId: string) => Promise<KnowledgeItem | null>;
} {
  const { query, needsAttentionOnly, sendableOnly, page, agents } = options;
  const { workspaceId } = useWorkspace();
  const [response, setResponse] = useState<KnowledgeItemsResponse>({ items: [], total: 0, attentionTotal: 0 });
  const [loading, setLoading] = useState(true);

  // Search waits for a pause in typing before hitting the backend.
  const [debouncedQuery, setDebouncedQuery] = useState(query);
  useEffect(() => {
    const timerId = window.setTimeout(() => setDebouncedQuery(query), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timerId);
  }, [query]);

  const fetchItems = useCallback(
    async (fetchOptions?: { silent?: boolean }) => {
      if (!workspaceId) return;
      if (!fetchOptions?.silent) setLoading(true);
      try {
        const params = new URLSearchParams();
        if (debouncedQuery.trim() !== "") params.set("q", debouncedQuery.trim());
        if (needsAttentionOnly) params.set("needsAttention", "1");
        if (sendableOnly) params.set("sendable", "1");
        params.set("page", String(page));
        params.set("pageSize", String(KNOWLEDGE_ITEMS_UI_PAGE_SIZE));
        const data = await api.get<KnowledgeItemsResponse>(
          `/api/user/knowledge-items?${params.toString()}`,
          { workspaceId },
        );
        setResponse({
          items: data.items ?? [],
          total: data.total ?? 0,
          attentionTotal: data.attentionTotal ?? 0,
        });
      } catch {
        // Keep the previous page on failure; matching the other dashboard hooks.
      } finally {
        setLoading(false);
      }
    },
    [workspaceId, debouncedQuery, needsAttentionOnly, sendableOnly, page],
  );

  useEffect(() => {
    void fetchItems();
  }, [fetchItems]);

  const reload = useCallback(async () => {
    await fetchItems({ silent: true });
  }, [fetchItems]);

  const items = useMemo(() => mapKnowledgeItemsResponse(response, agents), [response, agents]);

  const loadItem = useCallback(
    async (itemId: string): Promise<KnowledgeItem | null> => {
      try {
        // The single-item endpoint returns raw fact/file records without a
        // discriminator; tag them before mapping so facts never render as files.
        type FactRecord = {
          entryId: string;
          groupId: string;
          groupName: string;
          singleton: boolean;
          groupItemCount: number;
          name: string;
          body: string;
          updatedAt: string;
        };
        type FileRecord = {
          id: string;
          groupId: string;
          kind: "file" | "doc";
          name: string;
          description: string;
          mimeType: string;
          updatedAt: string;
          singleton: boolean;
          groupItemCount: number;
        };
        type TemplateRecord = {
          entryId: string;
          groupId: string;
          groupName: string;
          singleton: boolean;
          groupItemCount: number;
          question: string;
          answer: string;
          updatedAt: string;
        };
        type HandoffRecord = {
          entryId: string;
          groupId: string;
          groupName: string;
          singleton: boolean;
          groupItemCount: number;
          topic: string;
          description: string;
          updatedAt: string;
        };
        const data = await api.get<{
          fact: FactRecord | null;
          file: FileRecord | null;
          template: TemplateRecord | null;
          handoff: HandoffRecord | null;
        }>(`/api/user/knowledge-items/${itemId}`, { workspaceId });
        const recordItems: KnowledgeItemsResponse["items"] = [];
        if (data.fact) recordItems.push({ itemType: "fact", ...data.fact });
        if (data.file) recordItems.push({ itemType: "file", ...data.file });
        if (data.template) recordItems.push({ itemType: "template", ...data.template });
        if (data.handoff) recordItems.push({ itemType: "handoff", ...data.handoff });
        const [item] = mapKnowledgeItemsResponse(
          { items: recordItems, total: recordItems.length, attentionTotal: 0 },
          agents,
        );
        return item ?? null;
      } catch {
        return null;
      }
    },
    [workspaceId, agents],
  );

  const addFact = useCallback(
    async (input: { name: string; body: string }): Promise<KnowledgeActionResult> => {
      try {
        const group = await api.post<{ id: string }>(
          "/api/user/workspace-context-groups",
          { name: input.name },
          { workspaceId },
        );
        await api.post(
          `/api/user/workspace-context-groups/${group.id}/entries`,
          { title: input.name, bodyText: input.body },
          { workspaceId },
        );
        await reload();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: actionError(err) };
      }
    },
    [workspaceId, reload],
  );

  const updateFact = useCallback(
    async (item: KnowledgeItem, name: string, body: string): Promise<KnowledgeActionResult> => {
      try {
        await api.patch(
          `/api/user/workspace-context-groups/${item.groupId}/entries/${item.id}`,
          { title: name, bodyText: body },
          { workspaceId },
        );
        // Rename the singleton container too so citations and attach lists keep the item name.
        if (item.singleton && name !== item.name) {
          await api.patch(
            `/api/user/workspace-context-groups/${item.groupId}`,
            { name },
            { workspaceId },
          );
        }
        await reload();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: actionError(err) };
      }
    },
    [workspaceId, reload],
  );

  const deleteFact = useCallback(
    async (item: KnowledgeItem): Promise<KnowledgeActionResult> => {
      try {
        // Deleting a singleton group also detaches it from agents (backend strips attach lists).
        if (item.singleton) {
          await api.delete(`/api/user/workspace-context-groups/${item.groupId}`, { workspaceId });
        } else {
          await api.delete(
            `/api/user/workspace-context-groups/${item.groupId}/entries/${item.id}`,
            { workspaceId },
          );
        }
        await reload();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: actionError(err) };
      }
    },
    [workspaceId, reload],
  );

  const updateFileDescription = useCallback(
    async (item: KnowledgeItem, description: string): Promise<KnowledgeActionResult> => {
      try {
        await api.patch(
          `/api/user/workspace-asset-groups/${item.groupId}/assets/${item.id}`,
          { description },
          { workspaceId },
        );
        await reload();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: actionError(err) };
      }
    },
    [workspaceId, reload],
  );

  const deleteFile = useCallback(
    async (item: KnowledgeItem): Promise<KnowledgeActionResult> => {
      try {
        // A singleton group delete also releases storage and detaches the file from agents.
        if (item.singleton) {
          await api.delete(`/api/user/workspace-asset-groups/${item.groupId}`, { workspaceId });
        } else {
          await api.delete(
            `/api/user/workspace-asset-groups/${item.groupId}/assets/${item.id}`,
            { workspaceId },
          );
        }
        await reload();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: actionError(err) };
      }
    },
    [workspaceId, reload],
  );

  const addTemplate = useCallback(
    async (input: { question: string; answer: string }): Promise<KnowledgeActionResult> => {
      try {
        const group = await api.post<{ id: string }>(
          "/api/user/response-template-groups",
          { name: input.question },
          { workspaceId },
        );
        await api.post(
          `/api/user/response-template-groups/${group.id}/entries`,
          { questionText: input.question, answerText: input.answer },
          { workspaceId },
        );
        await reload();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: actionError(err) };
      }
    },
    [workspaceId, reload],
  );

  const updateTemplate = useCallback(
    async (item: KnowledgeItem, question: string, answer: string): Promise<KnowledgeActionResult> => {
      try {
        await api.patch(
          `/api/user/response-template-groups/${item.groupId}/entries/${item.id}`,
          { questionText: question, answerText: answer },
          { workspaceId },
        );
        if (item.singleton && question !== item.name) {
          await api.patch(
            `/api/user/response-template-groups/${item.groupId}`,
            { name: question },
            { workspaceId },
          );
        }
        await reload();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: actionError(err) };
      }
    },
    [workspaceId, reload],
  );

  const deleteTemplate = useCallback(
    async (item: KnowledgeItem): Promise<KnowledgeActionResult> => {
      try {
        if (item.singleton) {
          await api.delete(`/api/user/response-template-groups/${item.groupId}`, { workspaceId });
        } else {
          await api.delete(
            `/api/user/response-template-groups/${item.groupId}/entries/${item.id}`,
            { workspaceId },
          );
        }
        await reload();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: actionError(err) };
      }
    },
    [workspaceId, reload],
  );

  const addHandoffTopic = useCallback(
    async (input: { topic: string; description: string }): Promise<KnowledgeActionResult> => {
      try {
        const group = await api.post<{ id: string }>(
          "/api/user/handoff-topic-groups",
          { name: input.topic },
          { workspaceId },
        );
        await api.post(
          `/api/user/handoff-topic-groups/${group.id}/entries`,
          { title: input.topic, description: input.description },
          { workspaceId },
        );
        await reload();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: actionError(err) };
      }
    },
    [workspaceId, reload],
  );

  const updateHandoffTopic = useCallback(
    async (item: KnowledgeItem, topic: string, description: string): Promise<KnowledgeActionResult> => {
      try {
        await api.patch(
          `/api/user/handoff-topic-groups/${item.groupId}/entries/${item.id}`,
          { title: topic, description },
          { workspaceId },
        );
        if (item.singleton && topic !== item.name) {
          await api.patch(
            `/api/user/handoff-topic-groups/${item.groupId}`,
            { name: topic },
            { workspaceId },
          );
        }
        await reload();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: actionError(err) };
      }
    },
    [workspaceId, reload],
  );

  const deleteHandoffTopic = useCallback(
    async (item: KnowledgeItem): Promise<KnowledgeActionResult> => {
      try {
        if (item.singleton) {
          await api.delete(`/api/user/handoff-topic-groups/${item.groupId}`, { workspaceId });
        } else {
          await api.delete(
            `/api/user/handoff-topic-groups/${item.groupId}/entries/${item.id}`,
            { workspaceId },
          );
        }
        await reload();
        return { ok: true };
      } catch (err) {
        return { ok: false, error: actionError(err) };
      }
    },
    [workspaceId, reload],
  );

  const createDocGroup = useCallback(async (): Promise<{
    ok: true;
    groupId: string;
  } | { ok: false; error: string }> => {
    try {
      const group = await api.post<{ id: string }>(
        "/api/user/workspace-asset-groups",
        { name: "Untitled doc" },
        { workspaceId },
      );
      return { ok: true, groupId: group.id };
    } catch (err) {
      return { ok: false, error: actionError(err) };
    }
  }, [workspaceId]);

  // After the add dialog saved, name the singleton group after the file so agent
  // attach lists and citations show the real item name. Best effort.
  const finalizeDocGroup = useCallback(
    async (groupId: string): Promise<void> => {
      try {
        const detail = await api.get<{ group: { assets: { file_name: string }[] } }>(
          `/api/user/workspace-asset-groups/${groupId}`,
          { workspaceId },
        );
        const fileName = detail.group.assets[0]?.file_name?.trim();
        if (fileName) {
          await api.patch(
            `/api/user/workspace-asset-groups/${groupId}`,
            { name: fileName.slice(0, 120) },
            { workspaceId },
          );
        }
      } catch {
        // Renaming the container is cosmetic; ignore failures.
      }
    },
    [workspaceId],
  );

  const discardDocGroup = useCallback(
    async (groupId: string): Promise<void> => {
      try {
        await api.delete(`/api/user/workspace-asset-groups/${groupId}`, { workspaceId });
      } catch {
        // Best-effort cleanup of an empty container; ignore failures.
      }
    },
    [workspaceId],
  );

  const actions: KnowledgeItemsActions = {
    addFact,
    updateFact,
    deleteFact,
    updateFileDescription,
    deleteFile,
    addTemplate,
    updateTemplate,
    deleteTemplate,
    addHandoffTopic,
    updateHandoffTopic,
    deleteHandoffTopic,
    createDocGroup,
    finalizeDocGroup,
    discardDocGroup,
  };

  return { items, total: response.total, attentionTotal: response.attentionTotal, loading, reload, actions, loadItem };
}

/**
 * Loads every fact and file item (paged fetch loop) for UI surfaces that need the
 * full library at once — e.g. agent profile attach lists. Facts and files are
 * pre-split for convenience.
 */
export function useAllKnowledgeItems(agents: AgentConfigRecord[]): {
  facts: KnowledgeItem[];
  files: KnowledgeItem[];
  templates: KnowledgeItem[];
  handoffTopics: KnowledgeItem[];
  loading: boolean;
} {
  const { workspaceId } = useWorkspace();
  const [items, setItems] = useState<KnowledgeItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function run(): Promise<void> {
      if (!workspaceId) {
        setLoading(false);
        return;
      }
      setLoading(true);
      const records: KnowledgeItemsResponse["items"] = [];
      try {
        for (let page = 1; page <= 25; page += 1) {
          const params = new URLSearchParams({ page: String(page), pageSize: "100" });
          const data = await api.get<KnowledgeItemsResponse>(
            `/api/user/knowledge-items?${params.toString()}`,
            { workspaceId },
          );
          const rows = data.items ?? [];
          records.push(...rows);
          const total = data.total ?? 0;
          if (rows.length === 0 || page * 100 >= total) break;
        }
      } catch {
        // Keep whatever loaded; the attach lists degrade to empty rather than failing.
      }
      if (cancelled) return;
      setItems(mapKnowledgeItemsResponse({ items: records, total: records.length, attentionTotal: 0 }, agents));
      setLoading(false);
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [workspaceId, agents]);

  const facts = useMemo(() => items.filter((item) => item.type === "fact"), [items]);
  const files = useMemo(() => items.filter((item) => item.type !== "fact"), [items]);
  const templates = useMemo(() => items.filter((item) => item.type === "template"), [items]);
  const handoffTopics = useMemo(() => items.filter((item) => item.type === "handoff"), [items]);
  return { facts, files, templates, handoffTopics, loading };
}
