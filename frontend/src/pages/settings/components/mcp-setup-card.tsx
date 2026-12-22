import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getPublicApiBaseUrl } from "@/lib/public-tasks-api";
import { buildMcpClientConfig, MCP_ENV_VARS } from "@/lib/mcp-docs";

type Props = {
  apiKey?: string | null;
};

const BUILD_COMMANDS = `cd mcp
npm install
npm run build`;

export function McpSetupCard({ apiKey }: Props) {
  const [copying, setCopying] = useState(false);
  const config = useMemo(
    () => buildMcpClientConfig({ baseUrl: getPublicApiBaseUrl(), apiKey }),
    [apiKey],
  );

  async function handleCopyConfig() {
    setCopying(true);
    try {
      await navigator.clipboard.writeText(config);
      toast.success("MCP config copied");
    } catch {
      toast.error("Could not copy MCP config");
    } finally {
      setCopying(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Manual setup</CardTitle>
        <p className="text-sm text-muted-foreground">
          Connect Claude Desktop, Cursor, Claude Code, or another MCP client by editing its config.
        </p>
      </CardHeader>
      <CardContent className="space-y-5 text-sm text-muted-foreground">
        <div className="space-y-1">
          <p className="font-medium text-foreground">1. Create an MCP key</p>
          <p>
            Open the <strong className="font-medium text-foreground">MCP keys</strong> tab and create a key
            labelled <code>mcp</code>. A key belongs to one workspace — add one MCP entry per workspace.
          </p>
        </div>

        <div className="space-y-2">
          <p className="font-medium text-foreground">2. Build the MCP server</p>
          <p>Run on the machine where your AI client runs (Node.js 22.12+):</p>
          <pre className="overflow-x-auto rounded-lg border border-slate-700 bg-slate-900 p-3 text-xs text-slate-100">
            {BUILD_COMMANDS}
          </pre>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium text-foreground">3. Add to your MCP client config</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={copying}
              onClick={() => void handleCopyConfig()}
            >
              {copying ? "Copying..." : "Copy config"}
            </Button>
          </div>
          <p>
            Server URL is detected from this page automatically. Replace the script path with your
            checkout location
            {apiKey
              ? "; your newly created key is included below."
              : " and paste your MCP key."}{" "}
            Then restart the AI client.
          </p>
          <pre className="overflow-x-auto rounded-lg border border-slate-700 bg-slate-900 p-3 text-xs text-slate-100">
            {config}
          </pre>
        </div>

        <div className="space-y-2">
          <p className="font-medium text-foreground">Environment variables</p>
          <div className="overflow-x-auto rounded-md border border-border/70">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/40 text-foreground">
                <tr>
                  <th className="px-3 py-2 font-semibold">Name</th>
                  <th className="px-3 py-2 font-semibold">Required</th>
                  <th className="px-3 py-2 font-semibold">Meaning</th>
                </tr>
              </thead>
              <tbody>
                {MCP_ENV_VARS.map((row) => (
                  <tr key={row.name} className="border-t border-border/60">
                    <td className="px-3 py-2 align-top text-foreground">
                      <code>{row.name}</code>
                    </td>
                    <td className="px-3 py-2 align-top">{row.required}</td>
                    <td className="px-3 py-2 align-top">{row.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <p className="text-xs">
          Full guide: <code>docs/mcp.md</code> in the repository.
        </p>
      </CardContent>
    </Card>
  );
}
