import type { PublicTarget } from "./asset-check";
import { API_METHODS, connectionFor, type ApiConnection } from "./skills/api";

/**
 * Send a demo's API call to one of its project's connections, and hand the answer back.
 *
 * PUBLIC, like the media relay (/api/asset): the demo runs on *.webcontainer-api.io
 * and carries none of our cookies. What keeps it from being an open proxy:
 *  - it only reaches an address under a base URL the project's connections name
 *    (the template's, or one the project added from the studio chat);
 *  - `resolve` is the SSRF guard — a private or internal address is refused, and
 *    `send` dials the address that was checked, never the name again;
 *  - only the header names that connection declares travel on (with content-type
 *    and accept) — never cookies, never a referer;
 *  - what comes back is served sandboxed: our origin never runs an API's answer.
 *
 * The network and the database are behind `deps`, so the rules are tested alone.
 */

export interface SendInit {
  method: string;
  headers: Record<string, string>;
  body?: Uint8Array;
}

export type SendResult =
  | { status: number; contentType: string; body: Uint8Array }
  | { error: "unreachable" | "timeout" | "too-large" | "too-many-redirects" };

export interface RelayDeps {
  /** The project's effective connections; none for a project that does not exist. */
  apisFor(projectId: string): Promise<ApiConnection[]>;
  /** The validated public address for a URL, or null (private, unresolvable, not http(s)). */
  resolve(url: string): Promise<PublicTarget | null>;
  send(target: PublicTarget, init: SendInit): Promise<SendResult>;
}

export const MAX_REQUEST_BYTES = 1024 * 1024;

const SAFE = {
  "Access-Control-Allow-Origin": "*",
  "Cross-Origin-Resource-Policy": "cross-origin",
  "X-Content-Type-Options": "nosniff",
  "Content-Security-Policy": "sandbox; default-src 'none'",
};

const FAILURE: Record<Extract<SendResult, { error: string }>["error"], [number, string]> = {
  "too-large": [502, "ข้อมูลที่ API ตอบกลับใหญ่เกิน 5 MB"],
  timeout: [504, "API ไม่ตอบภายใน 15 วินาที"],
  unreachable: [502, "ติดต่อ API ไม่ได้"],
  "too-many-redirects": [502, "API ส่งต่อไปที่อื่นหลายทอดเกินไป"],
};

const say = (status: number, message: string) =>
  new Response(message, { status, headers: { ...SAFE, "Content-Type": "text/plain; charset=utf-8" } });

export async function relay(request: Request, deps: RelayDeps): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const projectId = params.get("p");
  const url = params.get("url");
  if (!projectId || !url) return say(400, "ต้องระบุโปรเจกต์และที่อยู่ API");

  const connection = connectionFor(await deps.apisFor(projectId), url);
  if (!connection) return say(403, "ที่อยู่นี้ไม่อยู่ในการเชื่อม API ของโปรเจกต์");
  const declared = connection.headers.map((h) => h.name.toLowerCase());

  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        ...SAFE,
        "Access-Control-Allow-Methods": API_METHODS.join(", "),
        "Access-Control-Allow-Headers": ["content-type", "accept", ...declared].join(", "),
        "Access-Control-Max-Age": "600",
      },
    });
  }
  if (!(API_METHODS as readonly string[]).includes(request.method)) return say(405, "ใช้วิธีเรียกนี้ไม่ได้");

  let body: Uint8Array | undefined;
  if (request.method !== "GET") {
    const bytes = await readCapped(request, MAX_REQUEST_BYTES);
    if (bytes === null) return say(413, "ข้อมูลที่ส่งใหญ่เกิน 1 MB");
    if (bytes.length > 0) body = bytes;
  }

  const target = await deps.resolve(url);
  if (!target) return say(400, "ที่อยู่ API นี้เข้าถึงไม่ได้ (ต้องเป็นที่อยู่สาธารณะ)");

  const headers: Record<string, string> = {};
  for (const name of ["content-type", "accept", ...declared]) {
    const value = request.headers.get(name);
    if (value !== null) headers[name] = value;
  }

  const answer = await deps.send(target, { method: request.method, headers, body });
  if ("error" in answer) {
    const [status, message] = FAILURE[answer.error];
    return say(status, message);
  }
  return new Response(answer.body.length ? new Uint8Array(answer.body) : null, {
    status: answer.status,
    headers: { ...SAFE, ...(answer.contentType ? { "Content-Type": answer.contentType } : {}) },
  });
}

/**
 * The request body, or null past `cap` — read chunk by chunk and abandoned the
 * moment it passes the cap, so a body that never ends cannot fill our memory
 * (arrayBuffer() would hold all of it first and only then let us look).
 */
export async function readCapped(request: Request, cap: number): Promise<Uint8Array | null> {
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > cap) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}
