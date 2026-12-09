import { describe, expect, it } from "vitest";
import { projectToRow, rowToProject } from "@/lib/db/project-mapper";
import type { ProjectRow } from "@/lib/db/project-mapper";

/**
 * A project's place in a system is written by the system routes only. The
 * studio's autosave builds its row from whatever record it holds, so if it
 * wrote these columns, a studio opened before the project was linked would
 * unlink it on its next save — the same reason runner_last is not written.
 */
const row: ProjectRow = {
  id: "p2",
  owner_id: "u1",
  name: "การเงิน",
  files: {},
  phase: "build",
  approved_phases: [],
  history_count: 0,
  messages: [],
  share_token: null,
  share_role: null,
  skill_id: "erp",
  org_id: "o1",
  runner_last: null,
  system_id: "sys-1",
  module_seq: 2,
  created_at: "2026-12-09T00:00:00Z",
  updated_at: "2026-12-09T00:00:00Z",
};

describe("a project's place in a system", () => {
  it("is read from the row", () => {
    expect(rowToProject(row)).toMatchObject({ systemId: "sys-1", moduleSeq: 2 });
    expect(rowToProject({ ...row, system_id: null, module_seq: null })).toMatchObject({ systemId: null, moduleSeq: null });
  });

  it("is never written by an ordinary save", () => {
    const written = projectToRow(rowToProject(row)) as unknown as Record<string, unknown>;
    expect(written).not.toHaveProperty("system_id");
    expect(written).not.toHaveProperty("module_seq");
  });
});
