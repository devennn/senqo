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

/** Copy-ready MCP client config block for Claude Desktop, Cursor, Claude Code, etc. */
export function buildMcpClientConfig(input: McpClientConfigInput): string {
  const apiKey = input.apiKey?.trim() || "sk_senqo_YOUR_KEY";
  return JSON.stringify(
    {
      mcpServers: {
        senqo: {
          command: "node",
          args: ["/absolute/path/to/senqo-wa/mcp/dist/index.js"],
          env: {
            SENQO_BASE_URL: input.baseUrl.replace(/\/+$/, ""),
            SENQO_API_KEY: apiKey,
          },
        },
      },
    },
    null,
    2,
  );
}
