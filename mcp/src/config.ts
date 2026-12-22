export type SenqoConfig = {
  baseUrl: string;
  apiKey: string;
  debug: boolean;
};

/**
 * Reads the connection settings from the environment of the MCP client process.
 * Missing or malformed values fail fast with an actionable message so the client
 * shows a clear setup error instead of failing silently on the first tool call.
 */
export function loadConfig(env: Record<string, string | undefined> = process.env): SenqoConfig {
  const rawBaseUrl = (env.SENQO_BASE_URL ?? "").trim();
  const apiKey = (env.SENQO_API_KEY ?? "").trim();

  const missing: string[] = [];
  if (rawBaseUrl.length === 0) missing.push("SENQO_BASE_URL");
  if (apiKey.length === 0) missing.push("SENQO_API_KEY");
  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variable(s): ${missing.join(", ")}. ` +
        "Set SENQO_BASE_URL to your Senqo server URL (e.g. http://localhost:3001) " +
        "and SENQO_API_KEY to a workspace MCP key from Settings → MCP → MCP keys.",
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(rawBaseUrl);
  } catch {
    throw new Error(
      `SENQO_BASE_URL is not a valid URL: "${rawBaseUrl}". Use the server origin, e.g. http://localhost:3001.`,
    );
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("SENQO_BASE_URL must start with http:// or https://.");
  }

  const debug = env.SENQO_DEBUG === "1" || env.SENQO_DEBUG === "true";
  return {
    baseUrl: `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, ""),
    apiKey,
    debug,
  };
}
