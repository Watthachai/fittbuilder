import { createModuleProject } from "@/lib/systems-server";
import { answerError, bodyOf, kindIn, teamOrRefuse, text } from "@/lib/systems-route";

/** POST { name, kind? } — a new project made as the system's next module of a kind, B or C (team only). */
export async function POST(request: Request, ctx: RouteContext<"/api/systems/[id]/modules/new">) {
  const team = await teamOrRefuse();
  if (team instanceof Response) return team;
  const { id } = await ctx.params;
  try {
    const body = await bodyOf(request);
    const made = await createModuleProject(id, text(body, "name"), team.id, kindIn(body));
    return Response.json(made, { status: 201 });
  } catch (e) {
    return answerError(e);
  }
}
