import "server-only";
import { getAdminUser } from "./admin-server";
import { kindOf, type ModuleKind } from "./systems";
import { SystemError } from "./systems-server";

/**
 * The shared edges of the system routes: who may change a system (the team,
 * as for sending to the Code Runner), and how a failure becomes an answer.
 */

/** The signed-in team member, or an answer refusing everyone else. */
export async function teamOrRefuse(): Promise<{ id: string } | Response> {
  const user = await getAdminUser();
  return user ? { id: user.id } : Response.json({ error: "จัดการระบบได้เฉพาะทีม FITT" }, { status: 403 });
}

export function answerError(e: unknown): Response {
  if (e instanceof SystemError) return Response.json({ error: e.message }, { status: e.status });
  console.error("[systems]", e);
  return Response.json({ error: "ทำรายการไม่สำเร็จ ลองอีกครั้ง" }, { status: 500 });
}

/** A request's JSON body, read once ({} when there is none). */
export async function bodyOf(request: Request): Promise<Record<string, unknown>> {
  return ((await request.json().catch(() => ({}))) ?? {}) as Record<string, unknown>;
}

/** A body's string field, or "" when it is missing. */
export function text(body: Record<string, unknown>, name: string): string {
  const v = body[name];
  return typeof v === "string" ? v : "";
}

/** The module kind a body asks for ("B" when none); anything else is refused. */
export function kindIn(body: Record<string, unknown>): ModuleKind {
  const kind = kindOf(body.kind);
  if (!kind) throw new SystemError(400, "ประเภทโมดูลไม่ถูกต้อง (ใช้ B หรือ C)");
  return kind;
}

/** A JSON body's string field, or "" when it is missing. */
export async function field(request: Request, name: string): Promise<string> {
  return text(await bodyOf(request), name);
}
