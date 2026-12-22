export type CreateTaskApiExampleInput = {
  apiKey?: string;
  message?: string;
  senderPhone?: string;
  phoneNumber?: string;
  scheduleAt?: string;
  timezone?: string;
  fileUrl?: string;
};

function protocolForHostname(hostname: string): "http:" | "https:" {
  if (hostname === "localhost" || hostname.endsWith(".localhost")) {
    return "http:";
  }
  return "https:";
}

/** Resolves VITE_API_URL to a scheme+host[+port] origin, preserving non-default ports. */
function configuredPublicApiBaseUrl(): string | null {
  const raw = (import.meta.env as Record<string, string | undefined>).VITE_API_URL?.trim();
  if (!raw) {
    return null;
  }
  const candidate = raw.includes("://")
    ? raw
    : `${protocolForHostname((raw.split("/")[0] ?? "").split(":")[0]?.trim().toLowerCase() ?? "")}//${raw}`;
  try {
    const url = new URL(candidate);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * Base URL of the Senqo server as seen from the browser (VITE_API_URL origin or
 * the page's own origin). Includes the port when present.
 */
export function getPublicApiBaseUrl(): string {
  const configured = configuredPublicApiBaseUrl();
  if (configured) {
    return configured;
  }

  if (typeof window === "undefined") {
    return "https://localhost";
  }

  return window.location.origin;
}

export function getPublicTasksApiUrl(): string {
  return `${getPublicApiBaseUrl()}/api/tasks`;
}

function padTwo(value: number): string {
  return String(value).padStart(2, "0");
}

export function sampleScheduleAtLocal(): string {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(12, 0, 0, 0);
  return `${date.getFullYear()}-${padTwo(date.getMonth() + 1)}-${padTwo(date.getDate())}T12:00:00`;
}

export function sampleTimezone(): string {
  if (typeof Intl === "undefined") {
    return "UTC";
  }
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

export function buildCreateTaskRequestBody(
  input: CreateTaskApiExampleInput = {},
): Record<string, string> {
  const body: Record<string, string> = {
    message: input.message ?? "Hello from API",
    senderPhone: input.senderPhone ?? "+60123456789",
    phoneNumber: input.phoneNumber ?? "60198765432",
    scheduleType: "one_time",
    scheduleAt: input.scheduleAt ?? sampleScheduleAtLocal(),
    timezone: input.timezone ?? sampleTimezone(),
  };
  if (input.fileUrl) {
    body.fileUrl = input.fileUrl;
  }
  return body;
}

export function buildCreateTaskCurlExample(input: CreateTaskApiExampleInput = {}): string {
  const apiKey = input.apiKey?.trim() || "YOUR_WORKSPACE_API_KEY";
  const body = buildCreateTaskRequestBody(input);
  const payload = JSON.stringify(body, null, 2);

  return `curl --request POST \\
  --url ${getPublicTasksApiUrl()} \\
  --header 'x-api-key: ${apiKey}' \\
  --header 'content-type: application/json' \\
  --data '${payload}'`;
}
