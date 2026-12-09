import { unlinkProject } from "@/lib/systems-server";
import { answerError, teamOrRefuse } from "@/lib/systems-route";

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
