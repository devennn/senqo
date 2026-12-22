import { describe, it, expect } from "vitest";
import { loadConfig } from "./config.js";

describe("loadConfig", () => {
  // Missing both variables lists both names and points to the setup guidance, so the client shows an actionable error instead of a generic failure.
  it("throws with both missing variable names when nothing is set", () => {
    expect(() => loadConfig({})).toThrow(/SENQO_BASE_URL, SENQO_API_KEY/);
  });

  // Only the key is set → the error names the missing base URL so the user knows exactly what to add.
  it("names only the missing variable when the API key is set", () => {
    expect(() => loadConfig({ SENQO_API_KEY: "sk_senqo_test" })).toThrow(/SENQO_BASE_URL/);
  });

  // A malformed base URL fails fast with a URL hint instead of failing later inside fetch.
  it("rejects a malformed base URL", () => {
    expect(() =>
      loadConfig({ SENQO_BASE_URL: "not a url", SENQO_API_KEY: "sk_senqo_test" }),
    ).toThrow(/not a valid URL/);
  });

  // Non-http(s) protocols are refused so the MCP server only calls the HTTP API.
  it("rejects non-http protocols", () => {
    expect(() =>
      loadConfig({ SENQO_BASE_URL: "ftp://example.com", SENQO_API_KEY: "sk_senqo_test" }),
    ).toThrow(/http/);
  });

  // Trailing slashes are stripped and debug defaults off, so client URL joins stay predictable.
  it("normalizes the base URL and defaults debug off", () => {
    const config = loadConfig({
      SENQO_BASE_URL: "http://localhost:3001/",
      SENQO_API_KEY: "  sk_senqo_test  ",
    });
    expect(config).toEqual({
      baseUrl: "http://localhost:3001",
      apiKey: "sk_senqo_test",
      debug: false,
    });
  });

  // SENQO_DEBUG=true enables debug detail in tool errors for troubleshooting.
  it("enables debug when SENQO_DEBUG is true", () => {
    const config = loadConfig({
      SENQO_BASE_URL: "https://wa.acme.com",
      SENQO_API_KEY: "sk_senqo_test",
      SENQO_DEBUG: "true",
    });
    expect(config.debug).toBe(true);
  });
});
