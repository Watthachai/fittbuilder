import { setCrnOwned, unlinkProject } from "@/lib/systems-server";
import { answerError, bodyOf, teamOrRefuse } from "@/lib/systems-route";

/** PATCH { crnOwned } — mark a module whose code lives at the Code Runner, so it is never sent from here (team only). */
export async function PATCH(request: Request, ctx: RouteContext<"/api/systems/[id]/modules/[projectId]">) {
  const team = await teamOrRefuse();
  if (team instanceof Response) return team;
  const { id, projectId } = await ctx.params;
  try {
    const body = await bodyOf(request);
    if (typeof body.crnOwned !== "boolean") return Response.json({ error: "ต้องระบุ crnOwned เป็น true หรือ false" }, { status: 400 });
    await setCrnOwned(id, projectId, body.crnOwned);
    return Response.json({ ok: true });
  } catch (e) {
    return answerError(e);
  }
}

/** DELETE — take a module out of its system (team only; never B-01 or a module already sent). */
export async function DELETE(_request: Request, ctx: RouteContext<"/api/systems/[id]/modules/[projectId]">) {
  const team = await teamOrRefuse();
  if (team instanceof Response) return team;
  const { id, projectId } = await ctx.params;
  try {
    await unlinkProject(id, projectId);
    return Response.json({ ok: true });
  } catch (e) {
    return answerError(e);
  }
}
