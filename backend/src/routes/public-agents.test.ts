import { describe, it, expect, vi, beforeEach } from "vitest";
import { Hono } from "hono";

const {
  mockVerifyApiKey,
  mockListAgentConfigs,
  mockGetAgentConfigById,
  mockListAttachedKnowledgeForAgent,
  mockListConnections,
} = vi.hoisted(() => ({
  mockVerifyApiKey: vi.fn(),
  mockListAgentConfigs: vi.fn(),
  mockGetAgentConfigById: vi.fn(),
  mockListAttachedKnowledgeForAgent: vi.fn(),
  mockListConnections: vi.fn(),
}));

vi.mock("../repositories/api-keys.js", () => ({ verifyApiKey: mockVerifyApiKey }));
vi.mock("../repositories/agent.js", () => ({
  listAgentConfigs: mockListAgentConfigs,
  getAgentConfigById: mockGetAgentConfigById,
}));
vi.mock("../repositories/knowledge-items.js", () => ({
  listAttachedKnowledgeForAgent: mockListAttachedKnowledgeForAgent,
}));
vi.mock("../repositories/whatsapp.js", () => ({ listConnections: mockListConnections }));

import publicAgentsRoute from "../routes/public-agents.js";

function createApp() {
  return new Hono().route("/api/public/agents", publicAgentsRoute);
}

const AUTH = { "x-api-key": "sk_senqo_valid" };

const AGENT = {
  id: "agent-1",
  profile_name: "Host",
  behavior: "Be helpful",
  tools: [],
  skills: [],
  updated_at: "2026-12-01T00:00:00.000Z",
  first_used_at: null,
  auto_assign_conversation_labels: true,
  response_template_groups: [],
  handoff_topic_groups: [],
  context_groups: ["group-1"],
  asset_groups: [],
  handoff_notify_user_ids: [],
  evals_enabled: true,
};

const CONNECTION = {
  id: "conn-1",
  agent_config_id: "agent-1",
  mode: "live",
  display_name: "Front desk",
  status: "authorized",
  phone_number: "+15550001111",
  qr_code_payload: null,
  webhook_token: null,
  wa_avatar_url: null,
  wa_device_id: null,
  last_state_instance: null,
  last_status_instance: null,
  last_seen_at: null,
  last_sync_at: null,
};

const KNOWLEDGE = {
  facts: [{ id: "entry-1", title: "Opening hours", groupId: "group-1" }],
  templates: [],
  handoffTopics: [],
  files: [],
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
  mockListAgentConfigs.mockResolvedValue([AGENT]);
  mockGetAgentConfigById.mockResolvedValue(AGENT);
  mockListAttachedKnowledgeForAgent.mockResolvedValue(KNOWLEDGE);
  mockListConnections.mockResolvedValue([CONNECTION]);
});

describe("GET /api/public/agents", () => {
  // Agent list maps each agent to a summary with whether it has a connected WhatsApp line.
  it("returns agents with connection flags", async () => {
    const res = await createApp().request("/api/public/agents", { headers: AUTH });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({
      ok: true,
      agents: [
        {
          id: "agent-1",
          profileName: "Host",
          updatedAt: "2026-12-01T00:00:00.000Z",
          hasConnection: true,
        },
      ],
    });
  });

  // Missing API key → 401, since agent configuration must stay workspace-scoped.
  it("requires an API key", async () => {
    const res = await createApp().request("/api/public/agents");
    expect(res.status).toBe(401);
  });
});

describe("GET /api/public/agents/:id", () => {
  // Agent detail includes its connection summary and the individual attached knowledge items.
  it("returns connections and attached knowledge for an agent", async () => {
    const res = await createApp().request("/api/public/agents/agent-1", { headers: AUTH });
    expect(res.status).toBe(200);
    expect(mockListAttachedKnowledgeForAgent).toHaveBeenCalledWith("ws-1", AGENT);
    const body = await res.json();
    expect(body).toEqual({
      ok: true,
      agent: {
        id: "agent-1",
        profileName: "Host",
        updatedAt: "2026-12-01T00:00:00.000Z",
        connections: [
          {
            id: "conn-1",
            displayName: "Front desk",
            phoneNumber: "+15550001111",
            mode: "live",
            status: "authorized",
          },
        ],
        knowledge: KNOWLEDGE,
      },
    });
  });

  // Unknown agent id → 404 not_found so callers do not receive an empty agent shell.
  it("returns 404 for an unknown agent", async () => {
    mockGetAgentConfigById.mockResolvedValue(null);
    const res = await createApp().request("/api/public/agents/missing", { headers: AUTH });
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body).toEqual({ ok: false, error: "not_found" });
  });
});
