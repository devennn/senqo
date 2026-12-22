import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { SenqoApiError, type SenqoApi } from "../client.js";

export type ToolContext = {
  client: SenqoApi;
  debug: boolean;
};

export function successResult(data: unknown): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 2) }] };
}

export function errorResult(message: string): CallToolResult {
  return { isError: true, content: [{ type: "text", text: message }] };
}

export function describeError(error: unknown): string {
  if (error instanceof SenqoApiError) {
    return `${error.code} (HTTP ${error.status})${error.detail ? `: ${error.detail}` : ""}`;
  }
  return error instanceof Error ? error.message : String(error);
}

/**
 * Maps API/transport failures to short, non-technical tool messages. Raw status
 * codes and details stay in the MCP server's stderr log and only appear in tool
 * output when SENQO_DEBUG=1.
 */
export function formatToolError(error: unknown, debug: boolean): string {
  if (!(error instanceof SenqoApiError)) {
    return "Unexpected error while calling the Senqo API. Check the MCP server logs for details.";
  }
  const suffix = debug && error.detail ? ` [${error.detail}]` : "";
  switch (error.code) {
    case "invalid_api_key":
      return "Authentication failed: SENQO_API_KEY was rejected. Check the MCP key in Settings → MCP → MCP keys and that it belongs to this Senqo server.";
    case "api_key_expired":
      return "Authentication failed: the MCP key has expired. Create a new key in Settings → MCP → MCP keys and update SENQO_API_KEY.";
    case "forbidden_host":
      return "The Senqo server rejected this request host. Make sure SENQO_BASE_URL uses a hostname allowed by the server's API_URL/FRONTEND_URL configuration.";
    case "network_error":
      return `${error.message}${suffix}`;
    case "rate_limit_exceeded":
      return "Rate limit exceeded. Wait a moment and try again.";
    case "not_found":
      return "Not found in this workspace. Check the id and try again.";
    case "workspace_not_found":
      return "The workspace for this MCP key no longer exists.";
    case "unsupported_type":
      return "That item type cannot be changed through this API (files and references are read-only for now).";
    case "invalid_payload":
      return "The request was rejected as invalid by the Senqo API.";
    case "create_failed":
    case "update_failed":
    case "delete_failed":
      return error.message !== error.code
        ? `${error.message}${suffix}`
        : `The Senqo API could not complete the operation (${error.code}).${suffix}`;
    default:
      return error.message !== error.code
        ? `${error.message}${suffix}`
        : `The Senqo API returned an error (${error.code}, HTTP ${error.status}).${suffix}`;
  }
}

/** Runs a tool handler, logging raw failure details to stderr and returning a short error to the client. */
export async function runTool(
  name: string,
  debug: boolean,
  handler: () => Promise<CallToolResult>,
): Promise<CallToolResult> {
  try {
    return await handler();
  } catch (error) {
    console.error(`[senqo-mcp] ${name} failed: ${describeError(error)}`);
    return errorResult(formatToolError(error, debug));
  }
}
