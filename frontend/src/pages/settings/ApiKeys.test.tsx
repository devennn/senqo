import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import ApiKeysPage from "@/pages/settings/ApiKeys";

// ── Mocks ─────────────────────────────────────────────────────────────────────

const mockUseApiKeys = vi.hoisted(() => vi.fn());

vi.mock("@/hooks/useApiKeys", () => ({
  useApiKeys: mockUseApiKeys,
}));

vi.mock("@/context/workspace", () => ({
  useWorkspace: () => ({
    workspaceId: "ws-1",
    wsPath: (p: string) => `/ws-1${p}`,
  }),
}));

vi.mock("@/pages/settings/components/mcp-agent-install-card", () => ({
  McpAgentInstallCard: ({ apiKey }: { apiKey?: string | null }) => (
    <div data-testid="mcp-agent-install-card">{apiKey ?? "no-key"}</div>
  ),
}));

vi.mock("@/pages/settings/components/mcp-setup-card", () => ({
  McpSetupCard: ({ apiKey }: { apiKey?: string | null }) => (
    <div data-testid="mcp-setup-card">{apiKey ?? "no-key"}</div>
  ),
}));

vi.mock("@/pages/settings/components/mcp-usage-card", () => ({
  McpUsageCard: () => <div data-testid="mcp-usage-card">MCP usage</div>,
}));

vi.mock("@/pages/settings/components/api-keys-manager-card", () => ({
  ApiKeysManagerCard: () => (
    <div data-testid="manager-card">MCP Keys Manager</div>
  ),
}));

vi.mock("@/pages/settings/components/settings-page-loader", () => ({
  SettingsPageLoader: ({ label }: { label: string }) => <div>{label}</div>,
}));

// ── Helpers ───────────────────────────────────────────────────────────────────

function defaultHookState(overrides = {}) {
  return {
    items: [],
    loading: false,
    loadError: null,
    creating: false,
    revokingId: null,
    createResult: null,
    reload: vi.fn(),
    createKey: vi.fn(),
    deleteKey: vi.fn(),
    clearCreateResult: vi.fn(),
    ...overrides,
  };
}

function renderPage() {
  return render(
    <MemoryRouter>
      <ApiKeysPage />
    </MemoryRouter>,
  );
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("MCP settings page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseApiKeys.mockReturnValue(defaultHookState());
  });

  // Only the MCP and MCP keys tabs render — the raw API docs tab is gone so MCP is the only connection surface.
  it("renders the MCP and MCP keys tabs without an API docs tab", () => {
    renderPage();
    expect(screen.getByRole("tab", { name: "MCP" })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: "MCP keys" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "How to use API" })).not.toBeInTheDocument();
  });

  // MCP is the default tab — users land on agent install, manual setup, and usage without clicking anything.
  it("shows agent install, setup, and usage cards on the default MCP tab", () => {
    renderPage();
    expect(screen.getByRole("tab", { name: "MCP" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByTestId("mcp-agent-install-card")).toBeInTheDocument();
    expect(screen.getByTestId("mcp-setup-card")).toBeInTheDocument();
    expect(screen.getByTestId("mcp-usage-card")).toBeInTheDocument();
    expect(screen.queryByTestId("manager-card")).not.toBeInTheDocument();
  });

  // Switching to MCP keys shows the key management UI for creating and revoking MCP keys.
  it("switches to the MCP keys panel on tab click", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("tab", { name: "MCP keys" }));
    expect(screen.getByRole("tab", { name: "MCP keys" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByTestId("manager-card")).toBeInTheDocument();
    expect(screen.queryByTestId("mcp-setup-card")).not.toBeInTheDocument();
  });

  // A freshly created MCP key is passed to the setup card so the config snippet embeds it.
  it("passes a newly created key to the MCP setup card", () => {
    mockUseApiKeys.mockReturnValue(
      defaultHookState({
        createResult: { apiKey: "sk_senqo_fresh", label: "mcp", expiresAt: null },
      }),
    );
    renderPage();
    expect(screen.getByTestId("mcp-setup-card")).toHaveTextContent("sk_senqo_fresh");
  });

  // A freshly created MCP key is also passed to the agent install card so its copy-paste prompt embeds it.
  it("passes a newly created key to the MCP agent install card", () => {
    mockUseApiKeys.mockReturnValue(
      defaultHookState({
        createResult: { apiKey: "sk_senqo_fresh", label: "mcp", expiresAt: null },
      }),
    );
    renderPage();
    expect(screen.getByTestId("mcp-agent-install-card")).toHaveTextContent("sk_senqo_fresh");
  });

  // Loader shows while keys are being fetched.
  it("shows loader while loading", () => {
    mockUseApiKeys.mockReturnValue(defaultHookState({ loading: true }));
    renderPage();
    expect(screen.getByText("Loading MCP keys")).toBeInTheDocument();
  });

  // Error state shows message and retry button.
  it("shows error message and retry button on load failure", () => {
    mockUseApiKeys.mockReturnValue(
      defaultHookState({ loadError: "load_failed" }),
    );
    renderPage();
    expect(screen.getByText("load failed")).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Try again" }),
    ).toBeInTheDocument();
  });
});
