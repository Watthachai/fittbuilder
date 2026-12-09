import { createModuleProject } from "@/lib/systems-server";
import { answerError, field, teamOrRefuse } from "@/lib/systems-route";

/** POST { name } — a new project made as the system's next module (team only). */
export async function POST(request: Request, ctx: RouteContext<"/api/systems/[id]/modules/new">) {
  const team = await teamOrRefuse();
  if (team instanceof Response) return team;
  const { id } = await ctx.params;
  try {
    const made = await createModuleProject(id, await field(request, "name"), team.id);
    return Response.json(made, { status: 201 });
  } catch (e) {
    return answerError(e);
  }
}
