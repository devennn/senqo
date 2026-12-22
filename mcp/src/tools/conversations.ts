import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { runTool, successResult, type ToolContext } from "./shared.js";

export function registerConversationTools(server: McpServer, ctx: ToolContext): void {
  const { client, debug } = ctx;

  server.registerTool(
    "conversations_list",
    {
      title: "List conversations",
      description:
        "List or search recent conversations in the workspace, newest first. Use contact_get to find a specific contact's conversations.",
      inputSchema: z.object({
        query: z.string().optional().describe("Optional text to filter conversations."),
        limit: z.number().int().min(1).max(100).optional().describe("Page size, default 20."),
        offset: z.number().int().min(0).optional().describe("Offset for paging."),
      }),
    },
    async (args) =>
      runTool("conversations_list", debug, async () => {
        const result = await client.listConversations({
          query: args.query,
          limit: args.limit,
          offset: args.offset,
        });
        return successResult({
          conversations: result.conversations,
          hasMore: result.hasMore,
          total: result.total,
        });
      }),
  );

  server.registerTool(
    "conversation_get",
    {
      title: "Get conversation",
      description:
        "Get a conversation's header (contact, line, handling mode) and its latest messages in chronological order. " +
        "Messages show what was said to the contact by the AI (outgoing_sender_type ai_agent) or a person (human).",
      inputSchema: z.object({
        id: z.string().min(1).describe("Conversation id from contact_get or conversations_list."),
        messagesLimit: z
          .number()
          .int()
          .min(1)
          .max(100)
          .optional()
          .describe("Number of latest messages to return (max 100, default 50)."),
      }),
    },
    async (args) =>
      runTool("conversation_get", debug, async () => {
        const result = await client.getConversation(args.id, args.messagesLimit);
        return successResult({
          conversation: result.conversation,
          messages: result.messages,
          hasMoreOlderMessages: result.hasMoreOlderMessages,
        });
      }),
  );

  server.registerTool(
    "messages_get",
    {
      title: "Get conversation messages",
      description:
        "Get only the latest messages of a conversation (up to 100) when you do not need the conversation header.",
      inputSchema: z.object({
        conversationId: z.string().min(1).describe("Conversation id."),
        limit: z
          .number()
          .int()
          .min(1)
          .max(100)
          .optional()
          .describe("Number of latest messages (max 100, default 50)."),
      }),
    },
    async (args) =>
      runTool("messages_get", debug, async () => {
        const result = await client.getConversation(args.conversationId, args.limit);
        return successResult({
          conversationId: args.conversationId,
          messages: result.messages,
          hasMoreOlderMessages: result.hasMoreOlderMessages,
        });
      }),
  );
}
