import { Hono } from "hono";
import { apiHostGuardMiddleware } from "../middleware/api-host-guard.js";
import { apiKeyAuthMiddleware } from "../middleware/api-key-auth.js";
import type { ApiKeyAuthVariables } from "../middleware/api-key-auth.js";
import {
  getConversationWithContact,
  listConversations,
  listConversationMessagesLatestPage,
} from "../repositories/conversations.js";

const app = new Hono<{ Variables: ApiKeyAuthVariables }>();

app.use("*", apiHostGuardMiddleware);
app.use("*", apiKeyAuthMiddleware);

const DEFAULT_CONVERSATIONS_LIMIT = 20;
const DEFAULT_MESSAGES_LIMIT = 50;

app.get("/", async (c) => {
  const workspaceId = c.get("workspaceId");
  const query = (c.req.query("q") ?? c.req.query("search") ?? "").trim().slice(0, 200);
  const limitRaw = Number.parseInt(c.req.query("limit") ?? "", 10);
  const offsetRaw = Number.parseInt(c.req.query("offset") ?? "", 10);
  const result = await listConversations(workspaceId, {
    searchQuery: query.length > 0 ? query : undefined,
    limit: Number.isFinite(limitRaw) ? limitRaw : DEFAULT_CONVERSATIONS_LIMIT,
    offset: Number.isFinite(offsetRaw) ? offsetRaw : 0,
  });
  return c.json({ ok: true, ...result });
});

app.get("/:id", async (c) => {
  const workspaceId = c.get("workspaceId");
  const conversationId = c.req.param("id");
  const limitRaw = Number.parseInt(c.req.query("messagesLimit") ?? "", 10);
  const limit = Number.isFinite(limitRaw) ? limitRaw : DEFAULT_MESSAGES_LIMIT;
  const [conversation, page] = await Promise.all([
    getConversationWithContact(workspaceId, conversationId),
    listConversationMessagesLatestPage(workspaceId, conversationId, limit),
  ]);
  if (!conversation) return c.json({ ok: false, error: "not_found" }, 404);
  return c.json({
    ok: true,
    conversation,
    messages: page.messages,
    hasMoreOlderMessages: page.hasMoreOlderMessages,
  });
});

export default app;
