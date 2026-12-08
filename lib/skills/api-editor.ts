import { apiConnectionsSchema, type ApiConnection } from "./api";

/** A blank connection whose name in code no other one has: api, api-2, api-3… */
export function emptyConnection(existing: ApiConnection[]): ApiConnection {
  const taken = new Set(existing.map((c) => c.id));
  let id = "api";
  for (let n = 2; taken.has(id); n++) id = `api-${n}`;
  return { id, name: "", baseUrl: "https://", headers: [], endpoints: [] };
}

/** What stops these connections from being saved, in Thai and naming the connection — or null. */
export function connectionsProblem(list: ApiConnection[]): string | null {
  const parsed = apiConnectionsSchema.safeParse(list);
  if (parsed.success) return null;
  const issue = parsed.error.issues[0];
  const at = typeof issue?.path[0] === "number" ? list[issue.path[0]] : undefined;
  const who = at ? `API "${at.name || at.id}": ` : "";
  return `${who}${issue?.message ?? "ข้อมูลไม่ครบ"}`;
}
