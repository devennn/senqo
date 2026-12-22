import { describe, it, expect } from "vitest";
import {
  buildMcpAgentInstallPrompt,
  buildMcpClientConfig,
  MCP_ENV_VARS,
  MCP_TOOLS,
} from "./mcp-docs.js";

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

describe("buildMcpAgentInstallPrompt", () => {
  // A provided key and base URL are embedded (trimmed and normalized) so the pasted instructions are ready to use without edits.
  it("embeds the server URL and API key in the agent instructions", () => {
    const prompt = buildMcpAgentInstallPrompt({
      baseUrl: "https://wa.acme.com///",
      apiKey: " sk_senqo_abc ",
    });
    expect(prompt).toContain("- Senqo server URL: https://wa.acme.com");
    expect(prompt).toContain("- MCP key: sk_senqo_abc");
    expect(prompt).toContain('"SENQO_BASE_URL": "https://wa.acme.com"');
    expect(prompt).toContain('"SENQO_API_KEY": "sk_senqo_abc"');
    expect(prompt).not.toContain("sk_senqo_YOUR_KEY");
  });

  // Without a key the prompt uses a placeholder and tells the agent to ask the user for the real key before writing config.
  it("uses a placeholder key and asks for the real key when none is provided", () => {
    const prompt = buildMcpAgentInstallPrompt({ baseUrl: "https://wa.acme.com", apiKey: null });
    expect(prompt).toContain("- MCP key: sk_senqo_YOUR_KEY");
    expect(prompt).toContain(
      "Ask me for the real key from Settings → MCP → MCP keys before writing any configuration.",
    );
  });

  // The prompt instructs the agent to resolve the checkout path and Node binary, build the server, detect its own client, verify via whoami, and fall back to manual steps when unsure or in a web/cloud client.
  it("covers checkout resolution, build, client detection, verification, and fallback for local MCP clients", () => {
    const prompt = buildMcpAgentInstallPrompt({ baseUrl: "https://wa.acme.com", apiKey: "sk_senqo_abc" });
    expect(prompt).toContain("Do not use this placeholder literally.");
    expect(prompt).toContain("resolve the absolute `node` binary path");
    expect(prompt).toContain("npm install && npm run build");
    for (const client of ["Claude Code", "Cursor", "OpenCode", "Codex", "Grok Build", "Devin Desktop"]) {
      expect(prompt).toContain(client);
    }
    expect(prompt).toContain("call the `whoami` tool");
    expect(prompt).toContain("Web/cloud clients");
    expect(prompt).toContain(
      "cannot identify this client or its MCP configuration, or cannot edit config files or run commands from it, do not guess",
    );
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
