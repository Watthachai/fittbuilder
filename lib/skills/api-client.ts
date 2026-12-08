import type { ApiConnection } from "./api";

/** Where the demo's API client lives — written by the generate route, never by the model. */
export const API_CLIENT_PATH = "src/api/client.ts";

/**
 * The source of a demo's src/api/client.ts: one `api()` that sends every call to
 * one of the project's connections through our relay.
 *
 * Written from the connections AS THEY ARE NOW, on every turn — a key changed in
 * the template reaches the demo on its next turn. The key is embedded (the
 * owner's choice; spec docs/superpowers/specs/2026-12-08-template-api-design.md).
 * Every value enters the source through JSON.stringify, so no key, header or
 * address can close a string or a comment early.
 */
export function apiClientSource(apis: ApiConnection[], at: { siteUrl: string; projectId: string }): string {
  const connections = Object.fromEntries(
    apis.map((c) => [
      c.id,
      { baseUrl: c.baseUrl.replace(/\/+$/, ""), headers: Object.fromEntries(c.headers.map((h) => [h.name, h.value])) },
    ])
  );
  const relay = `${at.siteUrl}/api/relay?p=${encodeURIComponent(at.projectId)}&url=`;
  const ids = apis.map((c) => JSON.stringify(c.id)).join(" | ") || "never";
  return `// เขียนโดย FITT Builder จากการเชื่อม API ของโปรเจกต์ — อย่าแก้ไฟล์นี้เอง ระบบเขียนใหม่ทุกครั้งที่สร้างหรือแก้เดโม
// กุญแจของ API อยู่ในไฟล์นี้ ใครเห็นโค้ดของเดโมก็เห็นกุญแจ ใช้กุญแจสำหรับเดโมเท่านั้น
// Every call goes through the FITT Builder relay, so an API without CORS headers still answers the preview.

const RELAY = ${JSON.stringify(relay)};

const CONNECTIONS = ${JSON.stringify(connections, null, 2)} as const;

export type ApiConnectionId = ${ids};
export type ApiMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

/**
 * Call one endpoint: api("erp", "/orders"), api("erp", "/orders", { method: "POST", body: { … } }).
 * Resolves to the parsed JSON (the text when it is not JSON, null when the answer is empty);
 * throws ApiError with the status and a Thai message when the API says no.
 */
export async function api<T = unknown>(
  connection: ApiConnectionId,
  path: string,
  init: { method?: ApiMethod; body?: unknown } = {}
): Promise<T> {
  const c = (CONNECTIONS as Record<string, { baseUrl: string; headers: Record<string, string> } | undefined>)[connection];
  if (!c) throw new ApiError(0, \`ไม่มีการเชื่อม API "\${connection}" ในโปรเจกต์นี้แล้ว\`);
  const url = c.baseUrl + (path.startsWith("/") ? path : "/" + path);
  const headers: Record<string, string> = { accept: "application/json", ...c.headers };
  let body: string | undefined;
  if (init.body !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(init.body);
  }
  let res: Response;
  try {
    res = await fetch(RELAY + encodeURIComponent(url), { method: init.method ?? "GET", headers, body });
  } catch {
    throw new ApiError(0, "เชื่อมต่อ API ไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองใหม่");
  }
  const text = await res.text();
  if (!res.ok) throw new ApiError(res.status, \`เรียก API ไม่สำเร็จ (สถานะ \${res.status})\${text ? ": " + text.slice(0, 200) : ""}\`);
  if (!text) return null as T;
  try {
    return JSON.parse(text) as T;
  } catch {
    return text as T;
  }
}
`;
}
