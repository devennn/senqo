import { Hono } from "hono";
import { apiHostGuardMiddleware } from "../middleware/api-host-guard.js";
import { apiKeyAuthMiddleware } from "../middleware/api-key-auth.js";
import type { ApiKeyAuthVariables } from "../middleware/api-key-auth.js";
import { getWorkspaceRow } from "../repositories/workspaces.js";

const app = new Hono<{ Variables: ApiKeyAuthVariables }>();

app.use("*", apiHostGuardMiddleware);
app.use("*", apiKeyAuthMiddleware);

app.get("/", async (c) => {
  const workspaceId = c.get("workspaceId");
  const workspace = await getWorkspaceRow(workspaceId);
  if (!workspace) {
    return c.json({ ok: false, error: "workspace_not_found" }, 404);
  }
  return c.json({
    ok: true,
    workspace: { id: workspace.id, name: workspace.name },
    key: {
      id: c.get("apiKeyId"),
      label: c.get("apiKeyLabel"),
      prefix: c.get("apiKeyPrefix"),
      expiresAt: c.get("apiKeyExpiresAt"),
    },
  });
});

export default app;
