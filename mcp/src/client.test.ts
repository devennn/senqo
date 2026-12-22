import { describe, it, expect, vi } from "vitest";
import { SenqoApiError, SenqoClient } from "./client.js";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("SenqoClient", () => {
  // whoami sends the API key as x-api-key to /api/public/whoami and returns the parsed payload.
  it("calls whoami with the API key header", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse({
        ok: true,
        workspace: { id: "ws-1", name: "Acme" },
        key: { id: "key-1", label: "mcp", prefix: "sk_senqo_abc", expiresAt: null },
      }),
    );
    const client = new SenqoClient({
      baseUrl: "http://localhost:3001/",
      apiKey: "sk_senqo_test",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    const result = await client.whoami();

    expect(result.workspace.name).toBe("Acme");
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("http://localhost:3001/api/public/whoami");
    expect(init.method).toBe("GET");
    expect(init.headers["x-api-key"]).toBe("sk_senqo_test");
  });

  // Search serializes only provided query params, keeping the URL free of empty keys.
  it("builds search query params and skips undefined values", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(jsonResponse({ ok: true, items: [], total: 0, page: 2, pageSize: 5 }));
    const client = new SenqoClient({
      baseUrl: "http://localhost:3001",
      apiKey: "sk_senqo_test",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    await client.searchKnowledge({ query: "hours", type: "fact", page: 2, pageSize: 5 });

    const url = new URL(fetchImpl.mock.calls[0][0]);
    expect(url.pathname).toBe("/api/public/knowledge");
    expect(url.searchParams.get("search")).toBe("hours");
    expect(url.searchParams.get("type")).toBe("fact");
    expect(url.searchParams.get("page")).toBe("2");
    expect(url.searchParams.get("pageSize")).toBe("5");
  });

  // JSON error responses become SenqoApiError with the server's code/status so tool handlers can map them to guidance.
  it("throws SenqoApiError with the server error code on non-2xx", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(jsonResponse({ ok: false, error: "invalid_api_key" }, 401));
    const client = new SenqoClient({
      baseUrl: "http://localhost:3001",
      apiKey: "sk_senqo_bad",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    await expect(client.whoami()).rejects.toMatchObject({
      name: "SenqoApiError",
      code: "invalid_api_key",
      status: 401,
    });
  });

  // Validation messages returned by the server are kept as the error message for callers to display.
  it("keeps the server validation message on failed mutations", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse(
        { ok: false, error: "create_failed", message: "Title is too long (max 200 characters)." },
        400,
      ),
    );
    const client = new SenqoClient({
      baseUrl: "http://localhost:3001",
      apiKey: "sk_senqo_test",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    await expect(
      client.createKnowledgeItem({ type: "fact", title: "x".repeat(300), body: "y" }),
    ).rejects.toMatchObject({
      code: "create_failed",
      message: "Title is too long (max 200 characters).",
    });
  });

  // Network failures are wrapped as network_error with the base URL in the message so setup mistakes are obvious.
  it("wraps fetch failures as network_error mentioning the base URL", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error("connect ECONNREFUSED"));
    const client = new SenqoClient({
      baseUrl: "http://localhost:3001",
      apiKey: "sk_senqo_test",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    await expect(client.whoami()).rejects.toMatchObject({
      code: "network_error",
      status: 0,
    });
    await expect(client.whoami()).rejects.toThrow(/http:\/\/localhost:3001/);
  });

  // Non-JSON error responses still map to an http_error with the HTTP status instead of crashing on JSON.parse.
  it("handles non-JSON error responses", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("Bad Gateway", { status: 502 }));
    const client = new SenqoClient({
      baseUrl: "http://localhost:3001",
      apiKey: "sk_senqo_test",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    await expect(client.whoami()).rejects.toMatchObject({ code: "http_error", status: 502 });
  });

  // Ids are URL-encoded in path segments so special characters cannot escape the endpoint path.
  it("encodes ids in path segments", async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(jsonResponse({ ok: true, item: null }));
    const client = new SenqoClient({
      baseUrl: "http://localhost:3001",
      apiKey: "sk_senqo_test",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    await client.getKnowledgeItem("a/b");

    expect(fetchImpl.mock.calls[0][0]).toBe("http://localhost:3001/api/public/knowledge/a%2Fb");
  });

  // A 200 response without ok:true is rejected as invalid_response rather than treated as success.
  it("rejects malformed success payloads", async () => {
    const fetchImpl = vi.fn().mockImplementation(async () => jsonResponse({ hello: "world" }));
    const client = new SenqoClient({
      baseUrl: "http://localhost:3001",
      apiKey: "sk_senqo_test",
      fetchImpl: fetchImpl as unknown as typeof fetch,
    });

    await expect(client.whoami()).rejects.toBeInstanceOf(SenqoApiError);
    await expect(client.whoami()).rejects.toMatchObject({ code: "invalid_response" });
  });
});
