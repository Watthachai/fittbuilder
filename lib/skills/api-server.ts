import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { effectiveApis, parseConnections, type ApiConnection } from "./api";
import { resolveSkillForProject } from "./org-resolve";

/**
 * A project's own connections (from the studio chat), as stored — none for a
 * project that does not exist or has never added one.
 */
export async function ownApis(projectId: string): Promise<{ skillId: string | null; apis: ApiConnection[] } | null> {
  const { data, error } = await createAdminClient()
    .from("fittbuilder_projects")
    .select("skill_id, apis")
    .eq("id", projectId)
    .maybeSingle();
  if (error || !data) return null;
  return { skillId: data.skill_id, apis: parseConnections(data.apis) ?? [] };
}

/** Everything a project may call: its template's connections, then its own. */
export async function projectApis(projectId: string): Promise<ApiConnection[]> {
  const own = await ownApis(projectId);
  if (!own) return [];
  const skill = await resolveSkillForProject(own.skillId, projectId);
  return effectiveApis(skill?.apis, own.apis);
}

/** Save the project's own connections (service role: the generate route has already checked access). */
export async function saveOwnApis(projectId: string, apis: ApiConnection[]): Promise<void> {
  const { error } = await createAdminClient()
    .from("fittbuilder_projects")
    .update({ apis: apis as unknown as never })
    .eq("id", projectId);
  if (error) throw new Error(`บันทึกการเชื่อม API ไม่สำเร็จ: ${error.message}`);
}
