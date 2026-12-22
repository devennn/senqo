import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MCP_EXAMPLES, MCP_TOOLS, MCP_TROUBLESHOOTING } from "@/lib/mcp-docs";

export function McpUsageCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Tools &amp; examples</CardTitle>
        <p className="text-sm text-muted-foreground">
          Knowledge is read/write; agents, contacts, and conversations are read-only.
        </p>
      </CardHeader>
      <CardContent className="space-y-5 text-sm text-muted-foreground">
        <div className="space-y-2">
          <p className="font-medium text-foreground">Tools</p>
          <div className="overflow-x-auto rounded-md border border-border/70">
            <table className="w-full text-left text-xs">
              <thead className="bg-muted/40 text-foreground">
                <tr>
                  <th className="px-3 py-2 font-semibold">Tool</th>
                  <th className="px-3 py-2 font-semibold">Area</th>
                  <th className="px-3 py-2 font-semibold">What it does</th>
                </tr>
              </thead>
              <tbody>
                {MCP_TOOLS.map((tool) => (
                  <tr key={tool.name} className="border-t border-border/60">
                    <td className="px-3 py-2 align-top whitespace-nowrap text-foreground">
                      <code>{tool.name}</code>
                    </td>
                    <td className="px-3 py-2 align-top whitespace-nowrap">{tool.area}</td>
                    <td className="px-3 py-2 align-top">{tool.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="space-y-2">
          <p className="font-medium text-foreground">Example prompts</p>
          <ul className="space-y-2">
            {MCP_EXAMPLES.map((example) => (
              <li key={example.prompt} className="rounded-md border border-border/70 bg-muted/30 p-3">
                <p className="text-foreground">{example.prompt}</p>
                <p className="mt-1 text-xs">
                  Tools used: <code>{example.flow}</code>
                </p>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-2">
          <p className="font-medium text-foreground">Troubleshooting</p>
          <ul className="list-disc space-y-1 pl-5 text-xs">
            {MCP_TROUBLESHOOTING.map((row) => (
              <li key={row.problem}>
                <span className="font-medium text-foreground">{row.problem}:</span> {row.fix}
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-1 rounded-md border border-border/70 bg-muted/30 p-3 text-xs">
          <p className="font-medium text-foreground">Security notes</p>
          <p>
            The key is stored in plaintext in your AI client config — treat it like a password and delete
            it on the MCP keys tab when no longer needed.
          </p>
          <p>
            Deleting knowledge detaches it from agents and requires confirmation. Files and references are
            read-only; agent attachments are managed on Agent setup.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}
