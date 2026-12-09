import { createClient } from "@/lib/supabase/server";
import { systemOfProject } from "@/lib/systems-server";
import { answerError } from "@/lib/systems-route";

/** GET — the system a project is a module of (null when none, or not visible to the caller). */
export async function GET(_request: Request, ctx: RouteContext<"/api/systems/of/[projectId]">) {
  const { projectId } = await ctx.params;
  try {
    return Response.json({ system: await systemOfProject(await createClient(), projectId) });
  } catch (e) {
    return answerError(e);
  }
}
