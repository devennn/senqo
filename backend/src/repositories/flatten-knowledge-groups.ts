import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "../db/index.js";
import {
  agentAssets,
  agentConfigs,
  workspaceAssetGroups,
  workspaceContextEntries,
  workspaceContextGroups,
} from "../db/schema/index.js";

const scope = "KnowledgeGroupsFlattener";

/** Arbitrary but stable lock id so concurrent backend instances do not race the flatten. */
const FLATTEN_ADVISORY_LOCK_KEY = 821_473_001;

const CONTEXT_GROUP_NAME_MAX_LEN = 120;
const ASSET_GROUP_NAME_MAX_LEN = 120;

type AttachKind = "context" | "asset";

function contextGroupName(title: string): string {
  const trimmed = title.trim();
  return (trimmed.length > 0 ? trimmed : "Untitled fact").slice(0, CONTEXT_GROUP_NAME_MAX_LEN);
}

function assetGroupName(fileName: string): string {
  const trimmed = fileName.trim();
  return (trimmed.length > 0 ? trimmed : "Untitled file").slice(0, ASSET_GROUP_NAME_MAX_LEN);
}

/**
 * Removes the last visible trace of knowledge groups: legacy multi-item groups
 * (pre-redesign groups and Import docs bundles) are split into one singleton group
 * per item, agent attach arrays are remapped from the bundle id to the new item
 * group ids, and the emptied bundle is deleted. Idempotent — groups that already
 * hold a single item are left alone, so steady-state runs are no-ops.
 *
 * Runs at backend startup under an advisory lock. Facts and assets only; response
 * templates and handoff topics keep their groups by design.
 */
export async function flattenLegacyKnowledgeGroups(): Promise<{
  splitGroups: number;
  remappedAgents: number;
}> {
  await db.execute(sql`select pg_advisory_lock(${FLATTEN_ADVISORY_LOCK_KEY})`);
  let splitGroups = 0;
  let remappedAgents = 0;
  try {
    const multiContextGroups = await db
      .select({ id: workspaceContextGroups.id, workspaceId: workspaceContextGroups.workspaceId })
      .from(workspaceContextGroups)
      .leftJoin(workspaceContextEntries, eq(workspaceContextEntries.groupId, workspaceContextGroups.id))
      .groupBy(workspaceContextGroups.id, workspaceContextGroups.workspaceId)
      .having(sql`count(${workspaceContextEntries.id}) > 1`);

    for (const group of multiContextGroups) {
      const remap = await flattenContextGroup(group.workspaceId, group.id);
      remappedAgents += remap;
      splitGroups += 1;
    }

    const multiAssetGroups = await db
      .select({ id: workspaceAssetGroups.id, workspaceId: workspaceAssetGroups.workspaceId })
      .from(workspaceAssetGroups)
      .leftJoin(agentAssets, eq(agentAssets.groupId, workspaceAssetGroups.id))
      .groupBy(workspaceAssetGroups.id, workspaceAssetGroups.workspaceId)
      .having(sql`count(${agentAssets.id}) > 1`);

    for (const group of multiAssetGroups) {
      const remap = await flattenAssetGroup(group.workspaceId, group.id);
      remappedAgents += remap;
      splitGroups += 1;
    }

    console.info(
      `[${scope}/flattenLegacyKnowledgeGroups] Success: splitGroups=${splitGroups} remappedAgents=${remappedAgents}`,
    );
    return { splitGroups, remappedAgents };
  } catch (error) {
    console.error(`[${scope}/flattenLegacyKnowledgeGroups] Unexpected error: ${String(error)}`);
    return { splitGroups, remappedAgents };
  } finally {
    await db.execute(sql`select pg_advisory_unlock(${FLATTEN_ADVISORY_LOCK_KEY})`);
  }
}

/** Moves each entry into its own named group and returns the new group ids. */
async function flattenContextGroup(workspaceId: string, groupId: string): Promise<number> {
  const entries = await db
    .select({ id: workspaceContextEntries.id, title: workspaceContextEntries.title })
    .from(workspaceContextEntries)
    .where(eq(workspaceContextEntries.groupId, groupId));

  if (entries.length === 0) {
    await db.delete(workspaceContextGroups).where(eq(workspaceContextGroups.id, groupId));
    return 0;
  }

  const newGroupIds: string[] = [];
  for (const entry of entries) {
    const [created] = await db
      .insert(workspaceContextGroups)
      .values({ workspaceId, name: contextGroupName(entry.title) })
      .returning({ id: workspaceContextGroups.id });
    if (!created) continue;
    newGroupIds.push(created.id);
    await db
      .update(workspaceContextEntries)
      .set({ groupId: created.id })
      .where(eq(workspaceContextEntries.id, entry.id));
  }

  if (newGroupIds.length === 0) return 0;
  const remapped = await remapAgentAttachment(workspaceId, "context", groupId, newGroupIds);
  await db.delete(workspaceContextGroups).where(eq(workspaceContextGroups.id, groupId));
  return remapped;
}

/** Moves each asset into its own named group and returns the new group ids. */
async function flattenAssetGroup(workspaceId: string, groupId: string): Promise<number> {
  const assets = await db
    .select({ id: agentAssets.id, fileName: agentAssets.fileName })
    .from(agentAssets)
    .where(eq(agentAssets.groupId, groupId));

  if (assets.length === 0) {
    await db.delete(workspaceAssetGroups).where(eq(workspaceAssetGroups.id, groupId));
    return 0;
  }

  const newGroupIds: string[] = [];
  for (const asset of assets) {
    const [created] = await db
      .insert(workspaceAssetGroups)
      .values({ workspaceId, name: assetGroupName(asset.fileName) })
      .returning({ id: workspaceAssetGroups.id });
    if (!created) continue;
    newGroupIds.push(created.id);
    await db
      .update(agentAssets)
      .set({ groupId: created.id })
      .where(eq(agentAssets.id, asset.id));
  }

  if (newGroupIds.length === 0) return 0;
  const remapped = await remapAgentAttachment(workspaceId, "asset", groupId, newGroupIds);
  await db.delete(workspaceAssetGroups).where(eq(workspaceAssetGroups.id, groupId));
  return remapped;
}

/** Replaces the bundle id with the new per-item group ids in every agent's attach list. */
async function remapAgentAttachment(
  workspaceId: string,
  kind: AttachKind,
  oldGroupId: string,
  newGroupIds: string[],
): Promise<number> {
  const { listAgentConfigs } = await import("./agent.js");
  const agents = await listAgentConfigs(workspaceId);
  let remapped = 0;

  for (const agent of agents) {
    const current = kind === "context" ? agent.context_groups : agent.asset_groups;
    const attached = Array.isArray(current) ? current : [];
    if (!attached.includes(oldGroupId)) continue;

    const next = [...new Set(attached.flatMap((id) => (id === oldGroupId ? newGroupIds : [id])))];
    try {
      await db
        .update(agentConfigs)
        .set(kind === "context" ? { contextGroups: next } : { assetGroups: next })
        .where(
          and(
            eq(agentConfigs.id, agent.id),
            eq(agentConfigs.workspaceId, workspaceId),
            isNull(agentConfigs.archivedAt),
          ),
        );
      remapped += 1;
    } catch (error) {
      console.error(`[${scope}/remapAgentAttachment] Failed query: ${String(error)}`);
    }
  }

  console.info(
    `[${scope}/remapAgentAttachment] Success: workspaceId=${workspaceId} kind=${kind} oldGroupId=${oldGroupId}`,
  );
  return remapped;
}
