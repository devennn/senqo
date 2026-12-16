import { test, expect, type Page } from "@playwright/test";

const WORKSPACE_ID = "ws-1";
const FACT_ENTRY_ID = "fact-entry-1";
const FACT_GROUP_ID = "fact-group-1";
const FILE_ASSET_ID = "file-asset-1";
const FILE_GROUP_ID = "file-group-1";
const NEW_FACT_GROUP_ID = "fact-group-2";
const NEW_FACT_ENTRY_ID = "fact-entry-2";

type KnowledgeItemRow =
  | {
      itemType: "fact";
      entryId: string;
      groupId: string;
      groupName: string;
      singleton: boolean;
      groupItemCount: number;
      name: string;
      body: string;
      updatedAt: string;
    }
  | {
      itemType: "file";
      id: string;
      groupId: string;
      kind: "file" | "doc";
      name: string;
      description: string;
      mimeType: string;
      updatedAt: string;
      singleton: boolean;
      groupItemCount: number;
    };

async function seedSession(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem(
      "senqo_auth",
      JSON.stringify({ accessToken: "e2e-access-token", refreshToken: "e2e-refresh-token" }),
    );
    localStorage.setItem("senqo_active_workspace", JSON.stringify("ws-1"));
  });
}

function freshUpdatedAt(): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - 3);
  return date.toISOString();
}

function agentsPayload() {
  return {
    agents: [
      {
        id: "agent-e2e-1",
        profile_name: "Support Bot",
        behavior: "Helpful",
        tools: [],
        skills: [],
        updated_at: "2026-01-01T00:00:00.000Z",
        first_used_at: null,
        auto_assign_conversation_labels: true,
        response_template_groups: [],
        handoff_topic_groups: [],
        context_groups: [FACT_GROUP_ID],
        asset_groups: [FILE_GROUP_ID],
        handoff_notify_user_ids: [],
        evals_enabled: true,
      },
    ],
    agentIdsWithConnection: [],
    responseTemplateGroups: [],
    handoffTopicGroups: [],
    workspaceContextGroups: [],
    workspaceAssetGroups: [],
  };
}

function initialItems(): KnowledgeItemRow[] {
  const updatedAt = freshUpdatedAt();
  return [
    {
      itemType: "fact",
      entryId: FACT_ENTRY_ID,
      groupId: FACT_GROUP_ID,
      groupName: "Operating Hours",
      singleton: true,
      groupItemCount: 1,
      name: "Operating Hours",
      body: "Open Tuesday to Sunday, 10am–10pm.",
      updatedAt,
    },
    {
      itemType: "file",
      id: FILE_ASSET_ID,
      groupId: FILE_GROUP_ID,
      kind: "file",
      name: "price-list-summary.csv",
      description: "One-page sendable price summary.",
      mimeType: "text/csv",
      updatedAt,
      singleton: true,
      groupItemCount: 1,
    },
  ];
}

// Mirrors the backend filtering so the page's server-search behavior is exercised.
function filterItems(allItems: KnowledgeItemRow[], query: URLSearchParams) {
  const q = (query.get("q") ?? "").trim().toLowerCase();
  const needsAttention = query.get("needsAttention") === "1";
  const sendable = query.get("sendable") === "1";
  const page = Math.max(1, Number.parseInt(query.get("page") ?? "1", 10) || 1);
  const pageSize = Math.min(100, Math.max(1, Number.parseInt(query.get("pageSize") ?? "35", 10) || 35));
  const now = Date.now();
  const isAttention = (item: KnowledgeItemRow): boolean => {
    const stale = (now - Date.parse(item.updatedAt)) / 86_400_000 >= 90;
    const attached =
      item.itemType === "fact"
        ? agentsPayload().agents[0].context_groups.includes(item.groupId)
        : agentsPayload().agents[0].asset_groups.includes(item.groupId);
    return stale || !attached;
  };
  const matching = allItems.filter((item) => {
    if (sendable && !(item.itemType === "file" && item.kind === "file")) return false;
    if (q !== "") {
      const snippet = item.itemType === "fact" ? item.body : item.description;
      if (!item.name.toLowerCase().includes(q) && !snippet.toLowerCase().includes(q)) return false;
    }
    return true;
  });
  const attentionMatching = matching.filter(isAttention);
  const visible = needsAttention ? attentionMatching : matching;
  const sorted = visible.slice().sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt));
  const start = (page - 1) * pageSize;
  return {
    items: sorted.slice(start, start + pageSize),
    total: matching.length,
    attentionTotal: attentionMatching.length,
  };
}

async function mockKnowledgeApis(
  page: Page,
  options: { factHiddenFromPage?: boolean } = {},
) {
  const authUser = { id: "e2e-user-1", email: "e2e@senqo.app" };
  let items = initialItems();
  if (options.factHiddenFromPage) {
    items = items.filter((item) => !(item.itemType === "fact" && item.entryId === FACT_ENTRY_ID));
  }
  const writes: { method: string; url: string; body: unknown }[] = [];

  await page.route("**/api/auth/**", async (route) => {
    const url = route.request().url();
    const method = route.request().method();
    if (url.endsWith("/session") && method === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ user: authUser }),
      });
      return;
    }
    if (url.endsWith("/refresh") && method === "POST") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          accessToken: "e2e-access-token",
          refreshToken: "e2e-refresh-token",
          user: authUser,
        }),
      });
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });

  await page.route("**/api/user/**", async (route) => {
    const url = route.request().url();
    const method = route.request().method();

    if (url.includes("/api/user/agents") && method === "GET" && !url.includes("knowledge-import")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(agentsPayload()),
      });
      return;
    }

    if (url.includes("/api/user/knowledge-items/") && method === "GET") {
      const itemId = url.split("/knowledge-items/")[1];
      if (itemId === FACT_ENTRY_ID) {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            fact: {
              entryId: FACT_ENTRY_ID,
              groupId: FACT_GROUP_ID,
              groupName: "Operating Hours",
              singleton: true,
              groupItemCount: 1,
              name: "Operating Hours",
              body: "Open Tuesday to Sunday, 10am–10pm.",
              updatedAt: freshUpdatedAt(),
            },
            file: null,
          }),
        });
      } else {
        await route.fulfill({ status: 404, contentType: "application/json", body: JSON.stringify({ error: "not_found" }) });
      }
      return;
    }

    if (url.includes("/api/user/knowledge-items") && method === "GET") {
      const requestUrl = new URL(url);
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(filterItems(items, requestUrl.searchParams)),
      });
      return;
    }

    if (url.endsWith("/api/user/workspace-context-groups") && method === "POST") {
      writes.push({ method, url, body: route.request().postDataJSON() });
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ id: NEW_FACT_GROUP_ID }),
      });
      return;
    }

    if (url.includes(`/workspace-context-groups/${NEW_FACT_GROUP_ID}/entries`) && method === "POST") {
      writes.push({ method, url, body: route.request().postDataJSON() });
      items = [
        ...items,
        {
          itemType: "fact",
          entryId: NEW_FACT_ENTRY_ID,
          groupId: NEW_FACT_GROUP_ID,
          groupName: "Halal Notes",
          singleton: true,
          groupItemCount: 1,
          name: "Halal Notes",
          body: "Halal-certified supplier.",
          updatedAt: new Date().toISOString(),
        },
      ];
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ entry: { id: NEW_FACT_ENTRY_ID, sort_order: 0, title: "Halal Notes", body_text: "Halal-certified supplier." } }),
      });
      return;
    }

    if (
      url.includes(`/workspace-context-groups/${FACT_GROUP_ID}/entries/${FACT_ENTRY_ID}`) &&
      method === "PATCH"
    ) {
      writes.push({ method, url, body: route.request().postDataJSON() });
      const body = route.request().postDataJSON() as { title?: string; bodyText?: string };
      items = items.map((item) =>
        item.itemType === "fact" && item.entryId === FACT_ENTRY_ID
          ? { ...item, name: body.title ?? item.name, body: body.bodyText ?? item.body }
          : item,
      );
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
      return;
    }

    await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });

  return { writes };
}

test.describe("Knowledge page", () => {
  // Happy path: tiles render from the server page, and search filters via the backend
  // (the mock only returns matching items, so a non-matching tile must disappear).
  test("renders tiles and searches through the backend", async ({ page }) => {
    await seedSession(page);
    await mockKnowledgeApis(page);
    await page.goto(`/${WORKSPACE_ID}/knowledge`);

    await expect(page.getByRole("button", { name: /Operating Hours/ })).toBeVisible();
    await expect(page.getByRole("button", { name: /price-list-summary\.csv/ })).toBeVisible();
    await expect(page.getByText("Used by Support Bot").first()).toBeVisible();
    // Sendable files carry the solid primary icon tile; facts and references stay light.
    await expect(
      page.getByRole("button", { name: /price-list-summary\.csv/ }).locator("span.bg-primary"),
    ).toHaveCount(1);
    await expect(
      page.getByRole("button", { name: /Operating Hours/ }).locator("span.bg-primary"),
    ).toHaveCount(0);

    await page.getByLabel("Search knowledge items").fill("price");
    await expect(page.getByRole("button", { name: /Operating Hours/ })).toBeHidden();
    await expect(page.getByRole("button", { name: /price-list-summary\.csv/ })).toBeVisible();

    // "Can be sent" keeps only upload files; the fact drops out.
    await page.getByLabel("Search knowledge items").fill("");
    await page.getByRole("button", { name: "Can be sent" }).click();
    await expect(page.getByRole("button", { name: /Operating Hours/ })).toBeHidden();
    await expect(page.getByRole("button", { name: /price-list-summary\.csv/ })).toBeVisible();
  });

  // Critical behaviour: tiles open an edit dialog whose Save only enables after a change.
  test("edits a fact from its tile and saves the change", async ({ page }) => {
    await seedSession(page);
    const { writes } = await mockKnowledgeApis(page);
    await page.goto(`/${WORKSPACE_ID}/knowledge`);

    await page.getByRole("button", { name: /Operating Hours/ }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Name")).toHaveValue("Operating Hours");
    await expect(dialog.getByRole("button", { name: "Save" })).toBeDisabled();

    await dialog.getByLabel("Fact").fill("Open Tuesday to Sunday, 9am–9pm.");
    await dialog.getByRole("button", { name: "Save" }).click();

    await expect(dialog).toBeHidden();
    expect(
      writes.some(
        (write) =>
          write.method === "PATCH" &&
          write.url.includes(`/workspace-context-groups/${FACT_GROUP_ID}/entries/${FACT_ENTRY_ID}`) &&
          (write.body as { bodyText?: string }).bodyText === "Open Tuesday to Sunday, 9am–9pm.",
      ),
    ).toBe(true);
  });

  // Critical behaviour: a citation chip's ?item= deep link opens the cited fact's
  // edit dialog even when the fact is not on the currently fetched page.
  test("opens the cited fact from a ?item= deep link even when it is off-page", async ({ page }) => {
    await seedSession(page);
    await mockKnowledgeApis(page, { factHiddenFromPage: true });
    await page.goto(`/${WORKSPACE_ID}/knowledge?item=${FACT_ENTRY_ID}`);

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel("Name")).toHaveValue("Operating Hours");
    await expect(dialog.getByLabel("Fact")).toHaveValue(/Open Tuesday to Sunday/);
    await expect(dialog.getByRole("button", { name: "Save" })).toBeDisabled();
  });

  // Critical behaviour: adding a fact creates its container group + entry and the tile appears.
  test("adds a fact and shows it as a tile", async ({ page }) => {
    await seedSession(page);
    const { writes } = await mockKnowledgeApis(page);
    await page.goto(`/${WORKSPACE_ID}/knowledge`);

    await page.getByRole("button", { name: "Add fact" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Name").fill("Halal Notes");
    await dialog.getByLabel("Fact").fill("Halal-certified supplier.");
    await dialog.getByRole("button", { name: "Save fact" }).click();

    await expect(page.getByRole("button", { name: /Halal Notes/ })).toBeVisible();
    expect(
      writes.some(
        (write) =>
          write.method === "POST" &&
          write.url.endsWith("/api/user/workspace-context-groups") &&
          (write.body as { name?: string }).name === "Halal Notes",
      ),
    ).toBe(true);
    expect(
      writes.some(
        (write) =>
          write.method === "POST" && write.url.includes(`/workspace-context-groups/${NEW_FACT_GROUP_ID}/entries`),
      ),
    ).toBe(true);
  });
});
