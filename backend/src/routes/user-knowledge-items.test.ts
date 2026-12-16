import "./user-route-test-mocks.js";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

vi.mock("../repositories/knowledge-items.js", () => ({
  listWorkspaceKnowledgeItems: vi.fn(),
  getWorkspaceKnowledgeItem: vi.fn(),
}));

import { verifyToken } from "../lib/auth-jwt.js";
import { validateWorkspaceMembership } from "../repositories/workspaces.js";
import {
  listWorkspaceKnowledgeItems,
  getWorkspaceKnowledgeItem,
} from "../repositories/knowledge-items.js";

const verifyTokenMock = vi.mocked(verifyToken);
const validateWorkspaceMembershipMock = vi.mocked(validateWorkspaceMembership);
const listWorkspaceKnowledgeItemsMock = vi.mocked(listWorkspaceKnowledgeItems);
const getWorkspaceKnowledgeItemMock = vi.mocked(getWorkspaceKnowledgeItem);

let app: Hono;

const AUTH = {
  Authorization: "Bearer access-token-user-1",
  "X-Workspace-Id": "ws-1",
};

const PAGE_RESULT = {
  items: [
    {
      itemType: "fact" as const,
      entryId: "entry-1",
      groupId: "group-1",
      groupName: "Operating Hours",
      singleton: true,
      groupItemCount: 1,
      name: "Operating Hours",
      body: "Open Tue–Sun.",
      updatedAt: "2026-12-01T00:00:00.000Z",
    },
  ],
  total: 1,
  attentionTotal: 1,
};

beforeEach(async () => {
  vi.clearAllMocks();

  // Auth middleware: valid token resolves to user-1
  verifyTokenMock.mockImplementation((token) =>
    token === "access-token-user-1"
      ? Promise.resolve({ userId: "user-1" })
      : Promise.resolve(null),
  );

  // Workspace middleware: membership always passes for ws-1
  validateWorkspaceMembershipMock.mockResolvedValue(true);

  // Dynamic import after mocks are wired
  const { default: userRoute } = await import("../routes/user.js");
  app = new Hono().route("/", userRoute);
});

describe("GET /knowledge-items", () => {
  // The flat Knowledge page consumes this endpoint; query params must map to the
  // repository options and the page payload passes through untouched.
  it("returns the requested page with totals", async () => {
    listWorkspaceKnowledgeItemsMock.mockResolvedValue(PAGE_RESULT);

    const res = await app.request(
      "/knowledge-items?q=hours&needsAttention=1&sendable=1&page=2&pageSize=7",
      { headers: AUTH },
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(listWorkspaceKnowledgeItemsMock).toHaveBeenCalledWith("ws-1", {
      query: "hours",
      needsAttentionOnly: true,
      sendableOnly: true,
      page: 2,
      pageSize: 7,
    });
    expect(body.items).toHaveLength(1);
    expect(body.items[0]).toMatchObject({ itemType: "fact", entryId: "entry-1", singleton: true });
    expect(body.total).toBe(1);
    expect(body.attentionTotal).toBe(1);
  });

  // Missing params fall back to the unfiltered first page at the default page size.
  it("applies defaults when params are absent", async () => {
    listWorkspaceKnowledgeItemsMock.mockResolvedValue({ items: [], total: 0, attentionTotal: 0 });

    const res = await app.request("/knowledge-items", { headers: AUTH });

    expect(res.status).toBe(200);
    expect(listWorkspaceKnowledgeItemsMock).toHaveBeenCalledWith("ws-1", {
      query: "",
      needsAttentionOnly: false,
      sendableOnly: false,
      page: 1,
      pageSize: 35,
    });
  });

  // Out-of-range numbers are clamped instead of crashing the query.
  it("clamps invalid page and pageSize values", async () => {
    listWorkspaceKnowledgeItemsMock.mockResolvedValue({ items: [], total: 0, attentionTotal: 0 });

    const res = await app.request("/knowledge-items?page=-3&pageSize=9999", { headers: AUTH });

    expect(res.status).toBe(200);
    expect(listWorkspaceKnowledgeItemsMock).toHaveBeenCalledWith("ws-1", {
      query: "",
      needsAttentionOnly: false,
      sendableOnly: false,
      page: 1,
      pageSize: 100,
    });
  });

  // No auth token → 401, proving the auth middleware wraps the new route too.
  it("returns 401 without auth token", async () => {
    const res = await app.request("/knowledge-items");
    expect(res.status).toBe(401);
  });

  // Missing workspace header → 400 from the workspace middleware before the repo runs.
  it("returns 400 without workspace header", async () => {
    const res = await app.request("/knowledge-items", {
      headers: { Authorization: "Bearer access-token-user-1" },
    });
    expect(res.status).toBe(400);
    expect(listWorkspaceKnowledgeItemsMock).not.toHaveBeenCalled();
  });
});

describe("GET /knowledge-items/:itemId", () => {
  // Deep links from citation chips must open the item even when it is not on the
  // current page, so the single-item lookup returns the matching record.
  it("returns a fact item by id", async () => {
    getWorkspaceKnowledgeItemMock.mockResolvedValue({
      fact: {
        entryId: "entry-9",
        groupId: "group-9",
        groupName: "Solo Fact",
        singleton: true,
        groupItemCount: 1,
        name: "Solo Entry",
        body: "Solo body",
        updatedAt: "2026-12-01T00:00:00.000Z",
      },
      file: null,
    });

    const res = await app.request("/knowledge-items/entry-9", { headers: AUTH });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(getWorkspaceKnowledgeItemMock).toHaveBeenCalledWith("ws-1", "entry-9");
    expect(body.fact).toMatchObject({ entryId: "entry-9", singleton: true });
    expect(body.file).toBeNull();
  });

  // Unknown or deleted ids must 404 so the UI can ignore stale chips.
  it("returns 404 when the item does not exist", async () => {
    getWorkspaceKnowledgeItemMock.mockResolvedValue({ fact: null, file: null });

    const res = await app.request("/knowledge-items/gone", { headers: AUTH });

    expect(res.status).toBe(404);
  });
});
