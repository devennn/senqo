import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

const { mockVerifyApiKey, mockListContactsPage, mockGetContactDetail } = vi.hoisted(() => ({
  mockVerifyApiKey: vi.fn(),
  mockListContactsPage: vi.fn(),
  mockGetContactDetail: vi.fn(),
}));

vi.mock("../repositories/api-keys.js", () => ({ verifyApiKey: mockVerifyApiKey }));
vi.mock("../repositories/contacts.js", () => ({
  listContactsPage: mockListContactsPage,
  getContactDetailForWorkspace: mockGetContactDetail,
}));

import publicContactsRoute from "../routes/public-contacts.js";

function createApp() {
  return new Hono().route("/api/public/contacts", publicContactsRoute);
}

const AUTH = { "x-api-key": "sk_senqo_valid" };

const CONTACT_ROW = {
  id: "contact-1",
  first_name: "Ada",
  last_name: "Lovelace",
  phone: "+15551234567",
  is_test: false,
  metadata: { note: "VIP" },
  created_at: "2026-12-01T00:00:00.000Z",
  has_conversation: true,
  has_task: false,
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
  mockListContactsPage.mockResolvedValue({
    items: [CONTACT_ROW],
    total: 1,
    page: 2,
    pageSize: 5,
  });
  mockGetContactDetail.mockResolvedValue({
    ...CONTACT_ROW,
    lead: null,
    conversations: [],
  });
});

describe("GET /api/public/contacts", () => {
  // Search/paging params map to the contacts repository and the paginated result passes through.
  it("searches contacts with pagination", async () => {
    const res = await createApp().request(
      "/api/public/contacts?search=ada&page=2&pageSize=5&testOnly=1",
      { headers: AUTH },
    );
    expect(res.status).toBe(200);
    expect(mockListContactsPage).toHaveBeenCalledWith("ws-1", {
      page: 2,
      pageSize: 5,
      search: "ada",
      hasMetadataOnly: false,
      testOnly: true,
    });
    const body = await res.json();
    expect(body).toEqual({
      ok: true,
      contacts: [CONTACT_ROW],
      total: 1,
      page: 2,
      pageSize: 5,
    });
  });

  // The `q` alias works for MCP callers that pass q instead of search.
  it("accepts q as a search alias", async () => {
    await createApp().request("/api/public/contacts?q=lovelace", { headers: AUTH });
    expect(mockListContactsPage).toHaveBeenCalledWith(
      "ws-1",
      expect.objectContaining({ search: "lovelace" }),
    );
  });

  // Page size over the shared cap is clamped to 50, preventing unbounded contact dumps.
  it("clamps oversized pageSize to the shared maximum", async () => {
    await createApp().request("/api/public/contacts?pageSize=500", { headers: AUTH });
    expect(mockListContactsPage).toHaveBeenCalledWith(
      "ws-1",
      expect.objectContaining({ pageSize: 50 }),
    );
  });

  // Missing API key → 401, since contact data must stay workspace-scoped.
  it("requires an API key", async () => {
    const res = await createApp().request("/api/public/contacts");
    expect(res.status).toBe(401);
  });
});

describe("GET /api/public/contacts/:id", () => {
  // Existing contact id → 200 with contact fields, lead row, and conversation list.
  it("returns contact details with conversations", async () => {
    const res = await createApp().request("/api/public/contacts/contact-1", { headers: AUTH });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.contact.id).toBe("contact-1");
    expect(body.contact.conversations).toEqual([]);
  });

  // Unknown contact id → 404 not_found so MCP callers know the contact does not exist in this workspace.
  it("returns 404 for an unknown contact", async () => {
    mockGetContactDetail.mockResolvedValue(null);
    const res = await createApp().request("/api/public/contacts/missing", { headers: AUTH });
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body).toEqual({ ok: false, error: "not_found" });
  });
});
