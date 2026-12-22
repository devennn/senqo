import { describe, it, expect, vi, afterEach } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { toast } from "sonner";
import { McpAgentInstallCard } from "@/pages/settings/components/mcp-agent-install-card";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("McpAgentInstallCard", () => {
  // The card shows the generated prompt with the current server URL and freshly created key so users can copy it without editing.
  it("renders agent instructions with the resolved URL and API key", () => {
    vi.stubEnv("VITE_API_URL", "https://wa.acme.com");
    render(<McpAgentInstallCard apiKey="sk_senqo_fresh" />);

    const promptBlock = screen.getByText(/Install the Senqo MCP server/);
    expect(promptBlock.textContent).toContain('"SENQO_BASE_URL": "https://wa.acme.com"');
    expect(promptBlock.textContent).toContain('"SENQO_API_KEY": "sk_senqo_fresh"');
    expect(screen.getByRole("button", { name: "Copy agent instructions" })).toBeInTheDocument();
  });

  // Without a key the card explains that the placeholder must be replaced with a key from the MCP keys tab.
  it("explains that the placeholder key needs to be replaced when no key is provided", () => {
    render(<McpAgentInstallCard />);

    expect(
      screen.getByText(/Replace the placeholder key with a key from the MCP keys tab/),
    ).toBeInTheDocument();
  });

  // Copy writes the complete agent prompt to the clipboard and confirms with a toast.
  it("copies the agent instructions to the clipboard", async () => {
    vi.stubEnv("VITE_API_URL", "https://wa.acme.com");
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    render(<McpAgentInstallCard apiKey="sk_senqo_fresh" />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy agent instructions" }));
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0][0]).toContain('"SENQO_API_KEY": "sk_senqo_fresh"');
    expect(toast.success).toHaveBeenCalledWith("Agent instructions copied");
  });

  // Clipboard failure surfaces an error toast instead of silently failing.
  it("shows an error toast when clipboard copy fails", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("denied"));
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    render(<McpAgentInstallCard />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy agent instructions" }));
    });

    expect(toast.error).toHaveBeenCalledWith("Could not copy agent instructions");
  });
});
