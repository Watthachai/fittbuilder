import { createSystem } from "@/lib/systems-server";
import { answerError, teamOrRefuse } from "@/lib/systems-route";

/** POST { projectId, name } — the project becomes B-01 of a new system (team only). */
export async function POST(request: Request) {
  const team = await teamOrRefuse();
  if (team instanceof Response) return team;
  try {
    const body = (await request.json().catch(() => ({}))) as { projectId?: string; name?: string };
    const id = await createSystem(body.projectId ?? "", body.name ?? "", team.id);
    return Response.json({ id }, { status: 201 });
  } catch (e) {
    return answerError(e);
  }
}
