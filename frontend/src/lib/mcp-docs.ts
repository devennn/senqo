export const MCP_TOOLS = [
  {
    name: "whoami",
    area: "Connection",
    description: "Check the connection and which workspace the key belongs to.",
  },
  {
    name: "knowledge_search",
    area: "Knowledge",
    description: "Search facts, reply templates, handoff topics, and files; shows which agents use each item.",
  },
  {
    name: "knowledge_get",
    area: "Knowledge",
    description: "Read one knowledge item and the agents attached to it.",
  },
  {
    name: "knowledge_save",
    area: "Knowledge",
    description: "Create a knowledge item or update an existing one in place.",
  },
  {
    name: "knowledge_delete",
    area: "Knowledge",
    description: "Delete a knowledge item (requires explicit confirmation).",
  },
  {
    name: "agents_list",
    area: "Agents",
    description: "List agents and whether a WhatsApp line is connected.",
  },
  {
    name: "agents_get",
    area: "Agents",
    description: "Get an agent's connections and attached knowledge items.",
  },
  {
    name: "contacts_search",
    area: "Contacts",
    description: "Search contacts / leads by name or phone.",
  },
  {
    name: "contact_get",
    area: "Contacts",
    description: "Get contact details, lead status, and conversations.",
  },
  {
    name: "conversations_list",
    area: "Conversations",
    description: "List or search recent conversations.",
  },
  {
    name: "conversation_get",
    area: "Conversations",
    description: "Read a conversation header and its latest messages.",
  },
  {
    name: "messages_get",
    area: "Conversations",
    description: "Read the latest messages of a conversation.",
  },
] as const;

export const MCP_ENV_VARS = [
  {
    name: "SENQO_BASE_URL",
    required: "Yes",
    description: "URL of your Senqo server.",
  },
  {
    name: "SENQO_API_KEY",
    required: "Yes",
    description: "MCP key from the MCP keys tab.",
  },
  {
    name: "SENQO_DEBUG",
    required: "No",
    description: "Set to 1 to include raw error detail when troubleshooting.",
  },
] as const;

export const MCP_EXAMPLES = [
  {
    prompt:
      "\u201cFind the contact Maria Lopez, read what we told her, and fix the opening-hours info she was given.\u201d",
    flow: "contacts_search → contact_get → conversation_get → knowledge_search → knowledge_save",
  },
  {
    prompt: "\u201cWhat info do we give about restaurant ordering?\u201d",
    flow: "knowledge_search → agents_list / agents_get",
  },
] as const;

export const MCP_TROUBLESHOOTING = [
  {
    problem: "Key rejected or expired",
    fix: "Create a new key on the MCP keys tab and update SENQO_API_KEY.",
  },
  {
    problem: "Host rejected",
    fix: "SENQO_BASE_URL must use the hostname configured in the server's API_URL / FRONTEND_URL.",
  },
  {
    problem: "Server unreachable",
    fix: "Check SENQO_BASE_URL and that Senqo is running from the machine with your AI client.",
  },
  {
    problem: "Not found in this workspace",
    fix: "Each key belongs to one workspace; check the matching MCP server entry.",
  },
] as const;

export type McpClientConfigInput = {
  baseUrl: string;
  apiKey?: string | null;
};

const MCP_CHECKOUT_PLACEHOLDER = "/absolute/path/to/senqo-wa";
const MCP_SERVER_SCRIPT_PLACEHOLDER = `${MCP_CHECKOUT_PLACEHOLDER}/mcp/dist/index.js`;

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, "");
}

function resolveApiKey(apiKey?: string | null): string {
  return apiKey?.trim() || "sk_senqo_YOUR_KEY";
}

/** Copy-ready MCP client config block for Claude Desktop, Cursor, Claude Code, etc. */
export function buildMcpClientConfig(input: McpClientConfigInput): string {
  return JSON.stringify(
    {
      mcpServers: {
        senqo: {
          command: "node",
          args: [MCP_SERVER_SCRIPT_PLACEHOLDER],
          env: {
            SENQO_BASE_URL: normalizeBaseUrl(input.baseUrl),
            SENQO_API_KEY: resolveApiKey(input.apiKey),
          },
        },
      },
    },
    null,
    2,
  );
}

/**
 * Copy-ready prompt for an AI agent. The agent detects its own client (Claude
 * Code, OpenCode, Cursor, Claude Desktop, etc.), builds the MCP server,
 * registers it with that client's native MCP config/CLI, and verifies whoami.
 */
export function buildMcpAgentInstallPrompt(input: McpClientConfigInput): string {
  const baseUrl = normalizeBaseUrl(input.baseUrl);
  const apiKey = resolveApiKey(input.apiKey);
  const hasApiKey = Boolean(input.apiKey?.trim());
  const serverDefinition = JSON.stringify(
    {
      command: "node",
      args: [MCP_SERVER_SCRIPT_PLACEHOLDER],
      env: {
        SENQO_BASE_URL: baseUrl,
        SENQO_API_KEY: apiKey,
      },
    },
    null,
    2,
  );
  const missingKeyNote = hasApiKey
    ? ""
    : "\nNote: the MCP key above is a placeholder. Ask me for the real key from Settings → MCP → MCP keys before writing any configuration.\n";

  return `Install the Senqo MCP server in the AI client you are running in.

Values:
- Senqo server URL: ${baseUrl}
- MCP key: ${apiKey}
- Senqo repository checkout: ${MCP_CHECKOUT_PLACEHOLDER} — if you are already running inside the Senqo repository, use that checkout path instead; otherwise locate the checkout on this machine (the directory containing mcp/package.json) or ask me for its path. Do not use this placeholder literally.
- Requires Node.js 22.12 or newer
${missingKeyNote}
Steps:
1. Confirm the Senqo checkout path and that Node.js 22.12 or newer is available. If Node is installed via a version manager (nvm, fnm, volta, asdf), resolve the absolute \`node\` binary path and use it as the command below.
2. Build the MCP server if needed:
   cd ${MCP_CHECKOUT_PLACEHOLDER}/mcp && npm install && npm run build
3. Detect which AI client or platform you are running in (for example Claude Code, Cursor, OpenCode, Codex, Grok Build, Devin Desktop, or another MCP-capable local client).
4. Add a server named "senqo" using that client's native MCP configuration or CLI (for example \`claude mcp add\`, \`codex mcp add\`, \`opencode mcp add\`, \`grok mcp add\`, or the client's config file). Preserve any existing servers and settings. Use this server definition, replacing the checkout path with the real path and adapting it to the client's schema if needed (for example OpenCode V2 uses \`mcp.servers.senqo\` with \`type: "local"\`, \`command\` as an array, and \`environment\`; Codex and Grok Build use \`[mcp_servers.senqo]\` in config.toml):
${serverDefinition}
   Prefer a user/global or local scope so the API key is not committed to the repository. For GUI clients that may not inherit your shell PATH, use the absolute path to \`node\`.
5. Verify the connection after reloading/reconnecting if needed: confirm the client lists "senqo" as connected and call the \`whoami\` tool. Expected result: the workspace name and key label/prefix.
6. Report the config file or command you changed and how to restart or reload the client.

The Senqo MCP server is a local stdio process and must run on the same machine as your AI client. Web/cloud clients (for example Grok bot on grok.com, claude.ai, ChatGPT web, or Cursor Cloud Agents) cannot install or use a local stdio server: if you are running in one of those, or cannot identify this client or its MCP configuration, or cannot edit config files or run commands from it, do not guess: say so and give me the exact config snippet and manual steps for a local MCP client on my machine instead. Do not print the full API key in your reply.
`;
}
