import type {
  AgentDetailResponse,
  AgentsListResponse,
  ContactDetailResponse,
  ContactsListResponse,
  ConversationDetailResponse,
  ConversationsListResponse,
  KnowledgeItemResponse,
  KnowledgeItemType,
  KnowledgeListResponse,
  OkResponse,
  TextKnowledgeItemType,
  WhoamiResponse,
} from "./types.js";

export type QueryValue = string | number | boolean | undefined;

export type SenqoClientOptions = {
  baseUrl: string;
  apiKey: string;
  fetchImpl?: typeof fetch;
};

/** Error raised for any non-2xx response or transport failure from the Senqo public API. */
export class SenqoApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly detail: string | undefined;

  constructor(code: string, status: number, message: string, detail?: string) {
    super(message);
    this.name = "SenqoApiError";
    this.code = code;
    this.status = status;
    this.detail = detail;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** API surface the tool handlers depend on; SenqoClient is the real implementation. */
export interface SenqoApi {
  whoami(): Promise<WhoamiResponse>;
  searchKnowledge(input: {
    query?: string;
    type?: KnowledgeItemType;
    page?: number;
    pageSize?: number;
  }): Promise<KnowledgeListResponse>;
  getKnowledgeItem(id: string): Promise<KnowledgeItemResponse>;
  createKnowledgeItem(input: {
    type: TextKnowledgeItemType;
    title: string;
    body: string;
  }): Promise<KnowledgeItemResponse>;
  updateKnowledgeItem(
    id: string,
    input: { title?: string; body?: string },
  ): Promise<KnowledgeItemResponse>;
  deleteKnowledgeItem(id: string): Promise<OkResponse>;
  listAgents(): Promise<AgentsListResponse>;
  getAgent(id: string): Promise<AgentDetailResponse>;
  searchContacts(input: {
    query?: string;
    page?: number;
    pageSize?: number;
    testOnly?: boolean;
  }): Promise<ContactsListResponse>;
  getContact(id: string): Promise<ContactDetailResponse>;
  listConversations(input: {
    query?: string;
    limit?: number;
    offset?: number;
  }): Promise<ConversationsListResponse>;
  getConversation(id: string, messagesLimit?: number): Promise<ConversationDetailResponse>;
}

export class SenqoClient implements SenqoApi {
  private readonly baseUrl: string;
  private readonly apiKey: string;
  private readonly fetchImpl: typeof fetch;

  constructor(options: SenqoClientOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, "");
    this.apiKey = options.apiKey;
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  private async request<T>(
    method: string,
    path: string,
    options: { query?: Record<string, QueryValue>; body?: unknown } = {},
  ): Promise<T> {
    const url = new URL(`${this.baseUrl}${path}`);
    if (options.query) {
      for (const [key, value] of Object.entries(options.query)) {
        if (value === undefined || value === "" || value === null) continue;
        url.searchParams.set(key, String(value));
      }
    }

    const headers: Record<string, string> = {
      "x-api-key": this.apiKey,
      accept: "application/json",
    };
    let body: string | undefined;
    if (options.body !== undefined) {
      headers["content-type"] = "application/json";
      body = JSON.stringify(options.body);
    }

    let response: Response;
    try {
      response = await this.fetchImpl(url.toString(), { method, headers, body });
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      throw new SenqoApiError(
        "network_error",
        0,
        `Could not reach the Senqo server at ${this.baseUrl}. Check SENQO_BASE_URL and that the server is running.`,
        detail,
      );
    }

    const text = await response.text();
    let payload: unknown = null;
    if (text.length > 0) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = null;
      }
    }

    if (!response.ok) {
      const record = isRecord(payload) ? payload : {};
      const code = typeof record.error === "string" ? record.error : "http_error";
      const serverMessage = typeof record.message === "string" ? record.message : undefined;
      throw new SenqoApiError(
        code,
        response.status,
        serverMessage ?? `Request failed with HTTP ${response.status} (${code}).`,
        `HTTP ${response.status} ${code}`,
      );
    }

    if (!isRecord(payload) || payload.ok !== true) {
      throw new SenqoApiError(
        "invalid_response",
        response.status,
        "The Senqo server returned an unexpected response.",
        `HTTP ${response.status} body=${text.slice(0, 200)}`,
      );
    }
    return payload as T;
  }

  whoami(): Promise<WhoamiResponse> {
    return this.request("GET", "/api/public/whoami");
  }

  searchKnowledge(input: {
    query?: string;
    type?: KnowledgeItemType;
    page?: number;
    pageSize?: number;
  }): Promise<KnowledgeListResponse> {
    return this.request("GET", "/api/public/knowledge", {
      query: {
        search: input.query,
        type: input.type,
        page: input.page,
        pageSize: input.pageSize,
      },
    });
  }

  getKnowledgeItem(id: string): Promise<KnowledgeItemResponse> {
    return this.request("GET", `/api/public/knowledge/${encodeURIComponent(id)}`);
  }

  createKnowledgeItem(input: {
    type: TextKnowledgeItemType;
    title: string;
    body: string;
  }): Promise<KnowledgeItemResponse> {
    return this.request("POST", "/api/public/knowledge", { body: input });
  }

  updateKnowledgeItem(
    id: string,
    input: { title?: string; body?: string },
  ): Promise<KnowledgeItemResponse> {
    return this.request("PATCH", `/api/public/knowledge/${encodeURIComponent(id)}`, {
      body: input,
    });
  }

  deleteKnowledgeItem(id: string): Promise<OkResponse> {
    return this.request("DELETE", `/api/public/knowledge/${encodeURIComponent(id)}`);
  }

  listAgents(): Promise<AgentsListResponse> {
    return this.request("GET", "/api/public/agents");
  }

  getAgent(id: string): Promise<AgentDetailResponse> {
    return this.request("GET", `/api/public/agents/${encodeURIComponent(id)}`);
  }

  searchContacts(input: {
    query?: string;
    page?: number;
    pageSize?: number;
    testOnly?: boolean;
  }): Promise<ContactsListResponse> {
    return this.request("GET", "/api/public/contacts", {
      query: {
        search: input.query,
        page: input.page,
        pageSize: input.pageSize,
        testOnly: input.testOnly === undefined ? undefined : input.testOnly ? "1" : "0",
      },
    });
  }

  getContact(id: string): Promise<ContactDetailResponse> {
    return this.request("GET", `/api/public/contacts/${encodeURIComponent(id)}`);
  }

  listConversations(input: {
    query?: string;
    limit?: number;
    offset?: number;
  }): Promise<ConversationsListResponse> {
    return this.request("GET", "/api/public/conversations", {
      query: { q: input.query, limit: input.limit, offset: input.offset },
    });
  }

  getConversation(id: string, messagesLimit?: number): Promise<ConversationDetailResponse> {
    return this.request("GET", `/api/public/conversations/${encodeURIComponent(id)}`, {
      query: { messagesLimit },
    });
  }
}
