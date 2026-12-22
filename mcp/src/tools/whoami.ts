import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runTool, successResult, type ToolContext } from "./shared.js";

export function registerWhoamiTool(server: McpServer, ctx: ToolContext): void {
  server.registerTool(
    "whoami",
    {
      title: "Who am I",
      description:
        "Check the Senqo connection. Returns the workspace this API key belongs to plus the key label, prefix, and expiry.",
      inputSchema: z.object({}),
    },
    async () =>
      runTool("whoami", ctx.debug, async () => {
        const result = await ctx.client.whoami();
        return successResult({ workspace: result.workspace, key: result.key });
      }),
  );
}
