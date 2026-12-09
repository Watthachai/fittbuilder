import { createClient } from "@/lib/supabase/server";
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

/** GET ?orgId= — the systems of a workspace, for its members (id and name). */
export async function GET(request: Request) {
  const orgId = new URL(request.url).searchParams.get("orgId");
  if (!orgId) return Response.json({ error: "ต้องระบุ workspace" }, { status: 400 });
  try {
    const { data, error } = await (await createClient())
      .from("fittbuilder_systems")
      .select("id, name")
      .eq("org_id", orgId)
      .order("name");
    if (error) throw error;
    return Response.json({ systems: data ?? [] });
  } catch (e) {
    return answerError(e);
  }
}
