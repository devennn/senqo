import { describe, it, expect, vi, afterEach } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { toast } from "sonner";
import { McpSetupCard } from "@/pages/settings/components/mcp-setup-card";

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("McpSetupCard", () => {
  // The setup card shows all three steps and a config snippet with the current server URL and placeholder key.
  it("renders setup steps and a config snippet with the resolved base URL", () => {
    vi.stubEnv("VITE_API_URL", "https://wa.acme.com");
    render(<McpSetupCard />);

    expect(screen.getByText("1. Create an MCP key")).toBeInTheDocument();
    expect(screen.getByText("2. Build the MCP server")).toBeInTheDocument();
    expect(screen.getByText("3. Add to your MCP client config")).toBeInTheDocument();

    const configBlock = screen.getByText(/"mcpServers"/);
    expect(configBlock.textContent).toContain("https://wa.acme.com");
    expect(configBlock.textContent).toContain("sk_senqo_YOUR_KEY");
  });

  // With VITE_API_URL unset, the snippet uses the current page origin (e.g. http://localhost:8080) so users do not have to look up the server URL.
  it("fills SENQO_BASE_URL from the current page origin when VITE_API_URL is unset", () => {
    vi.stubEnv("VITE_API_URL", "");
    render(<McpSetupCard />);

    const configBlock = screen.getByText(/"mcpServers"/);
    expect(configBlock.textContent).toContain(
      `"SENQO_BASE_URL": "${window.location.origin}"`,
    );
  });

  // With VITE_API_URL configured including a port, the snippet keeps the port instead of dropping it.
  it("keeps the port from VITE_API_URL in the config snippet", () => {
    vi.stubEnv("VITE_API_URL", "http://localhost:8080");
    render(<McpSetupCard />);

    const configBlock = screen.getByText(/"mcpServers"/);
    expect(configBlock.textContent).toContain(
      `"SENQO_BASE_URL": "http://localhost:8080"`,
    );
  });

  // When a key was just created on the MCP keys tab, the snippet embeds it and says so.
  it("embeds a newly created MCP key when provided", () => {
    vi.stubEnv("VITE_API_URL", "https://wa.acme.com");
    render(<McpSetupCard apiKey="sk_senqo_fresh" />);

    const configBlock = screen.getByText(/"mcpServers"/);
    expect(configBlock.textContent).toContain("sk_senqo_fresh");
    expect(screen.getByText(/newly created key is included/)).toBeInTheDocument();
  });

  // Copy config writes the JSON snippet to the clipboard and confirms with a toast.
  it("copies the config to the clipboard", async () => {
    vi.stubEnv("VITE_API_URL", "https://wa.acme.com");
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    render(<McpSetupCard apiKey="sk_senqo_fresh" />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy config" }));
    });

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0][0]).toContain("sk_senqo_fresh");
  });

  // Clipboard failure surfaces an error toast instead of silently failing.
  it("shows an error toast when clipboard copy fails", async () => {
    vi.stubEnv("VITE_API_URL", "https://wa.acme.com");
    const writeText = vi.fn().mockRejectedValue(new Error("denied"));
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    render(<McpSetupCard />);

    await act(async () => {
      fireEvent.click(screen.getByRole("button", { name: "Copy config" }));
    });

    expect(toast.error).toHaveBeenCalledWith("Could not copy MCP config");
  });
});
