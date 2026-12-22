import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getPublicApiBaseUrl } from "@/lib/public-tasks-api";
import { buildMcpAgentInstallPrompt } from "@/lib/mcp-docs";

type Props = {
  apiKey?: string | null;
};

export function McpAgentInstallCard({ apiKey }: Props) {
  const [copying, setCopying] = useState(false);
  const prompt = useMemo(
    () => buildMcpAgentInstallPrompt({ baseUrl: getPublicApiBaseUrl(), apiKey }),
    [apiKey],
  );

  async function handleCopyPrompt() {
    setCopying(true);
    try {
      await navigator.clipboard.writeText(prompt);
      toast.success("Agent instructions copied");
    } catch {
      toast.error("Could not copy agent instructions");
    } finally {
      setCopying(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Install with an AI agent</CardTitle>
        <p className="text-sm text-muted-foreground">
          Create a key on the <strong className="font-medium text-foreground">MCP keys</strong> tab,
          then paste these instructions into Claude Code, OpenCode, Cursor, or another AI agent on
          this machine. It builds the server, adds the <code>senqo</code> MCP server to your client,
          and verifies the connection. Use manual setup below for Claude Desktop or hand-edited configs.
        </p>
      </CardHeader>
      <CardContent className="space-y-3 text-sm text-muted-foreground">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-medium text-foreground">Agent instructions</p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={copying}
            onClick={() => void handleCopyPrompt()}
          >
            {copying ? "Copying..." : "Copy agent instructions"}
          </Button>
        </div>
        <p>
          {apiKey
            ? "Your newly created key is included below. Paste the whole block as one message."
            : "Replace the placeholder key with a key from the MCP keys tab, then paste the whole block as one message."}
        </p>
        <pre className="overflow-x-auto rounded-lg border border-slate-700 bg-slate-900 p-3 text-xs text-slate-100">
          {prompt}
        </pre>
      </CardContent>
    </Card>
  );
}
