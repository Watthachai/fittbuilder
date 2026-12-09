import "server-only";
import { getAdminUser } from "./admin-server";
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

/** A JSON body's string field, or "" when it is missing. */
export async function field(request: Request, name: string): Promise<string> {
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const v = body[name];
  return typeof v === "string" ? v : "";
}
