import { describe, expect, it } from "vitest";
import { blockForSend, systemProblem } from "@/lib/systems";
import type { SystemInfo } from "@/lib/systems";

/**
 * What rides to the Code Runner with a module: the `system` block when the
 * project is in a system and may be sent, nothing when it is alone, and a
 * refusal — never a half-made request — when B-01 has not gone first.
 */
const system = (baseSent: boolean): SystemInfo => ({
  id: "sys-1",
  name: "ระบบ Seishin",
  baseProjectId: "p1",
  modules: [
    { code: "B-01", kind: "B", seq: 1, projectId: "p1", name: "MMDS", sent: baseSent },
    { code: "B-02", kind: "B", seq: 2, projectId: "p2", name: "การเงิน", sent: false },
  ],
});

describe("the system block of a send", () => {
  it("is absent for a project in no system", () => {
    expect(blockForSend(null, "p9")).toBeUndefined();
  });

  it("is there for B-01 and for a later module once B-01 was sent", () => {
    expect(blockForSend(system(false), "p1")?.module.code).toBe("B-01");
    expect(blockForSend(system(true), "p2")?.module.code).toBe("B-02");
  });

  it("is refused for a later module while B-01 was never sent", () => {
    expect(() => blockForSend(system(false), "p2")).toThrow("ต้องส่ง B-01 ก่อน");
  });
});

describe("checking a system block at the route", () => {
  const good = blockForSend(system(true), "p2")!;

  it("accepts a well-formed block for this project", () => {
    expect(systemProblem(good, "p2")).toBeNull();
  });

  it("refuses a bad code, a missing base, or a block for another project", () => {
    expect(systemProblem({ ...good, module: { code: "X-2", name: "x" } }, "p2")).toMatch(/รหัสโมดูล/);
    expect(systemProblem({ ...good, base_project_id: "" }, "p2")).toMatch(/B-01/);
    expect(systemProblem(good, "p3")).toMatch(/ไม่อยู่ในรายการโมดูล/);
    expect(systemProblem("nope", "p2")).toMatch(/system/);
  });
});
