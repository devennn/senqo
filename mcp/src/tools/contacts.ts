import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runTool, successResult, type ToolContext } from "./shared.js";

export function registerContactTools(server: McpServer, ctx: ToolContext): void {
  const { client, debug } = ctx;

  server.registerTool(
    "contacts_search",
    {
      title: "Search contacts / leads",
      description:
        "Search contacts (leads) in the workspace by name or phone. Returns paginated rows with metadata and flags " +
        "(has_conversation, has_task). Use contact_get on a result id to see lead status and conversations.",
      inputSchema: z.object({
        query: z.string().optional().describe("Name or phone text to search. Omit to list recent contacts."),
        page: z.number().int().min(1).optional().describe("Page number, default 1."),
        pageSize: z
          .number()
          .int()
          .min(1)
          .max(50)
          .optional()
          .describe("Contacts per page (max 50, default 20)."),
        testOnly: z.boolean().optional().describe("Only test contacts when true."),
      }),
    },
    async (args) =>
      runTool("contacts_search", debug, async () => {
        const result = await client.searchContacts({
          query: args.query,
          page: args.page,
          pageSize: args.pageSize,
          testOnly: args.testOnly,
        });
        return successResult({
          contacts: result.contacts,
          total: result.total,
          page: result.page,
          pageSize: result.pageSize,
        });
      }),
  );

  server.registerTool(
    "contact_get",
    {
      title: "Get contact",
      description:
        "Get a contact's details, lead status/source (when a lead exists), and its conversations (ids for conversation_get).",
      inputSchema: z.object({
        id: z.string().min(1).describe("Contact id from contacts_search."),
      }),
    },
    async (args) =>
      runTool("contact_get", debug, async () => {
        const result = await client.getContact(args.id);
        return successResult(result.contact);
      }),
  );
}
