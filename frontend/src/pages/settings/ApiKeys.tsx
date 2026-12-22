import { useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { useApiKeys } from "@/hooks/useApiKeys";
import { ApiKeysManagerCard } from "@/pages/settings/components/api-keys-manager-card";
import { McpAgentInstallCard } from "@/pages/settings/components/mcp-agent-install-card";
import { McpSetupCard } from "@/pages/settings/components/mcp-setup-card";
import { McpUsageCard } from "@/pages/settings/components/mcp-usage-card";
import { SettingsPageLoader } from "@/pages/settings/components/settings-page-loader";

const TABS = [
  { id: "mcp", label: "MCP" },
  { id: "keys", label: "MCP keys" },
] as const;

type ApiTabId = (typeof TABS)[number]["id"];

function decodeMessage(input: string): string {
  return decodeURIComponent(input).replace(/_/g, " ");
}

export default function ApiKeysPage() {
  const [activeTab, setActiveTab] = useState<ApiTabId>("mcp");
  const {
    items,
    loading,
    loadError,
    creating,
    revokingId,
    createResult,
    reload,
    createKey,
    deleteKey,
    clearCreateResult,
  } = useApiKeys();

  if (loading) {
    return <SettingsPageLoader label="Loading MCP keys" />;
  }

  return (
    <section className="flex min-h-0 w-full flex-1 flex-col overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
      <h1 className="text-2xl font-extrabold tracking-tight">MCP</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Connect AI clients to this workspace with the MCP server and manage MCP keys.
      </p>

      {loadError ? (
        <div className="mt-4 space-y-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2">
          <p className="text-sm text-destructive">{decodeMessage(loadError)}</p>
          <Button type="button" variant="outline" size="sm" onClick={() => void reload()}>
            Try again
          </Button>
        </div>
      ) : null}

      <div
        role="tablist"
        aria-label="MCP settings tabs"
        className="mt-6 flex w-full gap-1 border-b border-border sm:gap-2"
      >
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            tabIndex={activeTab === tab.id ? 0 : -1}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "relative -mb-px min-h-10 rounded-none border-b-2 bg-transparent px-3 py-2.5 text-sm outline-none transition-[color,border-color] focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-offset-2 focus-visible:ring-offset-background sm:px-4",
              activeTab === tab.id
                ? "border-primary font-semibold text-foreground"
                : "border-transparent font-medium text-muted-foreground hover:border-border hover:text-foreground",
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {activeTab === "mcp" ? (
          <div className="space-y-4">
            <McpAgentInstallCard apiKey={createResult?.apiKey ?? null} />
            <McpSetupCard apiKey={createResult?.apiKey ?? null} />
            <McpUsageCard />
          </div>
        ) : null}
        {activeTab === "keys" ? (
          <ApiKeysManagerCard
            items={items}
            creating={creating}
            revokingId={revokingId}
            onCreate={createKey}
            onDelete={deleteKey}
            createResult={createResult}
            clearCreateResult={clearCreateResult}
          />
        ) : null}
      </div>
    </section>
  );
}
