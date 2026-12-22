import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { Hono } from "hono";

const { mockVerifyApiKey, mockGetWorkspaceRow } = vi.hoisted(() => ({
  mockVerifyApiKey: vi.fn(),
  mockGetWorkspaceRow: vi.fn(),
}));

vi.mock("../repositories/api-keys.js", () => ({ verifyApiKey: mockVerifyApiKey }));
vi.mock("../repositories/workspaces.js", () => ({ getWorkspaceRow: mockGetWorkspaceRow }));

import publicWhoamiRoute from "../routes/public-whoami.js";

function createApp() {
  return new Hono().route("/api/public/whoami", publicWhoamiRoute);
}

const VALID_KEY_RESULT = {
  ok: true as const,
  workspaceId: "ws-1",
  apiKeyId: "key-1",
  label: "mcp",
  keyPrefix: "sk_senqo_abc",
  expiresAt: null,
};

beforeEach(() => {
  vi.clearAllMocks();
  mockVerifyApiKey.mockResolvedValue(VALID_KEY_RESULT);
  mockGetWorkspaceRow.mockResolvedValue({ id: "ws-1", name: "Acme" });
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("GET /api/public/whoami", () => {
  // Missing API key header → 401 invalid_api_key, because unauthenticated callers must never learn workspace details.
  it("returns 401 when no API key is supplied", async () => {
    const res = await createApp().request("/api/public/whoami");
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body).toEqual({ ok: false, error: "invalid_api_key" });
    expect(mockVerifyApiKey).not.toHaveBeenCalled();
  });

  // Expired key returned by verifyApiKey → 401 with api_key_expired, so the client can tell the user to rotate the key.
  it("surfaces api_key_expired from key verification", async () => {
    mockVerifyApiKey.mockResolvedValue({ ok: false, reason: "api_key_expired" });
    const res = await createApp().request("/api/public/whoami", {
      headers: { "x-api-key": "sk_senqo_expired" },
    });
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body).toEqual({ ok: false, error: "api_key_expired" });
  });

  // Valid workspace key → 200 with workspace name and key metadata, proving whoami reports the key's own workspace.
  it("returns the workspace and key metadata for a valid key", async () => {
    const res = await createApp().request("/api/public/whoami", {
      headers: { "x-api-key": "sk_senqo_valid" },
    });
    expect(mockVerifyApiKey).toHaveBeenCalledWith("sk_senqo_valid");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      ok: true,
      workspace: { id: "ws-1", name: "Acme" },
      key: {
        id: "key-1",
        label: "mcp",
        prefix: "sk_senqo_abc",
        expiresAt: null,
      },
    });
  });

  // Key verifies but its workspace row is gone → 404 workspace_not_found instead of an empty workspace object.
  it("returns 404 when the workspace row no longer exists", async () => {
    mockGetWorkspaceRow.mockResolvedValue(null);
    const res = await createApp().request("/api/public/whoami", {
      headers: { "x-api-key": "sk_senqo_valid" },
    });
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body).toEqual({ ok: false, error: "workspace_not_found" });
  });

  // Production request from a host outside API_URL's allowlist → 403 forbidden_host, blocking key use from spoofed hosts.
  it("rejects disallowed hosts in production before key verification", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("API_URL", "https://wa.acme.com");
    const res = await createApp().request("/api/public/whoami", {
      headers: { "x-api-key": "sk_senqo_valid", host: "evil.example" },
    });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body).toEqual({ ok: false, error: "forbidden_host" });
    expect(mockVerifyApiKey).not.toHaveBeenCalled();
  });
});
