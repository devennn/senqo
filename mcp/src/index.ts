#!/usr/bin/env node
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { SenqoClient } from "./client.js";
import { loadConfig } from "./config.js";
import { createSenqoServer, SERVER_NAME, SERVER_VERSION } from "./server.js";

async function main(): Promise<void> {
  const config = loadConfig();
  const client = new SenqoClient({ baseUrl: config.baseUrl, apiKey: config.apiKey });
  const server = createSenqoServer(client, { debug: config.debug });
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(
    `[${SERVER_NAME}] MCP server v${SERVER_VERSION} running on stdio (base URL: ${config.baseUrl})`,
  );
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : String(error);
  console.error(`[senqo-mcp] Failed to start: ${message}`);
  process.exit(1);
});
