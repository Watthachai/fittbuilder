import { createClient } from "@/lib/supabase/server";
import { loadSystem, renameSystem } from "@/lib/systems-server";
import { answerError, field, teamOrRefuse } from "@/lib/systems-route";

/** GET — the system and its modules, for members of its workspace. */
export async function GET(_request: Request, ctx: RouteContext<"/api/systems/[id]">) {
  const { id } = await ctx.params;
  try {
    const system = await loadSystem(await createClient(), id);
    return system ? Response.json({ system }) : Response.json({ error: "ไม่พบระบบ" }, { status: 404 });
  } catch (e) {
    return answerError(e);
  }
}

/** PATCH { name } — rename (team only). */
export async function PATCH(request: Request, ctx: RouteContext<"/api/systems/[id]">) {
  const team = await teamOrRefuse();
  if (team instanceof Response) return team;
  const { id } = await ctx.params;
  try {
    await renameSystem(id, await field(request, "name"));
    return Response.json({ ok: true });
  } catch (e) {
    return answerError(e);
  }
}
