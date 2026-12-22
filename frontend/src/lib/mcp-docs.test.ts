import { describe, it, expect } from "vitest";
import { buildMcpClientConfig, MCP_ENV_VARS, MCP_TOOLS } from "./mcp-docs.js";

describe("buildMcpClientConfig", () => {
  // Without a key the snippet carries the placeholder key and base URL, so users can copy it and fill in their own key.
  it("uses a placeholder key when no API key is provided", () => {
    const config = JSON.parse(
      buildMcpClientConfig({ baseUrl: "https://wa.acme.com/", apiKey: null }),
    );
    expect(config.mcpServers.senqo.command).toBe("node");
    expect(config.mcpServers.senqo.args[0]).toMatch(/mcp\/dist\/index\.js$/);
    expect(config.mcpServers.senqo.env).toEqual({
      SENQO_BASE_URL: "https://wa.acme.com",
      SENQO_API_KEY: "sk_senqo_YOUR_KEY",
    });
  });

  // A newly created key is embedded in the snippet (trimmed) and trailing slashes are stripped from the base URL.
  it("embeds the provided API key and normalizes the base URL", () => {
    const config = JSON.parse(
      buildMcpClientConfig({ baseUrl: "http://localhost:3001///", apiKey: " sk_senqo_abc " }),
    );
    expect(config.mcpServers.senqo.env).toEqual({
      SENQO_BASE_URL: "http://localhost:3001",
      SENQO_API_KEY: "sk_senqo_abc",
    });
  });
});

describe("MCP docs data", () => {
  // The in-app tool table must list all 12 MCP tools with a description, keeping the web docs aligned with the server.
  it("lists all MCP tools with descriptions", () => {
    expect(MCP_TOOLS.map((tool) => tool.name)).toEqual([
      "whoami",
      "knowledge_search",
      "knowledge_get",
      "knowledge_save",
      "knowledge_delete",
      "agents_list",
      "agents_get",
      "contacts_search",
      "contact_get",
      "conversations_list",
      "conversation_get",
      "messages_get",
    ]);
    for (const tool of MCP_TOOLS) {
      expect(tool.description.length).toBeGreaterThan(0);
    }
  });

  // Env var docs mark base URL and API key as required and the debug flag as optional.
  it("documents required and optional environment variables", () => {
    expect(MCP_ENV_VARS.map((row) => [row.name, row.required])).toEqual([
      ["SENQO_BASE_URL", "Yes"],
      ["SENQO_API_KEY", "Yes"],
      ["SENQO_DEBUG", "No"],
    ]);
  });
});
