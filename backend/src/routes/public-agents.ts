import { Hono } from "hono";
import { apiHostGuardMiddleware } from "../middleware/api-host-guard.js";
import { apiKeyAuthMiddleware } from "../middleware/api-key-auth.js";
import type { ApiKeyAuthVariables } from "../middleware/api-key-auth.js";
import { getAgentConfigById, listAgentConfigs } from "../repositories/agent.js";
import { listAttachedKnowledgeForAgent } from "../repositories/knowledge-items.js";
import { listConnections } from "../repositories/whatsapp.js";

const app = new Hono<{ Variables: ApiKeyAuthVariables }>();

app.use("*", apiHostGuardMiddleware);
app.use("*", apiKeyAuthMiddleware);

app.get("/", async (c) => {
  const workspaceId = c.get("workspaceId");
  const [agents, connections] = await Promise.all([
    listAgentConfigs(workspaceId),
    listConnections(workspaceId),
  ]);
  const agentIdsWithConnection = new Set(
    connections.map((connection) => connection.agent_config_id).filter(Boolean),
  );
  return c.json({
    ok: true,
    agents: agents.map((agent) => ({
      id: agent.id,
      profileName: agent.profile_name,
      updatedAt: agent.updated_at,
      hasConnection: agentIdsWithConnection.has(agent.id),
    })),
  });
});

app.get("/:id", async (c) => {
  const workspaceId = c.get("workspaceId");
  const agent = await getAgentConfigById(workspaceId, c.req.param("id"));
  if (!agent) return c.json({ ok: false, error: "not_found" }, 404);

  const [connections, knowledge] = await Promise.all([
    listConnections(workspaceId),
    listAttachedKnowledgeForAgent(workspaceId, agent),
  ]);
  return c.json({
    ok: true,
    agent: {
      id: agent.id,
      profileName: agent.profile_name,
      updatedAt: agent.updated_at,
      connections: connections
        .filter((connection) => connection.agent_config_id === agent.id)
        .map((connection) => ({
          id: connection.id,
          displayName: connection.display_name,
          phoneNumber: connection.phone_number,
          mode: connection.mode,
          status: connection.status,
        })),
      knowledge,
    },
  });
});

export default app;
