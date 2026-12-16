import { randomUUID } from "node:crypto";
import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { eq, inArray, sql } from "drizzle-orm";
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
const { flattenLegacyKnowledgeGroups } = await import("./flatten-knowledge-groups.js");

const ownerId = randomUUID();
const workspaceId = randomUUID();
const bundleGroupId = randomUUID();
const soloGroupId = randomUUID();
const emptyGroupId = randomUUID();
const entryA = randomUUID();
const entryB = randomUUID();
const entrySolo = randomUUID();
const assetBundleGroupId = randomUUID();
const assetA = randomUUID();
const assetB = randomUUID();
const agentId = randomUUID();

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

describe.skipIf(!hasDb)("flattenLegacyKnowledgeGroups (real DB)", () => {
  beforeAll(async () => {
    await cleanup();

    await db.insert(users).values([
      { id: ownerId, email: `fk-${ownerId.slice(0, 8)}@example.com` },
    ]);
    await db.insert(workspaces).values({
      id: workspaceId,
      name: "Flatten Workspace",
      ownerUserId: ownerId,
    });

    // A legacy context bundle (2 entries), a solo group (left alone), and an empty group.
    await db.insert(workspaceContextGroups).values([
      { id: bundleGroupId, workspaceId, name: "Imported Bundle" },
      { id: soloGroupId, workspaceId, name: "Already Solo" },
      { id: emptyGroupId, workspaceId, name: "Empty Group" },
    ]);
    await db.insert(workspaceContextEntries).values([
      { id: entryA, groupId: bundleGroupId, title: "Entry A", body: "Body A", sortOrder: 0 },
      { id: entryB, groupId: bundleGroupId, title: "Entry B", body: "Body B", sortOrder: 1 },
      { id: entrySolo, groupId: soloGroupId, title: "Solo Entry", body: "Solo body", sortOrder: 0 },
    ]);

    // A legacy asset bundle (2 files).
    await db.insert(workspaceAssetGroups).values([
      { id: assetBundleGroupId, workspaceId, name: "Media Bundle" },
    ]);
    await db.insert(agentAssets).values([
      {
        id: assetA,
        workspaceId,
        groupId: assetBundleGroupId,
        kind: "file",
        source: "upload",
        fileName: "photo-a.png",
        mimeType: "image/png",
        description: "Photo A.",
        storagePath: `${workspaceId}/x/${assetA}/photo-a.png`,
        fileSizeBytes: 10,
        sortOrder: 0,
      },
      {
        id: assetB,
        workspaceId,
        groupId: assetBundleGroupId,
        kind: "file",
        source: "upload",
        fileName: "photo-b.png",
        mimeType: "image/png",
        description: "Photo B.",
        storagePath: `${workspaceId}/x/${assetB}/photo-b.png`,
        fileSizeBytes: 10,
        sortOrder: 1,
      },
    ]);

    // One agent attaches both bundles plus the solo group.
    await db.insert(agentConfigs).values({
      id: agentId,
      workspaceId,
      profileName: "Support",
      behavior: "Be helpful",
      tools: [],
      skills: [],
      responseTemplateGroups: [],
      handoffTopicGroups: [],
      contextGroups: [soloGroupId, bundleGroupId],
      assetGroups: [assetBundleGroupId],
      handoffNotifyUserIds: [],
      autoAssignConversationLabels: false,
    });
  });

  afterAll(async () => {
    await cleanup();
  });

  // The migration must split bundles into per-item groups, remap agent attach
  // arrays from the bundle id to the new item group ids, and drop the bundle.
  it("splits bundles into singleton groups and remaps agent attach lists", async () => {
    const result = await flattenLegacyKnowledgeGroups();

    expect(result.splitGroups).toBeGreaterThanOrEqual(2);

    const contextEntries = await db
      .select({ id: workspaceContextEntries.id, groupId: workspaceContextEntries.groupId })
      .from(workspaceContextEntries)
      .where(inArray(workspaceContextEntries.id, [entryA, entryB, entrySolo]));
    const entryById = new Map(contextEntries.map((entry) => [entry.id, entry]));
    const groupA = entryById.get(entryA)!.groupId;
    const groupB = entryById.get(entryB)!.groupId;
    expect(groupA).not.toBe(bundleGroupId);
    expect(groupB).not.toBe(bundleGroupId);
    expect(groupA).not.toBe(groupB);
    // The solo entry keeps its original group (idempotent for already-single groups).
    expect(entryById.get(entrySolo)!.groupId).toBe(soloGroupId);

    // New groups are named after their item; the bundle group is gone.
    const [groupARow] = await db
      .select({ name: workspaceContextGroups.name })
      .from(workspaceContextGroups)
      .where(eq(workspaceContextGroups.id, groupA));
    expect(groupARow?.name).toBe("Entry A");
    const bundleRows = await db
      .select({ id: workspaceContextGroups.id })
      .from(workspaceContextGroups)
      .where(eq(workspaceContextGroups.id, bundleGroupId));
    expect(bundleRows).toHaveLength(0);

    // Asset bundle split the same way; storage rows keep their storage paths.
    const [assetRow] = await db
      .select({ groupId: agentAssets.groupId })
      .from(agentAssets)
      .where(eq(agentAssets.id, assetA));
    expect(assetRow?.groupId).not.toBe(assetBundleGroupId);
    const assetBundleRows = await db
      .select({ id: workspaceAssetGroups.id })
      .from(workspaceAssetGroups)
      .where(eq(workspaceAssetGroups.id, assetBundleGroupId));
    expect(assetBundleRows).toHaveLength(0);

    // Agent attach arrays now reference the per-item groups.
    const [agent] = await db
      .select({ contextGroups: agentConfigs.contextGroups, assetGroups: agentConfigs.assetGroups })
      .from(agentConfigs)
      .where(eq(agentConfigs.id, agentId));
    expect(agent?.contextGroups).toContain(soloGroupId);
    expect(agent?.contextGroups).toContain(groupA);
    expect(agent?.contextGroups).toContain(groupB);
    expect(agent?.contextGroups).not.toContain(bundleGroupId);
    expect(agent?.assetGroups.length).toBe(2);
    expect(agent?.assetGroups).not.toContain(assetBundleGroupId);
  });

  // Idempotency: a second run finds no multi-item groups and changes nothing.
  it("is a no-op when every group already holds a single item", async () => {
    const result = await flattenLegacyKnowledgeGroups();
    expect(result.splitGroups).toBe(0);

    const agentEntryGroups = await db
      .select({ groupId: workspaceContextEntries.groupId })
      .from(workspaceContextEntries)
      .where(inArray(workspaceContextEntries.id, [entryA, entryB]));
    expect(agentEntryGroups).toHaveLength(2);
  });
});
