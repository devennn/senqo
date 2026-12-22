import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { McpUsageCard } from "@/pages/settings/components/mcp-usage-card";
import { MCP_TOOLS } from "@/lib/mcp-docs";

describe("McpUsageCard", () => {
  // Every MCP tool is rendered in the tools table, so users can see the full capability surface in the app.
  it("lists every MCP tool", () => {
    render(<McpUsageCard />);
    for (const tool of MCP_TOOLS) {
      expect(screen.getByText(tool.name)).toBeInTheDocument();
    }
  });

  // The usage card shows both example prompts and troubleshooting guidance so users know what to ask and how to fix common failures.
  it("renders example prompts and troubleshooting guidance", () => {
    render(<McpUsageCard />);
    expect(screen.getByText(/Find the contact Maria Lopez/)).toBeInTheDocument();
    expect(screen.getByText(/What info do we give about restaurant ordering/)).toBeInTheDocument();
    expect(screen.getByText(/Key rejected or expired/)).toBeInTheDocument();
    expect(screen.getByText(/Host rejected/)).toBeInTheDocument();
  });
});
