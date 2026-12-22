import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

const {
  mockVerifyApiKey,
  mockSearch,
  mockGetPublicItem,
  mockCreateContextGroup,
  mockAddContextEntry,
  mockUpdateContextEntry,
  mockDeleteContextEntry,
  mockDeleteContextGroup,
  mockUpdateContextGroupName,
  mockCreateTemplateGroup,
  mockAddTemplateEntry,
  mockUpdateTemplateEntry,
  mockDeleteTemplateEntry,
  mockDeleteTemplateGroup,
  mockUpdateTemplateGroupName,
  mockCreateHandoffGroup,
  mockAddHandoffEntry,
  mockUpdateHandoffEntry,
  mockDeleteHandoffEntry,
  mockDeleteHandoffGroup,
  mockUpdateHandoffGroupName,
} = vi.hoisted(() => ({
  mockVerifyApiKey: vi.fn(),
  mockSearch: vi.fn(),
  mockGetPublicItem: vi.fn(),
  mockCreateContextGroup: vi.fn(),
  mockAddContextEntry: vi.fn(),
  mockUpdateContextEntry: vi.fn(),
  mockDeleteContextEntry: vi.fn(),
  mockDeleteContextGroup: vi.fn(),
  mockUpdateContextGroupName: vi.fn(),
  mockCreateTemplateGroup: vi.fn(),
  mockAddTemplateEntry: vi.fn(),
  mockUpdateTemplateEntry: vi.fn(),
  mockDeleteTemplateEntry: vi.fn(),
  mockDeleteTemplateGroup: vi.fn(),
  mockUpdateTemplateGroupName: vi.fn(),
  mockCreateHandoffGroup: vi.fn(),
  mockAddHandoffEntry: vi.fn(),
  mockUpdateHandoffEntry: vi.fn(),
  mockDeleteHandoffEntry: vi.fn(),
  mockDeleteHandoffGroup: vi.fn(),
  mockUpdateHandoffGroupName: vi.fn(),
}));

vi.mock("../repositories/api-keys.js", () => ({ verifyApiKey: mockVerifyApiKey }));
vi.mock("../repositories/knowledge-items.js", () => ({
  searchWorkspaceKnowledgeItems: mockSearch,
  getPublicKnowledgeItem: mockGetPublicItem,
}));
vi.mock("../repositories/workspace-context-groups.js", () => ({
  createWorkspaceContextGroup: mockCreateContextGroup,
  addWorkspaceContextEntry: mockAddContextEntry,
  updateWorkspaceContextEntry: mockUpdateContextEntry,
  deleteWorkspaceContextEntry: mockDeleteContextEntry,
  deleteWorkspaceContextGroup: mockDeleteContextGroup,
  updateWorkspaceContextGroupName: mockUpdateContextGroupName,
}));
vi.mock("../repositories/response-templates.js", () => ({
  createWorkspaceResponseTemplateGroup: mockCreateTemplateGroup,
  addWorkspaceResponseTemplateEntry: mockAddTemplateEntry,
  updateWorkspaceResponseTemplateEntry: mockUpdateTemplateEntry,
  deleteWorkspaceResponseTemplateEntry: mockDeleteTemplateEntry,
  deleteWorkspaceResponseTemplateGroup: mockDeleteTemplateGroup,
  updateWorkspaceResponseTemplateGroupName: mockUpdateTemplateGroupName,
}));
vi.mock("../repositories/handoff-topic-groups.js", () => ({
  createWorkspaceHandoffTopicGroup: mockCreateHandoffGroup,
  addWorkspaceHandoffTopicEntry: mockAddHandoffEntry,
  updateWorkspaceHandoffTopicEntry: mockUpdateHandoffEntry,
  deleteWorkspaceHandoffTopicEntry: mockDeleteHandoffEntry,
  deleteWorkspaceHandoffTopicGroup: mockDeleteHandoffGroup,
  updateWorkspaceHandoffTopicGroupName: mockUpdateHandoffGroupName,
}));

import publicKnowledgeRoute from "../routes/public-knowledge.js";

function createApp() {
  return new Hono().route("/api/public/knowledge", publicKnowledgeRoute);
}

const AUTH = { "x-api-key": "sk_senqo_valid" };

const FACT_ITEM = {
  id: "entry-1",
  type: "fact" as const,
  title: "Opening hours",
  body: "Open Tue-Sun 5pm-10pm",
  groupId: "group-1",
  groupName: "Opening hours",
  singleton: true,
  updatedAt: "2026-12-01T00:00:00.000Z",
  needsAttention: false,
  attachedAgents: [{ id: "agent-1", profileName: "Host" }],
};

const FILE_ITEM = {
  ...FACT_ITEM,
  id: "asset-1",
  type: "file" as const,
  title: "Menu.pdf",
  file: { kind: "file" as const, mimeType: "application/pdf" },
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
  mockSearch.mockResolvedValue({ items: [FACT_ITEM], total: 1 });
  mockGetPublicItem.mockResolvedValue(FACT_ITEM);
  mockCreateContextGroup.mockResolvedValue({ ok: true, id: "group-new" });
  mockAddContextEntry.mockResolvedValue({
    ok: true,
    entry: { id: "entry-1", sort_order: 0, title: "Opening hours", body_text: "Open Tue-Sun" },
  });
});

describe("GET /api/public/knowledge", () => {
  // Search query params map to repository options and the paginated items pass through with totals.
  it("returns search results with pagination metadata", async () => {
    const res = await createApp().request(
      "/api/public/knowledge?search=hours&type=fact&page=2&pageSize=5",
      { headers: AUTH },
    );
    expect(res.status).toBe(200);
    expect(mockSearch).toHaveBeenCalledWith("ws-1", {
      query: "hours",
      itemType: "fact",
      page: 2,
      pageSize: 5,
    });
    const body = await res.json();
    expect(body).toEqual({ ok: true, items: [FACT_ITEM], total: 1, page: 2, pageSize: 5 });
  });

  // Unknown `type` filter → 400 invalid_payload instead of silently returning unfiltered items.
  it("rejects an unknown item type filter", async () => {
    const res = await createApp().request("/api/public/knowledge?type=bogus", { headers: AUTH });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body).toEqual({ ok: false, error: "invalid_payload" });
    expect(mockSearch).not.toHaveBeenCalled();
  });

  // Missing API key → 401 so knowledge search cannot be used without a workspace key.
  it("requires an API key", async () => {
    const res = await createApp().request("/api/public/knowledge");
    expect(res.status).toBe(401);
  });
});

describe("GET /api/public/knowledge/:id", () => {
  // Existing item id → 200 with the normalized item including attached agents.
  it("returns a single knowledge item", async () => {
    const res = await createApp().request("/api/public/knowledge/entry-1", { headers: AUTH });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ ok: true, item: FACT_ITEM });
  });

  // Unknown item id → 404 not_found so MCP callers get a clear miss instead of an empty object.
  it("returns 404 for an unknown item id", async () => {
    mockGetPublicItem.mockResolvedValue(null);
    const res = await createApp().request("/api/public/knowledge/missing", { headers: AUTH });
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body).toEqual({ ok: false, error: "not_found" });
  });
});

describe("POST /api/public/knowledge", () => {
  // Creating a fact creates a singleton group named after the title, adds the entry and returns the item.
  it("creates a fact item in a new singleton group", async () => {
    const res = await createApp().request("/api/public/knowledge", {
      method: "POST",
      headers: { ...AUTH, "content-type": "application/json" },
      body: JSON.stringify({ type: "fact", title: "Opening hours", body: "Open Tue-Sun" }),
    });
    expect(res.status).toBe(200);
    expect(mockCreateContextGroup).toHaveBeenCalledWith("ws-1", "Opening hours");
    expect(mockAddContextEntry).toHaveBeenCalledWith({
      workspaceId: "ws-1",
      groupId: "group-new",
      title: "Opening hours",
      bodyText: "Open Tue-Sun",
    });
    const body = await res.json();
    expect(body).toEqual({ ok: true, item: FACT_ITEM });
  });

  // Creating a response template uses the template repositories with question/answer mapping.
  it("creates a response template item", async () => {
    mockCreateTemplateGroup.mockResolvedValue({ ok: true, id: "tpl-group" });
    mockAddTemplateEntry.mockResolvedValue({
      ok: true,
      entry: { id: "entry-1", sort_order: 0, question_text: "Q", answer_text: "A" },
    });
    const res = await createApp().request("/api/public/knowledge", {
      method: "POST",
      headers: { ...AUTH, "content-type": "application/json" },
      body: JSON.stringify({ type: "template", title: "Do you deliver?", body: "Yes" }),
    });
    expect(res.status).toBe(200);
    expect(mockCreateTemplateGroup).toHaveBeenCalledWith("ws-1", "Do you deliver?");
    expect(mockAddTemplateEntry).toHaveBeenCalledWith({
      workspaceId: "ws-1",
      groupId: "tpl-group",
      questionText: "Do you deliver?",
      answerText: "Yes",
    });
  });

  // Creating a handoff topic uses the handoff repositories with topic/description mapping.
  it("creates a handoff topic item", async () => {
    mockCreateHandoffGroup.mockResolvedValue({ ok: true, id: "handoff-group" });
    mockAddHandoffEntry.mockResolvedValue({
      ok: true,
      entry: { id: "entry-1", sort_order: 0, topic: "Refund", description: "Escalate" },
    });
    const res = await createApp().request("/api/public/knowledge", {
      method: "POST",
      headers: { ...AUTH, "content-type": "application/json" },
      body: JSON.stringify({ type: "handoff", title: "Refund", body: "Escalate" }),
    });
    expect(res.status).toBe(200);
    expect(mockAddHandoffEntry).toHaveBeenCalledWith({
      workspaceId: "ws-1",
      groupId: "handoff-group",
      topic: "Refund",
      description: "Escalate",
    });
  });

  // File type cannot be created through this endpoint → 400 invalid_payload (file upload is out of scope).
  it("rejects file item creation", async () => {
    const res = await createApp().request("/api/public/knowledge", {
      method: "POST",
      headers: { ...AUTH, "content-type": "application/json" },
      body: JSON.stringify({ type: "file", title: "Menu", body: "pdf" }),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body).toEqual({ ok: false, error: "invalid_payload" });
  });

  // Entry insert failure after group creation → 400 create_failed and the orphan group is deleted.
  it("rolls back the singleton group when the entry insert fails", async () => {
    mockAddContextEntry.mockResolvedValue({ ok: false, message: "Title and facts text are required." });
    const res = await createApp().request("/api/public/knowledge", {
      method: "POST",
      headers: { ...AUTH, "content-type": "application/json" },
      body: JSON.stringify({ type: "fact", title: "Hours", body: "x" }),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body).toEqual({
      ok: false,
      error: "create_failed",
      message: "Title and facts text are required.",
    });
    expect(mockDeleteContextGroup).toHaveBeenCalledWith("ws-1", "group-new");
  });
});

describe("PATCH /api/public/knowledge/:id", () => {
  // Updating a singleton fact title also renames its container group so citations and attach lists stay named correctly.
  it("updates a singleton fact and renames its group on title change", async () => {
    mockUpdateContextEntry.mockResolvedValue({ ok: true });
    mockUpdateContextGroupName.mockResolvedValue({ ok: true });
    const res = await createApp().request("/api/public/knowledge/entry-1", {
      method: "PATCH",
      headers: { ...AUTH, "content-type": "application/json" },
      body: JSON.stringify({ title: "Hours", body: "Open daily" }),
    });
    expect(res.status).toBe(200);
    expect(mockUpdateContextEntry).toHaveBeenCalledWith({
      workspaceId: "ws-1",
      groupId: "group-1",
      entryId: "entry-1",
      title: "Hours",
      bodyText: "Open daily",
    });
    expect(mockUpdateContextGroupName).toHaveBeenCalledWith({
      workspaceId: "ws-1",
      groupId: "group-1",
      name: "Hours",
    });
  });

  // File items are read-only through this API for now → 400 unsupported_type instead of silently doing nothing.
  it("rejects editing file items", async () => {
    mockGetPublicItem.mockResolvedValue(FILE_ITEM);
    const res = await createApp().request("/api/public/knowledge/asset-1", {
      method: "PATCH",
      headers: { ...AUTH, "content-type": "application/json" },
      body: JSON.stringify({ body: "new description" }),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body).toEqual({ ok: false, error: "unsupported_type" });
  });

  // Empty patch payload → 400 invalid_payload because there is nothing to update.
  it("rejects an empty update payload", async () => {
    const res = await createApp().request("/api/public/knowledge/entry-1", {
      method: "PATCH",
      headers: { ...AUTH, "content-type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body).toEqual({ ok: false, error: "invalid_payload" });
  });

  // Repository validation failure → 400 update_failed with the validation message passed through.
  it("maps repository validation failures to update_failed", async () => {
    mockUpdateContextEntry.mockResolvedValue({
      ok: false,
      message: "Title and facts text are required.",
    });
    const res = await createApp().request("/api/public/knowledge/entry-1", {
      method: "PATCH",
      headers: { ...AUTH, "content-type": "application/json" },
      body: JSON.stringify({ body: "updated" }),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body).toEqual({
      ok: false,
      error: "update_failed",
      message: "Title and facts text are required.",
    });
  });
});

describe("DELETE /api/public/knowledge/:id", () => {
  // Deleting a singleton item deletes its whole group so agent attachments are stripped server-side.
  it("deletes the singleton group for a single-item fact", async () => {
    mockDeleteContextGroup.mockResolvedValue({ ok: true });
    const res = await createApp().request("/api/public/knowledge/entry-1", {
      method: "DELETE",
      headers: AUTH,
    });
    expect(res.status).toBe(200);
    expect(mockDeleteContextGroup).toHaveBeenCalledWith("ws-1", "group-1");
    expect(mockDeleteContextEntry).not.toHaveBeenCalled();
    const body = await res.json();
    expect(body).toEqual({ ok: true });
  });

  // Deleting an item that shares a legacy multi-item group removes only the entry, keeping its siblings intact.
  it("deletes only the entry for a non-singleton group", async () => {
    mockGetPublicItem.mockResolvedValue({ ...FACT_ITEM, singleton: false });
    mockDeleteContextEntry.mockResolvedValue({ ok: true });
    const res = await createApp().request("/api/public/knowledge/entry-1", {
      method: "DELETE",
      headers: AUTH,
    });
    expect(res.status).toBe(200);
    expect(mockDeleteContextEntry).toHaveBeenCalledWith({
      workspaceId: "ws-1",
      groupId: "group-1",
      entryId: "entry-1",
    });
    expect(mockDeleteContextGroup).not.toHaveBeenCalled();
  });

  // Unknown id → 404 not_found so repeated deletes report a clean miss.
  it("returns 404 for an unknown item", async () => {
    mockGetPublicItem.mockResolvedValue(null);
    const res = await createApp().request("/api/public/knowledge/missing", {
      method: "DELETE",
      headers: AUTH,
    });
    expect(res.status).toBe(404);
  });

  // Repository delete failure → 400 delete_failed instead of a false success.
  it("maps repository delete failures to delete_failed", async () => {
    mockDeleteContextGroup.mockResolvedValue({ ok: false, message: "Unexpected error" });
    const res = await createApp().request("/api/public/knowledge/entry-1", {
      method: "DELETE",
      headers: AUTH,
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body).toEqual({ ok: false, error: "delete_failed", message: "Unexpected error" });
  });
});
