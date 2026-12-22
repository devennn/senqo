import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { errorResult, runTool, successResult, type ToolContext } from "./shared.js";

export function registerKnowledgeTools(server: McpServer, ctx: ToolContext): void {
  const { client, debug } = ctx;

  server.registerTool(
    "knowledge_search",
    {
      title: "Search knowledge",
      description:
        "Search the workspace Knowledge library: facts, reply templates, handoff topics, and files/references. " +
        "Matches words in the title, body, and group name. Every item lists attachedAgents (agents that use it) " +
        "and needsAttention. Use for questions like 'what info do we give about X' or to locate an item to fix.",
      inputSchema: z.object({
        query: z
          .string()
          .optional()
          .describe("Words to find in titles and bodies. Omit to list recently updated items."),
        type: z
          .enum(["fact", "template", "handoff", "file"])
          .optional()
          .describe("Filter by item type."),
        page: z.number().int().min(1).optional().describe("Page number, default 1."),
        pageSize: z
          .number()
          .int()
          .min(1)
          .max(50)
          .optional()
          .describe("Items per page (max 50, default 20)."),
      }),
    },
    async (args) =>
      runTool("knowledge_search", debug, async () => {
        const result = await client.searchKnowledge({
          query: args.query,
          type: args.type,
          page: args.page,
          pageSize: args.pageSize,
        });
        return successResult({
          items: result.items,
          total: result.total,
          page: result.page,
          pageSize: result.pageSize,
        });
      }),
  );

  server.registerTool(
    "knowledge_get",
    {
      title: "Get knowledge item",
      description:
        "Get one knowledge item by id, including its full body and the agents it is attached to.",
      inputSchema: z.object({
        id: z.string().min(1).describe("Knowledge item id from knowledge_search or contact context."),
      }),
    },
    async (args) =>
      runTool("knowledge_get", debug, async () => {
        const result = await client.getKnowledgeItem(args.id);
        if (!result.item) return errorResult("Knowledge item not found in this workspace.");
        return successResult(result.item);
      }),
  );

  server.registerTool(
    "knowledge_save",
    {
      title: "Create or update knowledge item",
      description:
        "Create or update a knowledge item. Without `id`, creates a new item (requires `type`, `title`, `body`). " +
        "With `id`, updates the existing item's title and/or body in place (attachments are preserved). " +
        "Types: fact = workspace fact, template = canned reply question/answer, handoff = escalation topic. " +
        "When fixing wrong information, update the existing item instead of creating a duplicate.",
      inputSchema: z.object({
        id: z
          .string()
          .optional()
          .describe("Existing item id to update. Omit to create a new item."),
        type: z
          .enum(["fact", "template", "handoff"])
          .optional()
          .describe("Required when creating."),
        title: z
          .string()
          .optional()
          .describe("Fact name, template question, or handoff topic. Required when creating."),
        body: z
          .string()
          .optional()
          .describe("Fact text, template answer, or handoff description. Required when creating."),
      }),
    },
    async (args) =>
      runTool("knowledge_save", debug, async () => {
        if (args.id) {
          if (args.title === undefined && args.body === undefined) {
            return errorResult("Provide title and/or body when updating an existing item.");
          }
          const result = await client.updateKnowledgeItem(args.id, {
            title: args.title,
            body: args.body,
          });
          return successResult(result.item ?? { ok: true });
        }
        if (!args.type || !args.title || !args.body) {
          return errorResult(
            "To create an item, provide type, title and body. To update an existing item, provide id plus title and/or body.",
          );
        }
        const result = await client.createKnowledgeItem({
          type: args.type,
          title: args.title,
          body: args.body,
        });
        return successResult(result.item);
      }),
  );

  server.registerTool(
    "knowledge_delete",
    {
      title: "Delete knowledge item",
      description:
        "Permanently delete a knowledge item (fact, reply template, or handoff topic) by id. " +
        "Deleting also detaches it from agents that use it. Requires confirm: true — always confirm the exact item with the user first.",
      inputSchema: z.object({
        id: z.string().min(1).describe("Knowledge item id to delete."),
        confirm: z
          .boolean()
          .optional()
          .describe("Must be true to actually delete; ask the user first."),
      }),
    },
    async (args) =>
      runTool("knowledge_delete", debug, async () => {
        if (args.confirm !== true) {
          return errorResult(
            "Deletion not confirmed. Ask the user to confirm deleting this item, then call knowledge_delete again with confirm: true.",
          );
        }
        await client.deleteKnowledgeItem(args.id);
        return successResult({ deleted: true, id: args.id });
      }),
  );
}
