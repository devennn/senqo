import { Hono } from "hono";
import { z } from "zod";
import { apiHostGuardMiddleware } from "../middleware/api-host-guard.js";
import { apiKeyAuthMiddleware } from "../middleware/api-key-auth.js";
import type { ApiKeyAuthVariables } from "../middleware/api-key-auth.js";
import { parseListPageParams } from "../lib/pagination.js";
import {
  getPublicKnowledgeItem,
  searchWorkspaceKnowledgeItems,
  type KnowledgeItemType,
} from "../repositories/knowledge-items.js";
import {
  addWorkspaceContextEntry,
  createWorkspaceContextGroup,
  deleteWorkspaceContextEntry,
  deleteWorkspaceContextGroup,
  updateWorkspaceContextEntry,
  updateWorkspaceContextGroupName,
} from "../repositories/workspace-context-groups.js";
import {
  addWorkspaceResponseTemplateEntry,
  createWorkspaceResponseTemplateGroup,
  deleteWorkspaceResponseTemplateEntry,
  deleteWorkspaceResponseTemplateGroup,
  updateWorkspaceResponseTemplateEntry,
  updateWorkspaceResponseTemplateGroupName,
} from "../repositories/response-templates.js";
import {
  addWorkspaceHandoffTopicEntry,
  createWorkspaceHandoffTopicGroup,
  deleteWorkspaceHandoffTopicEntry,
  deleteWorkspaceHandoffTopicGroup,
  updateWorkspaceHandoffTopicEntry,
  updateWorkspaceHandoffTopicGroupName,
} from "../repositories/handoff-topic-groups.js";

const app = new Hono<{ Variables: ApiKeyAuthVariables }>();

app.use("*", apiHostGuardMiddleware);
app.use("*", apiKeyAuthMiddleware);

const knowledgeTypeSchema = z.enum(["fact", "template", "handoff", "file"]);
const textKnowledgeTypeSchema = z.enum(["fact", "template", "handoff"]);
type TextKnowledgeType = z.infer<typeof textKnowledgeTypeSchema>;

const createBodySchema = z
  .object({
    type: textKnowledgeTypeSchema,
    title: z.string().trim().min(1),
    body: z.string().trim().min(1),
  })
  .strict();

const updateBodySchema = z
  .object({
    title: z.string().trim().min(1).optional(),
    body: z.string().trim().min(1).optional(),
  })
  .strict()
  .refine((value) => value.title !== undefined || value.body !== undefined, {
    message: "title or body is required",
  });

const DEFAULT_KNOWLEDGE_PAGE_SIZE = 20;
const MAX_GROUP_NAME_LENGTH = 120;

function groupNameForTitle(title: string): string {
  const trimmed = title.trim();
  return (trimmed.length > 0 ? trimmed : "Untitled").slice(0, MAX_GROUP_NAME_LENGTH);
}

type CreateOutcome =
  | { ok: true; id: string }
  | { ok: false; error: string; message?: string };

async function createTextKnowledgeItem(
  workspaceId: string,
  input: { type: TextKnowledgeType; title: string; body: string },
): Promise<CreateOutcome> {
  const groupName = groupNameForTitle(input.title);

  if (input.type === "fact") {
    const group = await createWorkspaceContextGroup(workspaceId, groupName);
    if (!group.ok) return { ok: false, error: "create_failed", message: group.message };
    const entry = await addWorkspaceContextEntry({
      workspaceId,
      groupId: group.id,
      title: input.title,
      bodyText: input.body,
    });
    if (!entry.ok) {
      await deleteWorkspaceContextGroup(workspaceId, group.id);
      return { ok: false, error: "create_failed", message: entry.message };
    }
    return { ok: true, id: entry.entry.id };
  }

  if (input.type === "template") {
    const group = await createWorkspaceResponseTemplateGroup(workspaceId, groupName);
    if (!group.ok) return { ok: false, error: "create_failed", message: group.message };
    const entry = await addWorkspaceResponseTemplateEntry({
      workspaceId,
      groupId: group.id,
      questionText: input.title,
      answerText: input.body,
    });
    if (!entry.ok) {
      await deleteWorkspaceResponseTemplateGroup(workspaceId, group.id);
      return { ok: false, error: "create_failed", message: entry.message };
    }
    return { ok: true, id: entry.entry.id };
  }

  const group = await createWorkspaceHandoffTopicGroup(workspaceId, groupName);
  if (!group.ok) return { ok: false, error: "create_failed", message: group.message };
  const entry = await addWorkspaceHandoffTopicEntry({
    workspaceId,
    groupId: group.id,
    topic: input.title,
    description: input.body,
  });
  if (!entry.ok) {
    await deleteWorkspaceHandoffTopicGroup(workspaceId, group.id);
    return { ok: false, error: "create_failed", message: entry.message };
  }
  return { ok: true, id: entry.entry.id };
}

app.get("/", async (c) => {
  const workspaceId = c.get("workspaceId");
  const typeRaw = c.req.query("type")?.trim() ?? "";
  let itemType: KnowledgeItemType | undefined;
  if (typeRaw.length > 0) {
    const parsed = knowledgeTypeSchema.safeParse(typeRaw);
    if (!parsed.success) return c.json({ ok: false, error: "invalid_payload" }, 400);
    itemType = parsed.data;
  }

  const { page, pageSize } = parseListPageParams(
    c.req.query("page"),
    c.req.query("pageSize"),
    DEFAULT_KNOWLEDGE_PAGE_SIZE,
  );
  const query = (c.req.query("search") ?? c.req.query("q") ?? "").trim().slice(0, 200);
  const result = await searchWorkspaceKnowledgeItems(workspaceId, {
    query,
    itemType,
    page,
    pageSize,
  });
  return c.json({ ok: true, items: result.items, total: result.total, page, pageSize });
});

app.get("/:id", async (c) => {
  const workspaceId = c.get("workspaceId");
  const item = await getPublicKnowledgeItem(workspaceId, c.req.param("id"));
  if (!item) return c.json({ ok: false, error: "not_found" }, 404);
  return c.json({ ok: true, item });
});

app.post("/", async (c) => {
  const workspaceId = c.get("workspaceId");
  const body = await c.req.json().catch(() => null);
  const parsed = createBodySchema.safeParse(body);
  if (!parsed.success) return c.json({ ok: false, error: "invalid_payload" }, 400);

  const created = await createTextKnowledgeItem(workspaceId, parsed.data);
  if (!created.ok) {
    return c.json({ ok: false, error: created.error, message: created.message }, 400);
  }
  const item = await getPublicKnowledgeItem(workspaceId, created.id);
  return c.json({ ok: true, item });
});

app.patch("/:id", async (c) => {
  const workspaceId = c.get("workspaceId");
  const itemId = c.req.param("id");
  const body = await c.req.json().catch(() => null);
  const parsed = updateBodySchema.safeParse(body);
  if (!parsed.success) return c.json({ ok: false, error: "invalid_payload" }, 400);

  const existing = await getPublicKnowledgeItem(workspaceId, itemId);
  if (!existing) return c.json({ ok: false, error: "not_found" }, 404);
  if (existing.type === "file") {
    return c.json({ ok: false, error: "unsupported_type" }, 400);
  }

  const nextTitle = parsed.data.title ?? existing.title;
  const nextBody = parsed.data.body ?? existing.body;
  let outcome: { ok: true } | { ok: false; message: string };

  if (existing.type === "fact") {
    outcome = await updateWorkspaceContextEntry({
      workspaceId,
      groupId: existing.groupId,
      entryId: existing.id,
      title: nextTitle,
      bodyText: nextBody,
    });
  } else if (existing.type === "template") {
    outcome = await updateWorkspaceResponseTemplateEntry({
      workspaceId,
      groupId: existing.groupId,
      entryId: existing.id,
      questionText: nextTitle,
      answerText: nextBody,
    });
  } else {
    outcome = await updateWorkspaceHandoffTopicEntry({
      workspaceId,
      groupId: existing.groupId,
      entryId: existing.id,
      topic: nextTitle,
      description: nextBody,
    });
  }

  if (!outcome.ok) {
    return c.json({ ok: false, error: "update_failed", message: outcome.message }, 400);
  }

  if (existing.singleton && nextTitle !== existing.title) {
    const groupName = groupNameForTitle(nextTitle);
    const renamed =
      existing.type === "fact"
        ? await updateWorkspaceContextGroupName({ workspaceId, groupId: existing.groupId, name: groupName })
        : existing.type === "template"
          ? await updateWorkspaceResponseTemplateGroupName({
              workspaceId,
              groupId: existing.groupId,
              name: groupName,
            })
          : await updateWorkspaceHandoffTopicGroupName({
              workspaceId,
              groupId: existing.groupId,
              name: groupName,
            });
    if (!renamed.ok) {
      return c.json({ ok: false, error: "update_failed", message: renamed.message }, 400);
    }
  }

  const item = await getPublicKnowledgeItem(workspaceId, itemId);
  return c.json({ ok: true, item });
});

app.delete("/:id", async (c) => {
  const workspaceId = c.get("workspaceId");
  const itemId = c.req.param("id");
  const existing = await getPublicKnowledgeItem(workspaceId, itemId);
  if (!existing) return c.json({ ok: false, error: "not_found" }, 404);
  if (existing.type === "file") {
    return c.json({ ok: false, error: "unsupported_type" }, 400);
  }

  // Deleting a singleton group also detaches the item from agents (and frees storage for files).
  let outcome: { ok: true } | { ok: false; message: string };
  if (existing.type === "fact") {
    outcome = existing.singleton
      ? await deleteWorkspaceContextGroup(workspaceId, existing.groupId)
      : await deleteWorkspaceContextEntry({
          workspaceId,
          groupId: existing.groupId,
          entryId: existing.id,
        });
  } else if (existing.type === "template") {
    outcome = existing.singleton
      ? await deleteWorkspaceResponseTemplateGroup(workspaceId, existing.groupId)
      : await deleteWorkspaceResponseTemplateEntry({
          workspaceId,
          groupId: existing.groupId,
          entryId: existing.id,
        });
  } else {
    outcome = existing.singleton
      ? await deleteWorkspaceHandoffTopicGroup(workspaceId, existing.groupId)
      : await deleteWorkspaceHandoffTopicEntry({
          workspaceId,
          groupId: existing.groupId,
          entryId: existing.id,
        });
  }

  if (!outcome.ok) {
    return c.json({ ok: false, error: "delete_failed", message: outcome.message }, 400);
  }
  return c.json({ ok: true });
});

export default app;
