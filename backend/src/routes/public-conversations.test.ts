import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

const {
  mockVerifyApiKey,
  mockListConversations,
  mockGetConversationWithContact,
  mockListMessagesLatestPage,
} = vi.hoisted(() => ({
  mockVerifyApiKey: vi.fn(),
  mockListConversations: vi.fn(),
  mockGetConversationWithContact: vi.fn(),
  mockListMessagesLatestPage: vi.fn(),
}));

vi.mock("../repositories/api-keys.js", () => ({ verifyApiKey: mockVerifyApiKey }));
vi.mock("../repositories/conversations.js", () => ({
  listConversations: mockListConversations,
  getConversationWithContact: mockGetConversationWithContact,
  listConversationMessagesLatestPage: mockListMessagesLatestPage,
}));

import publicConversationsRoute from "../routes/public-conversations.js";

function createApp() {
  return new Hono().route("/api/public/conversations", publicConversationsRoute);
}

const AUTH = { "x-api-key": "sk_senqo_valid" };

const CONVERSATION_SUMMARY = {
  id: "conv-1",
  title: "Booking",
  status: "open",
  handlingMode: "ai",
  whatsappChatId: null,
  whatsappConnection: null,
  labels: [],
  updated_at: "2026-12-01T00:00:00.000Z",
  contact: null,
  lastMessage: null,
};

const CONVERSATION_HEADER = {
  id: "conv-1",
  title: "Booking",
  status: "open",
  handlingMode: "ai",
  connectionAiEnabled: true,
  canSendManualWhatsapp: true,
  whatsappChatId: null,
  whatsappConnection: null,
  labels: [],
  contact: null,
};

const MESSAGE = {
  id: "msg-1",
  role: "assistant",
  content: "We are open Tuesday to Sunday.",
  created_at: "2026-12-01T00:00:00.000Z",
  metadata: null,
  outgoing_sender_type: "ai_agent",
  whatsapp_sender_chat_id: null,
  whatsapp_sender_name: null,
  media: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  mockVerifyApiKey.mockResolvedValue({
    ok: true,
    workspaceId: "ws-1",
    apiKeyId: "key-1",
    label: "mcp",
    keyPrefix: "sk_senqo_abc",
    expiresAt: null,
  });
  mockListConversations.mockResolvedValue({
    conversations: [CONVERSATION_SUMMARY],
    hasMore: false,
    total: 1,
  });
  mockGetConversationWithContact.mockResolvedValue(CONVERSATION_HEADER);
  mockListMessagesLatestPage.mockResolvedValue({
    messages: [MESSAGE],
    hasMoreOlderMessages: false,
  });
});

describe("GET /api/public/conversations", () => {
  // Search/limit params map to the conversations repository and the list result passes through.
  it("lists conversations with search and paging", async () => {
    const res = await createApp().request(
      "/api/public/conversations?q=booking&limit=10&offset=20",
      { headers: AUTH },
    );
    expect(res.status).toBe(200);
    expect(mockListConversations).toHaveBeenCalledWith("ws-1", {
      searchQuery: "booking",
      limit: 10,
      offset: 20,
    });
    const body = await res.json();
    expect(body).toEqual({
      ok: true,
      conversations: [CONVERSATION_SUMMARY],
      hasMore: false,
      total: 1,
    });
  });

  // Missing API key → 401, since conversation data is private to the workspace.
  it("requires an API key", async () => {
    const res = await createApp().request("/api/public/conversations");
    expect(res.status).toBe(401);
  });
});

describe("GET /api/public/conversations/:id", () => {
  // Existing conversation id → 200 with header plus latest messages and a has-more signal.
  it("returns the conversation and its latest messages", async () => {
    const res = await createApp().request("/api/public/conversations/conv-1?messagesLimit=25", {
      headers: AUTH,
    });
    expect(res.status).toBe(200);
    expect(mockListMessagesLatestPage).toHaveBeenCalledWith("ws-1", "conv-1", 25);
    const body = await res.json();
    expect(body).toEqual({
      ok: true,
      conversation: CONVERSATION_HEADER,
      messages: [MESSAGE],
      hasMoreOlderMessages: false,
    });
  });

  // Unknown conversation id → 404 not_found, so a bad id is distinguishable from an empty thread.
  it("returns 404 for an unknown conversation", async () => {
    mockGetConversationWithContact.mockResolvedValue(null);
    const res = await createApp().request("/api/public/conversations/missing", {
      headers: AUTH,
    });
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body).toEqual({ ok: false, error: "not_found" });
  });
});
