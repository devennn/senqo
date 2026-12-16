import { randomUUID } from "node:crypto";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { eq, sql } from "drizzle-orm";
import { loadRepoDatabaseUrl } from "../lib/load-repo-env.js";
import { resolveIntegrationDatabaseUrl } from "../lib/integration-db-url.js";

loadRepoDatabaseUrl();
const databaseUrl = await resolveIntegrationDatabaseUrl();
if (databaseUrl) {
  process.env.DATABASE_URL = databaseUrl;
}

const { db } = await import("../db/index.js");
const {
  users,
  workspaces,
  agentConfigs,
  workspaceContextGroups,
  workspaceContextEntries,
  workspaceAssetGroups,
  agentAssets,
} = await import("../db/schema/index.js");
const { listWorkspaceKnowledgeItems } = await import("./knowledge-items.js");

const ownerId = randomUUID();
const workspaceId = randomUUID();
const sharedGroupId = randomUUID();
const soloGroupId = randomUUID();
const soloAssetGroupId = randomUUID();
const multiAssetGroupId = randomUUID();
const entrySharedA = randomUUID();
const entrySharedB = randomUUID();
const entrySolo = randomUUID();
const assetSolo = randomUUID();
const assetMultiA = randomUUID();
const assetMultiB = randomUUID();
const agentId = randomUUID();

const day = (daysAgo: number): Date => {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - daysAgo);
  return date;
};

async function dbAvailable(): Promise<boolean> {
  try {
    await db.execute(sql`select 1`);
    return true;
  } catch {
    return false;
  }
}

const hasDb = await dbAvailable();

async function cleanup(): Promise<void> {
  await db.delete(workspaces).where(eq(workspaces.id, workspaceId));
  await db.delete(users).where(eq(users.id, ownerId));
}

describe.skipIf(!hasDb)("listWorkspaceKnowledgeItems (real DB)", () => {
  beforeAll(async () => {
    await cleanup();

    await db.insert(users).values([
      { id: ownerId, email: `ki-${ownerId.slice(0, 8)}@example.com` },
    ]);
    await db.insert(workspaces).values({
      id: workspaceId,
      name: "Knowledge Items Workspace",
      ownerUserId: ownerId,
    });

    // A shared group (2 entries → both non-singleton) and a solo group (1 entry → singleton).
    await db.insert(workspaceContextGroups).values([
      { id: sharedGroupId, workspaceId, name: "Shared Group" },
      { id: soloGroupId, workspaceId, name: "Solo Fact" },
    ]);
    await db.insert(workspaceContextEntries).values([
      {
        id: entrySharedA,
        groupId: sharedGroupId,
        title: "Entry A",
        body: "Fresh shared fact",
        sortOrder: 0,
        updatedAt: day(1),
      },
      {
        id: entrySharedB,
        groupId: sharedGroupId,
        title: "Entry B",
        body: "Stale shared fact",
        sortOrder: 1,
        updatedAt: day(120),
      },
      {
        id: entrySolo,
        groupId: soloGroupId,
        title: "Solo Entry",
        body: "Solo body",
        sortOrder: 0,
        updatedAt: day(2),
      },
    ]);

    // A solo asset group (1 asset → singleton) and a multi-asset group.
    await db.insert(workspaceAssetGroups).values([
      { id: soloAssetGroupId, workspaceId, name: "price-list.xlsx" },
      { id: multiAssetGroupId, workspaceId, name: "Media Kit" },
    ]);
    await db.insert(agentAssets).values([
      {
        id: assetSolo,
        workspaceId,
        groupId: soloAssetGroupId,
        kind: "doc",
        source: "google_drive",
        fileName: "price-list.xlsx",
        mimeType: "text/csv",
        description: "Live price list.",
        driveFileId: "drive-1",
        fileSizeBytes: 0,
        sortOrder: 0,
        updatedAt: day(0),
      },
      {
        id: assetMultiA,
        workspaceId,
        groupId: multiAssetGroupId,
        kind: "file",
        source: "upload",
        fileName: "photo-a.png",
        mimeType: "image/png",
        description: "Photo A.",
        storagePath: `${workspaceId}/x/${assetMultiA}/photo-a.png`,
        fileSizeBytes: 10,
        sortOrder: 0,
        updatedAt: day(200),
      },
      {
        id: assetMultiB,
        workspaceId,
        groupId: multiAssetGroupId,
        kind: "file",
        source: "upload",
        fileName: "photo-b.png",
        mimeType: "image/png",
        description: "Photo B.",
        storagePath: `${workspaceId}/x/${assetMultiB}/photo-b.png`,
        fileSizeBytes: 10,
        sortOrder: 1,
        updatedAt: day(3),
      },
    ]);

    // One agent attaches the solo fact group, so that fact is "in use".
    await db.insert(agentConfigs).values({
      id: agentId,
      workspaceId,
      profileName: "Support",
      behavior: "Be helpful",
      tools: [],
      skills: [],
      responseTemplateGroups: [],
      handoffTopicGroups: [],
      contextGroups: [soloGroupId],
      assetGroups: [],
      handoffNotifyUserIds: [],
      autoAssignConversationLabels: false,
    });
  });

  afterAll(async () => {
    await cleanup();
  });

  // The flat Knowledge page needs every entry and asset as one item, with the
  // singleton flag deciding whether delete removes the whole group.
  it("flattens context entries and assets with correct singleton flags", async () => {
    const page = await listWorkspaceKnowledgeItems(workspaceId, {
      query: "",
      needsAttentionOnly: false,
      page: 1,
      pageSize: 35,
    });

    expect(page.total).toBe(6);
    const shared = page.items.find((item) => item.itemType === "fact" && item.entryId === entrySharedA);
    expect(shared).toMatchObject({
      itemType: "fact",
      groupId: sharedGroupId,
      groupName: "Shared Group",
      name: "Entry A",
      singleton: false,
    });
    const solo = page.items.find((item) => item.itemType === "fact" && item.entryId === entrySolo);
    expect(solo).toMatchObject({ groupName: "Solo Fact", singleton: true });

    const soloFile = page.items.find((item) => item.itemType === "file" && item.id === assetSolo);
    expect(soloFile).toMatchObject({
      groupId: soloAssetGroupId,
      kind: "doc",
      name: "price-list.xlsx",
      singleton: true,
    });
    const multiFile = page.items.find((item) => item.itemType === "file" && item.id === assetMultiA);
    expect(multiFile).toMatchObject({ groupId: multiAssetGroupId, kind: "file", singleton: false });
  });

  // Search must match names and content server-side; most recently updated first.
  it("filters by query and sorts by updatedAt descending", async () => {
    const page = await listWorkspaceKnowledgeItems(workspaceId, {
      query: "stale",
      needsAttentionOnly: false,
      page: 1,
      pageSize: 35,
    });

    expect(page.total).toBe(1);
    expect(page.items).toHaveLength(1);
    expect(page.items[0]).toMatchObject({ itemType: "fact", name: "Entry B" });
  });

  it("paginates across the merged, most-recent-first ordering", async () => {
    const pageOne = await listWorkspaceKnowledgeItems(workspaceId, {
      query: "",
      needsAttentionOnly: false,
      page: 1,
      pageSize: 2,
    });
    expect(pageOne.total).toBe(6);
    expect(pageOne.items).toHaveLength(2);
    // Newest item is the drive doc updated today.
    expect(pageOne.items[0]).toMatchObject({ itemType: "file", id: assetSolo });

    const pageTwo = await listWorkspaceKnowledgeItems(workspaceId, {
      query: "",
      needsAttentionOnly: false,
      page: 2,
      pageSize: 2,
    });
    expect(pageTwo.items).toHaveLength(2);
    const ids = pageTwo.items.map((item) => (item.itemType === "fact" ? item.entryId : item.id));
    expect(ids).not.toContain(assetSolo);
  });

  // Needs attention = stale (≥90d) or unattached; the agent attached the solo fact only.
  it("computes attention totals and filters the page by needsAttention", async () => {
    const unfiltered = await listWorkspaceKnowledgeItems(workspaceId, {
      query: "",
      needsAttentionOnly: false,
      page: 1,
      pageSize: 35,
    });
    expect(unfiltered.attentionTotal).toBe(5);

    const attentionPage = await listWorkspaceKnowledgeItems(workspaceId, {
      query: "",
      needsAttentionOnly: true,
      page: 1,
      pageSize: 35,
    });
    expect(attentionPage.total).toBe(5);
    const ids = attentionPage.items.map((item) => (item.itemType === "fact" ? item.entryId : item.id));
    expect(ids).not.toContain(entrySolo);
    expect(ids).toContain(entrySharedB);
    expect(ids).toContain(assetMultiA);
  });

  // "Can be sent" keeps only upload files (kind "file") — facts and references drop out.
  it("filters to sendable files when sendableOnly is set", async () => {
    const page = await listWorkspaceKnowledgeItems(workspaceId, {
      query: "",
      needsAttentionOnly: false,
      sendableOnly: true,
      page: 1,
      pageSize: 35,
    });

    expect(page.total).toBe(2);
    const kinds = page.items.map((item) => (item.itemType === "file" ? item.kind : "fact"));
    expect(kinds).toEqual(["file", "file"]);
    expect(page.attentionTotal).toBe(2);
  });

  // Empty workspaces must return an empty page, not throw.
  it("returns an empty page for a workspace without knowledge", async () => {
    const page = await listWorkspaceKnowledgeItems(randomUUID(), {
      query: "",
      needsAttentionOnly: false,
      page: 1,
      pageSize: 35,
    });
    expect(page.items).toEqual([]);
    expect(page.total).toBe(0);
    expect(page.attentionTotal).toBe(0);
  });
});
