import { linkProject } from "@/lib/systems-server";
import { answerError, bodyOf, kindIn, teamOrRefuse, text } from "@/lib/systems-route";

/** POST { projectId, kind? } — link an existing project of the workspace as the next module of a kind, B or C (team only). */
export async function POST(request: Request, ctx: RouteContext<"/api/systems/[id]/modules">) {
  const team = await teamOrRefuse();
  if (team instanceof Response) return team;
  const { id } = await ctx.params;
  try {
    const body = await bodyOf(request);
    const code = await linkProject(id, text(body, "projectId"), kindIn(body));
    return Response.json({ code }, { status: 201 });
  } catch (e) {
    return answerError(e);
  }
}
