import { linkProject } from "@/lib/systems-server";
import { answerError, field, teamOrRefuse } from "@/lib/systems-route";

/** POST { projectId } — link an existing project of the workspace as the next module (team only). */
export async function POST(request: Request, ctx: RouteContext<"/api/systems/[id]/modules">) {
  const team = await teamOrRefuse();
  if (team instanceof Response) return team;
  const { id } = await ctx.params;
  try {
    const code = await linkProject(id, await field(request, "projectId"));
    return Response.json({ code }, { status: 201 });
  } catch (e) {
    return answerError(e);
  }
}
