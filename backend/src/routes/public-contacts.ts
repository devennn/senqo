import { Hono } from "hono";
import { apiHostGuardMiddleware } from "../middleware/api-host-guard.js";
import { apiKeyAuthMiddleware } from "../middleware/api-key-auth.js";
import type { ApiKeyAuthVariables } from "../middleware/api-key-auth.js";
import { parseListPageParams } from "../lib/pagination.js";
import {
  getContactDetailForWorkspace,
  listContactsPage,
} from "../repositories/contacts.js";

const app = new Hono<{ Variables: ApiKeyAuthVariables }>();

app.use("*", apiHostGuardMiddleware);
app.use("*", apiKeyAuthMiddleware);

const DEFAULT_CONTACTS_PAGE_SIZE = 20;

app.get("/", async (c) => {
  const workspaceId = c.get("workspaceId");
  const { page, pageSize } = parseListPageParams(
    c.req.query("page"),
    c.req.query("pageSize"),
    DEFAULT_CONTACTS_PAGE_SIZE,
  );
  const search = (c.req.query("search") ?? c.req.query("q") ?? "").trim().slice(0, 200);
  const testOnlyRaw = (c.req.query("testOnly") ?? "").trim().toLowerCase();
  const result = await listContactsPage(workspaceId, {
    page,
    pageSize,
    search,
    hasMetadataOnly: false,
    testOnly: testOnlyRaw === "1" || testOnlyRaw === "true" || testOnlyRaw === "on",
  });
  return c.json({
    ok: true,
    contacts: result.items,
    total: result.total,
    page: result.page,
    pageSize: result.pageSize,
  });
});

app.get("/:id", async (c) => {
  const workspaceId = c.get("workspaceId");
  const contact = await getContactDetailForWorkspace(workspaceId, c.req.param("id"));
  if (!contact) return c.json({ ok: false, error: "not_found" }, 404);
  return c.json({ ok: true, contact });
});

export default app;
