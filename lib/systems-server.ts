import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/db/types";
import { createAdminClient } from "@/lib/supabase/admin";
import { canUnlink, codeOf } from "./systems";
import type { ModuleKind, SystemInfo, SystemModule } from "./systems";

/**
 * Making and growing a customer's system, on the server.
 *
 * Reads go through the caller's own client, so the database decides who may see
 * a system (members of its workspace). Writes go through the admin client and
 * are called only after the route checked the team (getAdminUser). Module
 * numbers come from fittbuilder_system_next_seq — one update in the database —
 * never from a read-then-write here.
 */

type Db = SupabaseClient<Database>;

/** A failure the route answers with its status and Thai message. */
export class SystemError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

/** One module as the system page shows it. */
export type SystemModuleView = SystemModule & { phase: string; sentAt: string | null; updatedAt: string };

/** The next codes come from the database counters (one per kind): a code that left the system is never given again. */
export type SystemView = Omit<SystemInfo, "modules"> & { orgId: string; nextCode: string; nextConsultCode: string; modules: SystemModuleView[] };

/** A row placed before kinds existed (migration 0076) is a B module. */
const kindOfRow = (k: string | null | undefined): ModuleKind => (k === "C" ? "C" : "B");

/** Menu order: B by number, then C by number. */
const byMenuOrder = (a: SystemModuleView, b: SystemModuleView) => (a.kind === b.kind ? a.seq - b.seq : a.kind === "B" ? -1 : 1);

type RunnerLast = { sentAt?: string } | null;

/** A system and its modules in code order, as the caller may see them — null when they may not. */
export async function loadSystem(db: Db, id: string): Promise<SystemView | null> {
  const { data: sys, error } = await db.from("fittbuilder_systems").select("id, org_id, name, base_project_id, last_seq, last_c_seq").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!sys) return null;
  const { data: rows, error: rowsError } = await db
    .from("fittbuilder_projects")
    .select("id, name, phase, module_kind, module_seq, runner_last, crn_owned, updated_at")
    .eq("system_id", id)
    .order("module_seq", { ascending: true });
  if (rowsError) throw rowsError;
  return {
    id: sys.id,
    name: sys.name,
    orgId: sys.org_id,
    baseProjectId: sys.base_project_id,
    nextCode: codeOf(sys.last_seq + 1),
    nextConsultCode: codeOf((sys.last_c_seq ?? 0) + 1, "C"),
    modules: (rows ?? [])
      .map((r) => {
      const runner = r.runner_last as RunnerLast;
      const seq = r.module_seq ?? 0;
      const kind = kindOfRow(r.module_kind);
      return {
        code: codeOf(seq, kind),
        kind,
        seq,
        projectId: r.id,
        name: r.name,
        sent: runner !== null,
        crnOwned: r.crn_owned === true,
        sentAt: runner?.sentAt ?? null,
        phase: r.phase,
        updatedAt: r.updated_at,
      };
      })
      .sort(byMenuOrder),
  };
}

/** The system a project is a module of, as the caller may see it. */
export async function systemOfProject(db: Db, projectId: string): Promise<SystemView | null> {
  const { data, error } = await db.from("fittbuilder_projects").select("system_id").eq("id", projectId).maybeSingle();
  if (error) throw error;
  return data?.system_id ? loadSystem(db, data.system_id) : null;
}

async function projectRow(id: string) {
  const { data, error } = await createAdminClient()
    .from("fittbuilder_projects")
    .select("id, name, org_id, skill_id, system_id")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw new SystemError(404, "ไม่พบโปรเจกต์");
  return data;
}

async function systemRow(id: string) {
  const { data, error } = await createAdminClient().from("fittbuilder_systems").select("id, org_id, name, base_project_id").eq("id", id).maybeSingle();
  if (error) throw error;
  if (!data) throw new SystemError(404, "ไม่พบระบบ");
  return data;
}

async function nextSeq(systemId: string, kind: ModuleKind): Promise<number> {
  const { data, error } = await createAdminClient().rpc("fittbuilder_system_next_seq", { sid: systemId, kind });
  if (error) throw error;
  if (typeof data !== "number") throw new SystemError(404, "ไม่พบระบบ");
  return data;
}

/** Put a project into a system at a kind and number, only if it is still in none. */
async function place(projectId: string, systemId: string, kind: ModuleKind, seq: number) {
  const { data, error } = await createAdminClient()
    .from("fittbuilder_projects")
    .update({ system_id: systemId, module_kind: kind, module_seq: seq })
    .eq("id", projectId)
    .is("system_id", null)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new SystemError(409, "โปรเจกต์นี้อยู่ในระบบอื่นแล้ว");
}

/** The project becomes B-01 of a new system in its workspace. */
export async function createSystem(projectId: string, name: string, userId: string): Promise<string> {
  const title = name.trim();
  if (!title) throw new SystemError(400, "ตั้งชื่อระบบก่อน");
  const project = await projectRow(projectId);
  if (!project.org_id) throw new SystemError(400, "ย้ายโปรเจกต์เข้า workspace ก่อน จึงจะทำเป็นระบบได้");
  if (project.system_id) throw new SystemError(409, "โปรเจกต์นี้อยู่ในระบบแล้ว");
  const admin = createAdminClient();
  const { data, error } = await admin
    .from("fittbuilder_systems")
    .insert({ org_id: project.org_id, name: title, base_project_id: project.id, last_seq: 1, created_by: userId })
    .select("id")
    .single();
  if (error) throw error;
  try {
    await place(project.id, data.id, "B", 1);
  } catch (e) {
    await admin.from("fittbuilder_systems").delete().eq("id", data.id);
    throw e;
  }
  return data.id;
}

/** Link a project of the same workspace as the system's next module of a kind (B unless said). */
export async function linkProject(systemId: string, projectId: string, kind: ModuleKind = "B"): Promise<string> {
  const system = await systemRow(systemId);
  const project = await projectRow(projectId);
  if (project.org_id !== system.org_id) throw new SystemError(400, "เชื่อมได้เฉพาะโปรเจกต์ใน workspace เดียวกับระบบ");
  if (project.system_id) throw new SystemError(409, "โปรเจกต์นี้อยู่ในระบบแล้ว");
  const seq = await nextSeq(systemId, kind);
  await place(project.id, systemId, kind, seq);
  return codeOf(seq, kind);
}

/**
 * A new project made as the system's next module: same workspace, same skill as
 * B-01. It has no files yet; its first build gets the system's frame (generate route).
 */
export async function createModuleProject(
  systemId: string,
  name: string,
  userId: string,
  kind: ModuleKind = "B"
): Promise<{ projectId: string; code: string }> {
  const title = name.trim();
  if (!title) throw new SystemError(400, "ตั้งชื่อโมดูลก่อน");
  const system = await systemRow(systemId);
  const base = await projectRow(system.base_project_id);
  const seq = await nextSeq(systemId, kind);
  const { data, error } = await createAdminClient()
    .from("fittbuilder_projects")
    .insert({
      name: title,
      owner_id: userId,
      org_id: system.org_id,
      skill_id: base.skill_id,
      phase: "define",
      system_id: systemId,
      module_kind: kind,
      module_seq: seq,
    })
    .select("id")
    .single();
  if (error) throw error;
  return { projectId: data.id, code: codeOf(seq, kind) };
}

/** Take a module out of its system — never B-01, never one already sent to the Code Runner. */
export async function unlinkProject(systemId: string, projectId: string): Promise<void> {
  const view = await loadSystem(createAdminClient(), systemId);
  if (!view) throw new SystemError(404, "ไม่พบระบบ");
  if (!view.modules.some((m) => m.projectId === projectId)) throw new SystemError(404, "โปรเจกต์นี้ไม่ได้อยู่ในระบบ");
  const reason = canUnlink(view, projectId);
  if (reason) throw new SystemError(409, reason);
  const { error } = await createAdminClient()
    .from("fittbuilder_projects")
    .update({ system_id: null, module_kind: null, module_seq: null })
    .eq("id", projectId)
    .eq("system_id", systemId);
  if (error) throw error;
}

/** Mark (or unmark) a module of the system as one whose code lives at the Code Runner. */
export async function setCrnOwned(systemId: string, projectId: string, owned: boolean): Promise<void> {
  const { data, error } = await createAdminClient()
    .from("fittbuilder_projects")
    .update({ crn_owned: owned })
    .eq("id", projectId)
    .eq("system_id", systemId)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new SystemError(404, "โปรเจกต์นี้ไม่ได้อยู่ในระบบ");
}

/** Whether a project's code lives at the Code Runner — the send route refuses such a project. */
export async function isCrnOwned(projectId: string): Promise<boolean> {
  const { data, error } = await createAdminClient().from("fittbuilder_projects").select("crn_owned").eq("id", projectId).maybeSingle();
  if (error) throw error;
  return data?.crn_owned === true;
}

export async function renameSystem(systemId: string, name: string): Promise<void> {
  const title = name.trim();
  if (!title) throw new SystemError(400, "ตั้งชื่อระบบก่อน");
  await systemRow(systemId);
  const { error } = await createAdminClient()
    .from("fittbuilder_systems")
    .update({ name: title, updated_at: new Date().toISOString() })
    .eq("id", systemId);
  if (error) throw error;
}

/** What the generate route needs to build a module inside its system. */
export type ModuleContext = {
  code: string;
  name: string;
  systemName: string;
  modules: { code: string; name: string }[];
  isBase: boolean;
  /** B-01's files — loaded only when asked (a module's first build). */
  baseFiles: Record<string, string> | null;
};

/** The system context of a project the caller was already allowed to build (null = in no system). */
export async function moduleContext(projectId: string, withBaseFiles: boolean): Promise<ModuleContext | null> {
  const admin = createAdminClient();
  const { data: me, error } = await admin.from("fittbuilder_projects").select("name, org_id, system_id, module_kind, module_seq").eq("id", projectId).maybeSingle();
  if (error) throw error;
  if (!me?.system_id || !me.module_seq) return null;
  const view = await loadSystem(admin, me.system_id);
  // A project row can be written outside the system routes; only a project in
  // the system's own workspace may read its B-01.
  if (!view || me.org_id !== view.orgId) return null;
  const isBase = view.baseProjectId === projectId;
  let baseFiles: Record<string, string> | null = null;
  if (withBaseFiles && !isBase) {
    const { data: base, error: baseError } = await admin.from("fittbuilder_projects").select("files").eq("id", view.baseProjectId).maybeSingle();
    if (baseError) throw baseError;
    baseFiles = (base?.files as Record<string, string> | null) ?? null;
  }
  return {
    code: codeOf(me.module_seq, kindOfRow(me.module_kind)),
    name: me.name,
    systemName: view.name,
    modules: view.modules.map((m) => ({ code: m.code, name: m.name })),
    isBase,
    baseFiles,
  };
}
