import { describe, it, expect, vi, afterEach } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { SenqoApiError, type SenqoApi } from "./client.js";
import { createSenqoServer } from "./server.js";

function createFakeApi(): SenqoApi {
  return {
    whoami: vi.fn().mockResolvedValue({
      ok: true,
      workspace: { id: "ws-1", name: "Acme" },
      key: { id: "key-1", label: "mcp", prefix: "sk_senqo_abc", expiresAt: null },
    }),
    searchKnowledge: vi.fn().mockResolvedValue({
      ok: true,
      items: [],
      total: 0,
      page: 1,
      pageSize: 20,
    }),
    getKnowledgeItem: vi.fn().mockResolvedValue({ ok: true, item: null }),
    createKnowledgeItem: vi.fn().mockResolvedValue({ ok: true, item: null }),
    updateKnowledgeItem: vi.fn().mockResolvedValue({ ok: true, item: null }),
    deleteKnowledgeItem: vi.fn().mockResolvedValue({ ok: true }),
    listAgents: vi.fn().mockResolvedValue({ ok: true, agents: [] }),
    getAgent: vi.fn().mockResolvedValue({
      ok: true,
      agent: {
        id: "agent-1",
        profileName: "Host",
        updatedAt: "2026-12-01T00:00:00.000Z",
        connections: [],
        knowledge: { facts: [], templates: [], handoffTopics: [], files: [] },
      },
    }),
    searchContacts: vi.fn().mockResolvedValue({
      ok: true,
      contacts: [],
      total: 0,
      page: 1,
      pageSize: 20,
    }),
    getContact: vi.fn().mockResolvedValue({
      ok: true,
      contact: {
        id: "contact-1",
        first_name: "Ada",
        last_name: "Lovelace",
        phone: "+15551234567",
        is_test: false,
        metadata: null,
        created_at: "2026-12-01T00:00:00.000Z",
        has_conversation: true,
        has_task: false,
        lead: null,
        conversations: [],
      },
    }),
    listConversations: vi.fn().mockResolvedValue({
      ok: true,
      conversations: [],
      hasMore: false,
      total: 0,
    }),
    getConversation: vi.fn().mockResolvedValue({
      ok: true,
      conversation: {
        id: "conv-1",
        title: "Booking",
        status: "open",
        handlingMode: "ai",
        whatsappChatId: null,
        whatsappConnection: null,
        labels: [],
        contact: null,
      },
      messages: [],
      hasMoreOlderMessages: false,
    }),
  };
}

const openClients: Client[] = [];

async function connect(api: SenqoApi, debug = false): Promise<Client> {
  const server = createSenqoServer(api, { debug });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test-client", version: "0.0.0" });
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  openClients.push(client);
  return client;
}

async function callTool(
  client: Client,
  name: string,
  args: Record<string, unknown> = {},
): Promise<{ isError: boolean; text: string }> {
  const result = await client.callTool({ name, arguments: args });
  const content = Array.isArray(result.content) ? result.content : [];
  const first = content[0];
  const text = first && first.type === "text" ? first.text : "";
  return { isError: result.isError === true, text };
}

afterEach(async () => {
  while (openClients.length > 0) {
    const client = openClients.pop();
    await client?.close();
  }
  vi.restoreAllMocks();
});

describe("senqo MCP server", () => {
  // All v1 tools are registered with the exact advertised names, so clients discover the complete surface.
  it("exposes the expected tool set", async () => {
    const client = await connect(createFakeApi());
    const { tools } = await client.listTools();
    const names = tools.map((tool) => tool.name).sort();
    expect(names).toEqual(
      [
        "agents_get",
        "agents_list",
        "contact_get",
        "contacts_search",
        "conversation_get",
        "conversations_list",
        "knowledge_delete",
        "knowledge_get",
        "knowledge_save",
        "knowledge_search",
        "messages_get",
        "whoami",
      ].sort(),
    );
  });

  // whoami calls the API and returns workspace plus key metadata as JSON text.
  it("whoami returns workspace and key metadata", async () => {
    const api = createFakeApi();
    const client = await connect(api);
    const result = await callTool(client, "whoami");
    expect(result.isError).toBe(false);
    expect(JSON.parse(result.text)).toEqual({
      workspace: { id: "ws-1", name: "Acme" },
      key: { id: "key-1", label: "mcp", prefix: "sk_senqo_abc", expiresAt: null },
    });
    expect(api.whoami).toHaveBeenCalledTimes(1);
  });

  // knowledge_search forwards filters and returns paginated items.
  it("knowledge_search forwards query and filters", async () => {
    const api = createFakeApi();
    const client = await connect(api);
    const result = await callTool(client, "knowledge_search", { query: "hours", type: "fact" });
    expect(result.isError).toBe(false);
    expect(api.searchKnowledge).toHaveBeenCalledWith(
      expect.objectContaining({ query: "hours", type: "fact" }),
    );
    expect(JSON.parse(result.text)).toEqual({ items: [], total: 0, page: 1, pageSize: 20 });
  });

  // knowledge_get returns the item when found, and an error when the API response carries no item.
  it("knowledge_get returns a not-found error when the item is missing", async () => {
    const api = createFakeApi();
    const client = await connect(api);
    const result = await callTool(client, "knowledge_get", { id: "missing" });
    expect(result.isError).toBe(true);
    expect(result.text).toBe("Knowledge item not found in this workspace.");
  });

  // knowledge_save without id creates a new item using type/title/body.
  it("knowledge_save creates an item when no id is given", async () => {
    const api = createFakeApi();
    const client = await connect(api);
    const result = await callTool(client, "knowledge_save", {
      type: "fact",
      title: "Opening hours",
      body: "Open Tue-Sun",
    });
    expect(result.isError).toBe(false);
    expect(api.createKnowledgeItem).toHaveBeenCalledWith({
      type: "fact",
      title: "Opening hours",
      body: "Open Tue-Sun",
    });
    expect(api.updateKnowledgeItem).not.toHaveBeenCalled();
  });

  // knowledge_save with id updates the existing item in place instead of creating a duplicate.
  it("knowledge_save updates an item when id is given", async () => {
    const api = createFakeApi();
    const client = await connect(api);
    const result = await callTool(client, "knowledge_save", {
      id: "entry-1",
      body: "Corrected fact",
    });
    expect(result.isError).toBe(false);
    expect(api.updateKnowledgeItem).toHaveBeenCalledWith("entry-1", {
      title: undefined,
      body: "Corrected fact",
    });
    expect(api.createKnowledgeItem).not.toHaveBeenCalled();
  });

  // knowledge_save with an id but no title/body returns guidance instead of calling the API.
  it("knowledge_save rejects an update without title or body", async () => {
    const api = createFakeApi();
    const client = await connect(api);
    const result = await callTool(client, "knowledge_save", { id: "entry-1" });
    expect(result.isError).toBe(true);
    expect(result.text).toMatch(/title and\/or body/);
    expect(api.updateKnowledgeItem).not.toHaveBeenCalled();
  });

  // knowledge_save without type/title/body returns guidance instead of calling the API.
  it("knowledge_save rejects an incomplete create", async () => {
    const api = createFakeApi();
    const client = await connect(api);
    const result = await callTool(client, "knowledge_save", { title: "Only a title" });
    expect(result.isError).toBe(true);
    expect(result.text).toMatch(/type, title and body/);
    expect(api.createKnowledgeItem).not.toHaveBeenCalled();
  });

  // knowledge_delete requires explicit confirmation and does not call the API without it.
  it("knowledge_delete refuses without confirm: true", async () => {
    const api = createFakeApi();
    const client = await connect(api);
    const result = await callTool(client, "knowledge_delete", { id: "entry-1" });
    expect(result.isError).toBe(true);
    expect(result.text).toMatch(/Deletion not confirmed/);
    expect(api.deleteKnowledgeItem).not.toHaveBeenCalled();
  });

  // knowledge_delete with confirm: true deletes the item and reports the deleted id.
  it("knowledge_delete deletes with confirm: true", async () => {
    const api = createFakeApi();
    const client = await connect(api);
    const result = await callTool(client, "knowledge_delete", { id: "entry-1", confirm: true });
    expect(result.isError).toBe(false);
    expect(api.deleteKnowledgeItem).toHaveBeenCalledWith("entry-1");
    expect(JSON.parse(result.text)).toEqual({ deleted: true, id: "entry-1" });
  });

  // API auth failures become actionable guidance without leaking raw status details by default.
  it("maps invalid_api_key to setup guidance and hides raw detail unless debug is on", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const api = createFakeApi();
    vi.mocked(api.searchKnowledge).mockRejectedValue(
      new SenqoApiError("invalid_api_key", 401, "invalid_api_key", "HTTP 401 invalid_api_key"),
    );
    const client = await connect(api);
    const result = await callTool(client, "knowledge_search", { query: "hours" });
    expect(result.isError).toBe(true);
    expect(result.text).toMatch(/Authentication failed/);
    expect(result.text).not.toMatch(/HTTP 401/);
  });

  // SENQO_DEBUG=1 appends the raw detail so operators can diagnose a failing connection.
  it("includes raw error detail in debug mode", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const api = createFakeApi();
    vi.mocked(api.listAgents).mockRejectedValue(
      new SenqoApiError("network_error", 0, "Could not reach the Senqo server at http://localhost:3001. Check SENQO_BASE_URL and that the server is running.", "connect ECONNREFUSED"),
    );
    const client = await connect(api, true);
    const result = await callTool(client, "agents_list");
    expect(result.isError).toBe(true);
    expect(result.text).toMatch(/\[connect ECONNREFUSED\]/);
  });

  // agents_get returns the agent detail from the API.
  it("agents_get returns connections and attached knowledge", async () => {
    const api = createFakeApi();
    const client = await connect(api);
    const result = await callTool(client, "agents_get", { id: "agent-1" });
    expect(result.isError).toBe(false);
    expect(JSON.parse(result.text).id).toBe("agent-1");
    expect(api.getAgent).toHaveBeenCalledWith("agent-1");
  });

  // contacts_search forwards the testOnly flag and returns contact rows.
  it("contacts_search forwards search options", async () => {
    const api = createFakeApi();
    const client = await connect(api);
    const result = await callTool(client, "contacts_search", {
      query: "ada",
      page: 1,
      pageSize: 10,
      testOnly: true,
    });
    expect(result.isError).toBe(false);
    expect(api.searchContacts).toHaveBeenCalledWith({
      query: "ada",
      page: 1,
      pageSize: 10,
      testOnly: true,
    });
  });

  // contact_get returns the contact with lead status and conversations.
  it("contact_get returns contact details", async () => {
    const api = createFakeApi();
    const client = await connect(api);
    const result = await callTool(client, "contact_get", { id: "contact-1" });
    expect(result.isError).toBe(false);
    expect(JSON.parse(result.text).id).toBe("contact-1");
  });

  // conversation_get returns the header plus messages with the has-more flag.
  it("conversation_get returns conversation with messages", async () => {
    const api = createFakeApi();
    const client = await connect(api);
    const result = await callTool(client, "conversation_get", { id: "conv-1", messagesLimit: 10 });
    expect(result.isError).toBe(false);
    expect(api.getConversation).toHaveBeenCalledWith("conv-1", 10);
    expect(JSON.parse(result.text)).toMatchObject({
      conversation: { id: "conv-1" },
      messages: [],
      hasMoreOlderMessages: false,
    });
  });

  // messages_get returns only messages for a conversation so callers can focus on the thread content.
  it("messages_get returns messages with the conversation id", async () => {
    const api = createFakeApi();
    const client = await connect(api);
    const result = await callTool(client, "messages_get", { conversationId: "conv-1", limit: 5 });
    expect(result.isError).toBe(false);
    expect(api.getConversation).toHaveBeenCalledWith("conv-1", 5);
    expect(JSON.parse(result.text)).toEqual({
      conversationId: "conv-1",
      messages: [],
      hasMoreOlderMessages: false,
    });
  });

  // conversations_list returns the paginated list with hasMore/total.
  it("conversations_list returns conversations with paging info", async () => {
    const api = createFakeApi();
    const client = await connect(api);
    const result = await callTool(client, "conversations_list", { query: "booking", limit: 5 });
    expect(result.isError).toBe(false);
    expect(api.listConversations).toHaveBeenCalledWith({
      query: "booking",
      limit: 5,
      offset: undefined,
    });
    expect(JSON.parse(result.text)).toEqual({ conversations: [], hasMore: false, total: 0 });
  });
});
