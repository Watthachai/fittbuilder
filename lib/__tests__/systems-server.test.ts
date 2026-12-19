import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * The server side of systems, against a small in-memory stand-in for the
 * database: who may join, where codes come from, and what may leave.
 */

vi.mock("server-only", () => ({}));

type Row = Record<string, unknown>;
const tables: Record<string, Row[]> = {};
const rpcCalls: string[] = [];

/** Just enough of the Supabase query builder for lib/systems-server.ts. */
function query(table: string) {
  const filters: ((r: Row) => boolean)[] = [];
  let action: "select" | "update" | "insert" | "delete" = "select";
  let patch: Row = {};
  let order: string | null = null;
  const rows = () => (tables[table] ??= []).filter((r) => filters.every((f) => f(r)));
  const result = () => {
    if (action === "update") {
      const hit = rows();
      for (const r of hit) Object.assign(r, patch);
      return { data: hit, error: null };
    }
    if (action === "delete") {
      tables[table] = (tables[table] ?? []).filter((r) => !filters.every((f) => f(r)));
      return { data: null, error: null };
    }
    const out = rows();
    if (order) out.sort((a, b) => Number(a[order!]) - Number(b[order!]));
    return { data: out, error: null };
  };
  const b = {
    select: () => b,
    eq: (k: string, v: unknown) => (filters.push((r) => r[k] === v), b),
    is: (k: string, v: unknown) => (filters.push((r) => (r[k] ?? null) === v), b),
    order: (k: string) => ((order = k), b),
    update: (p: Row) => ((action = "update"), (patch = p), b),
    delete: () => ((action = "delete"), b),
    insert: (r: Row) => {
      const row = { id: `${table}-${(tables[table] ??= []).length + 1}`, ...r };
      tables[table].push(row);
      filters.push((x) => x === row);
      return b;
    },
    maybeSingle: async () => ({ data: rows()[0] ?? null, error: null }),
    single: async () => ({ data: rows()[0], error: null }),
    then: (resolve: (v: unknown) => void) => resolve(result()),
  };
  return b;
}

const fakeDb = {
  from: (t: string) => query(t),
  rpc: async (name: string, args: { sid: string; kind?: string }) => {
    rpcCalls.push(name);
    const sys = tables.fittbuilder_systems.find((s) => s.id === args.sid);
    if (!sys) return { data: null, error: null };
    // Like the database: B and C count on their own (migration 0076).
    const counter = (args.kind ?? "B") === "C" ? "last_c_seq" : "last_seq";
    sys[counter] = Number(sys[counter] ?? 0) + 1;
    return { data: sys[counter], error: null };
  },
};
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => fakeDb }));

const { createSystem, linkProject, createModuleProject, unlinkProject, loadSystem, moduleContext, setCrnOwned, isCrnOwned, SystemError } = await import("@/lib/systems-server");

const project = (id: string, over: Row = {}): Row => ({ id, name: id, org_id: "org-1", skill_id: "erp", system_id: null, module_seq: null, phase: "build", runner_last: null, updated_at: "2026-12-09", ...over });

beforeEach(() => {
  tables.fittbuilder_systems = [];
  tables.fittbuilder_projects = [project("p1"), project("p2"), project("p3"), project("other", { org_id: "org-2" }), project("loose", { org_id: null })];
  rpcCalls.length = 0;
});

describe("making a system", () => {
  it("makes the project B-01 of a new system in its workspace", async () => {
    const id = await createSystem("p1", "ระบบ Seishin", "u1");
    expect(tables.fittbuilder_systems[0]).toMatchObject({ id, org_id: "org-1", name: "ระบบ Seishin", base_project_id: "p1", last_seq: 1 });
    expect(tables.fittbuilder_projects[0]).toMatchObject({ system_id: id, module_seq: 1 });
  });

  it("refuses a project with no workspace, and one already in a system", async () => {
    await expect(createSystem("loose", "x", "u1")).rejects.toThrow(/workspace/);
    await createSystem("p1", "x", "u1");
    await expect(createSystem("p1", "y", "u1")).rejects.toBeInstanceOf(SystemError);
  });
});

describe("adding modules", () => {
  it("takes each code from the database's counter, in order", async () => {
    const id = await createSystem("p1", "x", "u1");
    expect(await linkProject(id, "p2")).toBe("B-02");
    expect(await linkProject(id, "p3")).toBe("B-03");
    expect(rpcCalls).toEqual(["fittbuilder_system_next_seq", "fittbuilder_system_next_seq"]);
  });

  it("refuses a project of another workspace, or one already in a system", async () => {
    const id = await createSystem("p1", "x", "u1");
    await expect(linkProject(id, "other")).rejects.toThrow(/workspace เดียวกับระบบ/);
    await linkProject(id, "p2");
    await expect(linkProject(id, "p2")).rejects.toThrow(/อยู่ในระบบแล้ว/);
  });

  it("makes a new module project with B-01's skill, in the workspace, owned by who made it", async () => {
    const id = await createSystem("p1", "x", "u1");
    const made = await createModuleProject(id, "การเงิน", "u9");
    expect(made.code).toBe("B-02");
    expect(tables.fittbuilder_projects.find((p) => p.id === made.projectId)).toMatchObject({
      name: "การเงิน",
      owner_id: "u9",
      org_id: "org-1",
      skill_id: "erp",
      system_id: id,
      module_seq: 2,
    });
  });

  it("shows the next code from the counter, not from the modules left", async () => {
    const id = await createSystem("p1", "x", "u1");
    await linkProject(id, "p2");
    await unlinkProject(id, "p2");
    const view = await loadSystem(fakeDb as never, id);
    expect(view?.nextCode).toBe("B-03");
  });

  it("never gives a code twice, even after a module leaves", async () => {
    const id = await createSystem("p1", "x", "u1");
    await linkProject(id, "p2");
    await unlinkProject(id, "p2");
    expect(await linkProject(id, "p3")).toBe("B-03");
  });
});

describe("consult modules (C)", () => {
  it("are numbered on their own, and B keeps its own count", async () => {
    const id = await createSystem("p1", "x", "u1");
    expect(await linkProject(id, "p2", "C")).toBe("C-01");
    expect(await linkProject(id, "p3", "C")).toBe("C-02");
    const made = await createModuleProject(id, "การเงิน", "u9");
    expect(made.code).toBe("B-02");
    expect(tables.fittbuilder_projects.find((p) => p.id === "p2")).toMatchObject({ system_id: id, module_kind: "C", module_seq: 1 });
  });

  it("can be made new as C, written with its kind", async () => {
    const id = await createSystem("p1", "x", "u1");
    const made = await createModuleProject(id, "NeuroSelling", "u9", "C");
    expect(made.code).toBe("C-01");
    expect(tables.fittbuilder_projects.find((p) => p.id === made.projectId)).toMatchObject({ module_kind: "C", module_seq: 1 });
  });

  it("show on the system page after the B modules, with the next C code", async () => {
    const id = await createSystem("p1", "x", "u1");
    await linkProject(id, "p2", "C");
    await linkProject(id, "p3");
    const view = await loadSystem(fakeDb as never, id);
    expect(view?.modules.map((m) => m.code)).toEqual(["B-01", "B-02", "C-01"]);
    expect(view?.nextCode).toBe("B-03");
    expect(view?.nextConsultCode).toBe("C-02");
  });

  it("read a module placed before kinds existed as B", async () => {
    const id = await createSystem("p1", "x", "u1");
    await linkProject(id, "p2");
    delete tables.fittbuilder_projects.find((p) => p.id === "p2")!.module_kind;
    const view = await loadSystem(fakeDb as never, id);
    expect(view?.modules.map((m) => m.code)).toEqual(["B-01", "B-02"]);
  });

  it("build with their C code", async () => {
    const id = await createSystem("p1", "x", "u1");
    await linkProject(id, "p2", "C");
    expect(await moduleContext("p2", false)).toMatchObject({ code: "C-01", isBase: false });
  });

  it("leave without their kind, so the project can join again as anything", async () => {
    const id = await createSystem("p1", "x", "u1");
    await linkProject(id, "p2", "C");
    await unlinkProject(id, "p2");
    expect(tables.fittbuilder_projects.find((p) => p.id === "p2")).toMatchObject({ system_id: null, module_seq: null, module_kind: null });
  });
});

describe("a module whose code lives at the Code Runner", () => {
  it("is marked and unmarked by the team, and the system page reads it", async () => {
    const id = await createSystem("p1", "x", "u1");
    await linkProject(id, "p2");
    await setCrnOwned(id, "p2", true);
    expect((await loadSystem(fakeDb as never, id))?.modules.find((m) => m.projectId === "p2")?.crnOwned).toBe(true);
    expect(await isCrnOwned("p2")).toBe(true);
    await setCrnOwned(id, "p2", false);
    expect(await isCrnOwned("p2")).toBe(false);
  });

  it("is marked only on a module of that system", async () => {
    const id = await createSystem("p1", "x", "u1");
    await expect(setCrnOwned(id, "p3", true)).rejects.toThrow(/ไม่ได้อยู่ในระบบ/);
  });
});

describe("taking a module out", () => {
  it("refuses B-01 and a module already sent to the Code Runner", async () => {
    const id = await createSystem("p1", "x", "u1");
    await linkProject(id, "p2");
    await expect(unlinkProject(id, "p1")).rejects.toThrow(/B-01/);
    tables.fittbuilder_projects.find((p) => p.id === "p2")!.runner_last = { sentAt: "2026-12-09" };
    await expect(unlinkProject(id, "p2")).rejects.toThrow(/Code Runner/);
  });
});

describe("a module's build context", () => {
  it("hands a module B-01's files for its first build", async () => {
    const id = await createSystem("p1", "x", "u1");
    tables.fittbuilder_projects.find((p) => p.id === "p1")!.files = { "src/index.css": ":root{}" };
    await linkProject(id, "p2");
    expect(await moduleContext("p2", true)).toMatchObject({ code: "B-02", isBase: false, baseFiles: { "src/index.css": ":root{}" } });
  });

  it("gives nothing to a project of another workspace that points itself at the system", async () => {
    // a direct write to the project row, bypassing the system routes
    const id = await createSystem("p1", "x", "u1");
    tables.fittbuilder_projects.find((p) => p.id === "p1")!.files = { "src/index.css": ":root{}" };
    Object.assign(tables.fittbuilder_projects.find((p) => p.id === "other")!, { system_id: id, module_seq: 7 });
    expect(await moduleContext("other", true)).toBeNull();
  });
});
