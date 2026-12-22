import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runTool, successResult, type ToolContext } from "./shared.js";

export function registerAgentTools(server: McpServer, ctx: ToolContext): void {
  const { client, debug } = ctx;

  server.registerTool(
    "agents_list",
    {
      title: "List agents",
      description:
        "List agents in the workspace: id, profile name, last update, and whether a WhatsApp line is connected.",
      inputSchema: z.object({}),
    },
    async () =>
      runTool("agents_list", debug, async () => {
        const result = await client.listAgents();
        return successResult({ agents: result.agents });
      }),
  );

  server.registerTool(
    "agents_get",
    {
      title: "Get agent",
      description:
        "Get one agent's connected WhatsApp lines and the individual knowledge items attached to it (facts, reply templates, handoff topics, files). Read-only.",
      inputSchema: z.object({
        id: z.string().min(1).describe("Agent id from agents_list."),
      }),
    },
    async (args) =>
      runTool("agents_get", debug, async () => {
        const result = await client.getAgent(args.id);
        return successResult(result.agent);
      }),
  );
}
