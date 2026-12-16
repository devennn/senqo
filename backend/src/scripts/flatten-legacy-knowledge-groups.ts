import { loadRepoEnv } from "../lib/load-repo-env.js";

loadRepoEnv();

// One-time data reshape (idempotent, runs in the `migrate` deploy step after
// Drizzle migrations): legacy multi-item knowledge groups become per-item
// singleton groups so agent attach is item-based everywhere.
async function main(): Promise<void> {
  const { flattenLegacyKnowledgeGroups } = await import("../repositories/flatten-knowledge-groups.js");
  const result = await flattenLegacyKnowledgeGroups();
  process.stdout.write(
    `flattened_groups=${result.splitGroups} remapped_agents=${result.remappedAgents}\n`,
  );
}

main().catch((error: unknown) => {
  process.stderr.write(`${String(error)}\n`);
  process.exit(1);
});
