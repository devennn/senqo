import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { ChevronDown, MessagesSquare, Paperclip, Plus, ScrollText, User } from "lucide-react";
import { useKnowledge } from "@/hooks/useKnowledge";
import { useKnowledgeItems } from "@/hooks/useKnowledgeItems";
import { KNOWLEDGE_ITEMS_UI_PAGE_SIZE } from "@/lib/knowledge-items";
import { useWorkspace } from "@/context/workspace";
import type { SkillsNavConfig } from "@/hooks/useSkills";
import type { ToolsNavConfig } from "@/hooks/useCustomTools";
import { AppFrame } from "@/components/layout/app-frame";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { PageLoader } from "@/components/ui/spinner";
import { InlineHelpHint } from "@/components/ui/inline-help-hint";
import { KnowledgeImportDocsButton } from "@/pages/dashboard/components/knowledge-import-docs-button";
import { KnowledgeItemsView } from "@/pages/dashboard/components/knowledge-items-view";
import { KnowledgeAddFactDialog } from "@/pages/dashboard/components/knowledge-add-fact-dialog";
import { KnowledgeAddTextItemDialog } from "@/pages/dashboard/components/knowledge-add-text-item-dialog";
import { AssetAddDialog } from "@/pages/dashboard/components/asset-add-dialog";
import { KnowledgeTabBar, type KnowledgeTab } from "@/pages/dashboard/components/knowledge-tab-bar";
import { SkillsCatalogPanel } from "@/pages/dashboard/skills/components/skills-catalog-panel";
import { ToolsCatalogPanel } from "@/pages/dashboard/tools/components/tools-catalog-panel";
import { ResponseTemplatesPanel } from "@/pages/dashboard/components/response-templates-panel";
import { HandoffTopicGroupsPanel } from "@/pages/dashboard/components/handoff-topic-groups-panel";

type AddDialogKind = "fact" | "doc" | "template" | "handoff" | null;

function parseKnowledgeTab(tabParam: string | null): KnowledgeTab {
  if (tabParam === "templates") return "templates";
  if (tabParam === "handoff") return "handoff";
  if (tabParam === "skills") return "skills";
  if (tabParam === "tools") return "tools";
  return "library";
}

export default function KnowledgePage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { wsPath } = useWorkspace();
  const { data, loading, reload } = useKnowledge();
  const [query, setQuery] = useState("");
  const [needsAttentionOnly, setNeedsAttentionOnly] = useState(false);
  const [sendableOnly, setSendableOnly] = useState(false);
  const [page, setPage] = useState(1);
  const {
    items,
    total,
    attentionTotal,
    loading: itemsLoading,
    reload: reloadItems,
    actions,
    loadItem,
  } = useKnowledgeItems({ query, needsAttentionOnly, sendableOnly, page, agents: data.agents });
  const [addDialog, setAddDialog] = useState<AddDialogKind>(null);
  const [docGroupId, setDocGroupId] = useState<string | null>(null);
  const docAddedRef = useRef(false);

  // When server-side filtering shrinks the result, land back on a valid page.
  useEffect(() => {
    const totalPages = Math.max(1, Math.ceil(total / KNOWLEDGE_ITEMS_UI_PAGE_SIZE));
    if (page > totalPages) setPage(1);
  }, [total, page]);

  const tabParam = searchParams.get("tab");
  const tab = parseKnowledgeTab(tabParam);
  const catalogAgentId = searchParams.get("agentId") ?? undefined;
  const skillsNavigation = useMemo<SkillsNavConfig>(
    () => ({
      path: wsPath("/knowledge"),
      fixedSearchParams: { tab: "skills", ...(catalogAgentId ? { agentId: catalogAgentId } : {}) },
    }),
    [wsPath, catalogAgentId],
  );
  const toolsNavigation = useMemo<ToolsNavConfig>(
    () => ({
      path: wsPath("/knowledge"),
      fixedSearchParams: { tab: "tools", ...(catalogAgentId ? { agentId: catalogAgentId } : {}) },
    }),
    [wsPath, catalogAgentId],
  );

  function handleTabChange(next: KnowledgeTab) {
    const p = new URLSearchParams(searchParams);
    if (next === "library") p.delete("tab");
    else p.set("tab", next);
    if (next !== "skills" && next !== "tools") p.delete("agentId");
    setSearchParams(p, { replace: true });
  }

  async function handleAddDoc() {
    const created = await actions.createDocGroup();
    if (!created.ok) return;
    docAddedRef.current = false;
    setDocGroupId(created.groupId);
    setAddDialog("doc");
  }

  return (
    <AppFrame
      conversations={[]}
      messages={[]}
      hideConversationRail
      mainPanel={
        loading || itemsLoading ? (
          <PageLoader label="Loading knowledge" />
        ) : (
          <section className="flex min-h-0 w-full flex-1 flex-col overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">
            {tab === "library" ? (
              <>
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="text-2xl font-extrabold tracking-tight">Knowledge</h1>
                      <InlineHelpHint label="About knowledge">
                        <p>
                          One flat list of facts and files the agent can use — no folders to maintain, and replies
                          cite the exact item they used. Skills, tools, reply templates, and handoff topics have
                          their own tabs.
                        </p>
                      </InlineHelpHint>
                    </div>
                    <p className="mt-1.5 text-base text-muted-foreground">
                      Everything the agent knows — facts and files in one place.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                    <DropdownMenu>
                  <DropdownMenuTrigger
                    render={
                      <Button type="button">
                        <Plus className="size-4" aria-hidden />
                        Add
                        <ChevronDown className="size-4" aria-hidden />
                      </Button>
                    }
                  />
                  <DropdownMenuContent align="end" className="min-w-72">
                    <DropdownMenuItem onClick={() => setAddDialog("fact")}>
                      <div className="flex min-w-0 flex-col gap-0.5 py-1">
                        <span className="flex items-center gap-2 text-sm font-medium">
                          <ScrollText className="size-4" aria-hidden />
                          Add fact
                        </span>
                        <span className="text-xs text-muted-foreground">
                          Something the agent should know and repeat
                        </span>
                      </div>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => void handleAddDoc()}>
                      <div className="flex min-w-0 flex-col gap-0.5 py-1">
                        <span className="flex items-center gap-2 text-sm font-medium">
                          <Paperclip className="size-4" aria-hidden />
                          Add doc or asset
                        </span>
                        <span className="text-xs text-muted-foreground">
                          Upload a file or link one from Google Drive
                        </span>
                      </div>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setAddDialog("template")}>
                      <div className="flex min-w-0 flex-col gap-0.5 py-1">
                        <span className="flex items-center gap-2 text-sm font-medium">
                          <MessagesSquare className="size-4" aria-hidden />
                          Add reply template
                        </span>
                        <span className="text-xs text-muted-foreground">
                          A question and the exact reply to send
                        </span>
                      </div>
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => setAddDialog("handoff")}>
                      <div className="flex min-w-0 flex-col gap-0.5 py-1">
                        <span className="flex items-center gap-2 text-sm font-medium">
                          <User className="size-4" aria-hidden />
                          Add handoff topic
                        </span>
                        <span className="text-xs text-muted-foreground">
                          When a human should take over the chat
                        </span>
                      </div>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
                <KnowledgeImportDocsButton
                  agents={data.agents}
                  onApplied={() => void reloadItems()}
                />
              </div>
                </div>
              </>
            ) : null}
            <KnowledgeTabBar value={tab} onChange={handleTabChange} />
            {tab === "skills" ? (
              <div className="mt-6">
                <SkillsCatalogPanel navigation={skillsNavigation} />
              </div>
            ) : tab === "tools" ? (
              <div className="mt-6">
                <ToolsCatalogPanel navigation={toolsNavigation} />
              </div>
            ) : tab === "templates" ? (
              <div className="mt-6">
                <ResponseTemplatesPanel
                  groups={data.responseTemplateGroups}
                  agents={data.agents}
                  reload={reload}
                  agentId={undefined}
                />
              </div>
            ) : tab === "handoff" ? (
              <div className="mt-6">
                <HandoffTopicGroupsPanel
                  groups={data.handoffTopicGroups}
                  reload={reload}
                  agentId={undefined}
                  agents={data.agents}
                />
              </div>
            ) : (
              <KnowledgeItemsView
                items={items}
                total={total}
                attentionCount={attentionTotal}
                query={query}
                onQueryChange={(next) => {
                  setQuery(next);
                  setPage(1);
                }}
                needsAttentionOnly={needsAttentionOnly}
                onNeedsAttentionChange={(next) => {
                  setNeedsAttentionOnly(next);
                  setPage(1);
                }}
                sendableOnly={sendableOnly}
                onSendableOnlyChange={(next) => {
                  setSendableOnly(next);
                  setPage(1);
                }}
                page={page}
                onPageChange={setPage}
                actions={actions}
                reloadAgents={() => reload({ silent: true })}
                loadItem={loadItem}
              />
            )}
            <KnowledgeAddFactDialog
              open={addDialog === "fact"}
              onClose={() => setAddDialog(null)}
              onSubmit={async (input) => {
                const result = await actions.addFact(input);
                if (result.ok) setAddDialog(null);
                return result;
              }}
            />
            <KnowledgeAddTextItemDialog
              open={addDialog === "template"}
              title="Add reply template"
              description="A question and the exact answer the agent should send."
              nameFieldLabel="Question"
              bodyFieldLabel="Answer"
              bodyPlaceholder="The reply the agent should send verbatim."
              idPrefix="template"
              saveLabel="Save template"
              onClose={() => setAddDialog(null)}
              onSubmit={async (input) => {
                const result = await actions.addTemplate({ question: input.name, answer: input.body });
                if (result.ok) setAddDialog(null);
                return result;
              }}
            />
            <KnowledgeAddTextItemDialog
              open={addDialog === "handoff"}
              title="Add handoff topic"
              description="When this comes up, the agent hands the conversation to a human."
              nameFieldLabel="Topic"
              bodyFieldLabel="Description"
              bodyPlaceholder="When should a human take over?"
              idPrefix="handoff"
              saveLabel="Save topic"
              onClose={() => setAddDialog(null)}
              onSubmit={async (input) => {
                const result = await actions.addHandoffTopic({ topic: input.name, description: input.body });
                if (result.ok) setAddDialog(null);
                return result;
              }}
            />
            {docGroupId ? (
              <AssetAddDialog
                groupId={docGroupId}
                open={addDialog === "doc"}
                onOpenChange={(open) => {
                  if (open) return;
                  setAddDialog(null);
                  // Closing without saving leaves an empty container behind — clean it up.
                  if (!docAddedRef.current) void actions.discardDocGroup(docGroupId);
                  setDocGroupId(null);
                }}
                onAdded={async () => {
                  docAddedRef.current = true;
                  await actions.finalizeDocGroup(docGroupId);
                  await reloadItems();
                }}
              />
            ) : null}
          </section>
        )
      }
    />
  );
}
