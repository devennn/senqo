import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { SenqoApi } from "./client.js";
import { registerKnowledgeTools } from "./tools/knowledge.js";
import { registerAgentTools } from "./tools/agents.js";
import { registerContactTools } from "./tools/contacts.js";
import { registerConversationTools } from "./tools/conversations.js";
import { registerWhoamiTool } from "./tools/whoami.js";

export const SERVER_NAME = "senqo";
export const SERVER_VERSION = "0.1.0";

export function createSenqoServer(
  client: SenqoApi,
  options: { debug?: boolean } = {},
): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });
  const ctx = { client, debug: options.debug ?? false };
  registerWhoamiTool(server, ctx);
  registerKnowledgeTools(server, ctx);
  registerAgentTools(server, ctx);
  registerContactTools(server, ctx);
  registerConversationTools(server, ctx);
  return server;
}
