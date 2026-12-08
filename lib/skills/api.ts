import { z } from "zod";

/**
 * A real API a demo may call (spec docs/superpowers/specs/2026-12-08-template-api-design.md).
 *
 * One shape, written in three places — the admin template form, the workspace
 * specialist screen, and the studio chat's <api> directive — and read by three:
 * the relay (which addresses it may reach), the client we write into the demo,
 * and the build rules. The key is one of the headers and ends up in the demo's
 * code: the owner chose that over a key store.
 */

export const API_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
export type ApiMethod = (typeof API_METHODS)[number];

export const MAX_CONNECTIONS = 5;

const httpUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => {
    try {
      const u = new URL(v);
      return (u.protocol === "https:" || u.protocol === "http:") && !u.username && !u.password;
    } catch {
      return false;
    }
  }, "ที่อยู่ API ต้องขึ้นต้นด้วย http:// หรือ https://");

export const apiEndpointSchema = z.object({
  method: z.enum(API_METHODS),
  path: z.string().trim().min(1).max(300),
  description: z.string().max(1_000),
  sample: z.string().max(20_000).optional(),
});
export type ApiEndpoint = z.infer<typeof apiEndpointSchema>;

export const apiConnectionSchema = z.object({
  id: z.string().regex(/^[a-z][a-z0-9-]{0,23}$/, "ชื่อเรียกในโค้ดใช้ a-z 0-9 และ - ขึ้นต้นด้วยตัวอักษร"),
  name: z.string().trim().min(1).max(80),
  baseUrl: httpUrl,
  headers: z
    .array(z.object({ name: z.string().trim().regex(/^[A-Za-z0-9-]{1,60}$/, "ชื่อ header ไม่ถูกต้อง"), value: z.string().max(2_000) }))
    .max(10),
  endpoints: z.array(apiEndpointSchema).max(30),
});
export type ApiConnection = z.infer<typeof apiConnectionSchema>;

export const apiConnectionsSchema = z
  .array(apiConnectionSchema)
  .max(MAX_CONNECTIONS, `เชื่อม API ได้สูงสุด ${MAX_CONNECTIONS} ตัว`)
  .refine((list) => new Set(list.map((c) => c.id)).size === list.length, "ชื่อเรียกในโค้ดซ้ำกัน");

/** Stored JSON → connections, or none. A row written before this existed holds null. */
export function parseConnections(raw: unknown): ApiConnection[] | undefined {
  if (raw == null) return undefined;
  const parsed = apiConnectionsSchema.safeParse(raw);
  return parsed.success ? parsed.data : undefined;
}

/** What a project calls: its template's connections, then its own — the project's wins on the same id. */
export function effectiveApis(
  template: ApiConnection[] | undefined,
  project: ApiConnection[] | undefined
): ApiConnection[] {
  const out = new Map<string, ApiConnection>();
  for (const c of template ?? []) out.set(c.id, c);
  for (const c of project ?? []) out.set(c.id, c);
  return [...out.values()];
}

/**
 * The connection a URL belongs to, or null.
 *
 * Compared on the parsed, normalised URL — never as text: the text
 * "https://api.example.com.evil.com" starts with "https://api.example.com", and
 * "/v1/../admin" starts with "/v1/". Same scheme, host and port; the path is the
 * base path itself or below it at a "/" boundary.
 */
export function connectionFor(apis: ApiConnection[], url: string): ApiConnection | null {
  let target: URL;
  try {
    target = new URL(url);
  } catch {
    return null;
  }
  for (const c of apis) {
    const base = new URL(c.baseUrl);
    if (base.origin !== target.origin) continue;
    const root = base.pathname.replace(/\/+$/, "");
    if (target.pathname === root || target.pathname.startsWith(`${root}/`)) return c;
  }
  return null;
}

/** What the model asked for in its reply: add (or replace by id) a connection, or remove one. */
export type ApiDirective = { kind: "add"; json: string } | { kind: "remove"; id: string };

/**
 * Apply the turn's <api> directives to the project's own connections.
 * Never throws: a directive that is not valid changes nothing and says why, in
 * the reply the person reads.
 */
export function applyApiDirectives(
  current: ApiConnection[],
  directives: ApiDirective[]
): { apis: ApiConnection[]; notes: string[] } {
  let apis = [...current];
  const notes: string[] = [];
  for (const d of directives) {
    if (d.kind === "remove") {
      if (apis.some((c) => c.id === d.id)) {
        apis = apis.filter((c) => c.id !== d.id);
        notes.push(`ลบการเชื่อม API "${d.id}" แล้ว`);
      }
      continue;
    }
    let raw: unknown;
    try {
      raw = JSON.parse(d.json);
    } catch {
      notes.push("ไม่ได้เพิ่ม API: ข้อมูลการเชื่อมไม่ใช่ JSON ที่อ่านได้");
      continue;
    }
    const parsed = apiConnectionSchema.safeParse(raw);
    if (!parsed.success) {
      notes.push(`ไม่ได้เพิ่ม API: ${parsed.error.issues[0]?.message ?? "ข้อมูลไม่ครบ"}`);
      continue;
    }
    const c = parsed.data;
    const replacing = apis.some((x) => x.id === c.id);
    if (!replacing && apis.length >= MAX_CONNECTIONS) {
      notes.push(`ไม่ได้เพิ่ม API "${c.id}": โปรเจกต์หนึ่งเชื่อม API ได้สูงสุด ${MAX_CONNECTIONS} ตัว`);
      continue;
    }
    apis = replacing ? apis.map((x) => (x.id === c.id ? c : x)) : [...apis, c];
    notes.push(`${replacing ? "แก้" : "เพิ่ม"}การเชื่อม API "${c.id}" (${c.endpoints.length} endpoint) แล้ว`);
  }
  return { apis, notes };
}

/**
 * Files other than src/api/client.ts that carry one of the connections' header
 * values — a key the model copied despite the rule. Values shorter than 8
 * characters are not keys ("json", "Bearer"). The reply names these files.
 */
export function keyLeaks(files: Record<string, string>, apis: ApiConnection[]): string[] {
  const secrets = apis.flatMap((c) => c.headers.map((h) => h.value.trim())).filter((v) => v.length >= 8);
  if (secrets.length === 0) return [];
  return Object.entries(files)
    .filter(([path, text]) => path !== "src/api/client.ts" && secrets.some((v) => text.includes(v)))
    .map(([path]) => path);
}
