import { describe, expect, it } from "vitest";
import { canUnlink, codeOf, frameDiffers, frameOf, kindOf, sendMode, systemBlock, systemProblem, usesKit, withFrame , missingFromFrame } from "@/lib/systems";
import type { SystemInfo } from "@/lib/systems";

/**
 * A customer's system: projects joined as modules B-01, B-02, … The rules here
 * decide the codes, which files carry the system's look, and what kind of
 * request a module goes to the Code Runner as.
 */

const HEAD = (fonts: string, title = "MMDS") => `<!doctype html>
<html lang="th">
  <head>
    <meta charset="UTF-8" />
    ${fonts}
    <title>${title}</title>
  </head>
  <body class="bg-slate-50"><div id="root"></div><script type="module" src="/src/main.tsx"></script></body>
</html>
`;
const SARABUN = '<link rel="preconnect" href="https://fonts.googleapis.com" />\n    <link href="https://fonts.googleapis.com/css2?family=Sarabun&display=swap" rel="stylesheet" />';
const KANIT = '<link href="https://fonts.googleapis.com/css2?family=Kanit&display=swap" rel="stylesheet" />';

const base = {
  "index.html": HEAD(SARABUN, "MMDS"),
  "src/index.css": "/* B-01 tokens */",
  "src/components/ui/shell.tsx": "export function Shell() { return 'B-01 frame'; }",
  "src/components/ui/ui.tsx": "export const Card = 'B-01 card';",
  "src/components/ui/kit.tsx": "export const DataTable = 'B-01 table';",
  "src/pages/Orders.tsx": "B-01 orders",
  "docs/PRD.md": "B-01 PRD",
};
const module2 = {
  "index.html": HEAD(KANIT, "การเงิน"),
  "src/index.css": "/* B-02 tokens */",
  "src/components/ui/shell.tsx": "export function Shell() { return 'B-02 frame'; }",
  "src/components/ui/ui.tsx": "export const Card = 'B-02 card';",
  "src/pages/Ledger.tsx": "B-02 ledger",
  "src/data/accounts.ts": "B-02 data",
  "docs/PRD.md": "B-02 PRD",
};

const system = (sent: Record<string, boolean>): SystemInfo => ({
  id: "sys-1",
  name: "ระบบ Seishin",
  baseProjectId: "p1",
  modules: [
    { code: "B-02", kind: "B", seq: 2, projectId: "p2", name: "การเงิน", sent: sent.p2 ?? false },
    { code: "B-01", kind: "B", seq: 1, projectId: "p1", name: "MMDS", sent: sent.p1 ?? false },
  ],
});

describe("module codes", () => {
  it("are B and two digits from the module's number", () => {
    expect(codeOf(1)).toBe("B-01");
    expect(codeOf(2)).toBe("B-02");
    expect(codeOf(12)).toBe("B-12");
  });

  it("are C and their own number for a consult module", () => {
    expect(codeOf(1, "C")).toBe("C-01");
    expect(codeOf(2, "C")).toBe("C-02");
    expect(codeOf(3, "B")).toBe("B-03");
  });
});

describe("consult modules (C)", () => {
  // Same as a B module in every way; numbered on their own and listed after B.
  const withConsult = (sent: Record<string, boolean>): SystemInfo => ({
    ...system(sent),
    modules: [
      { code: "C-02", kind: "C", seq: 2, projectId: "c2", name: "คู่มือขาย", sent: false },
      { code: "C-01", kind: "C", seq: 1, projectId: "c1", name: "NeuroSelling", sent: sent.c1 ?? false },
      ...system(sent).modules,
    ],
  });

  it("go to CRN after every B module, each kind by number", () => {
    expect(systemBlock(withConsult({ p1: true }), "c1").modules.map((m) => m.code)).toEqual(["B-01", "B-02", "C-01", "C-02"]);
  });

  it("are added like any module once B-01 has been sent, and wait for it like any module", () => {
    expect(sendMode(withConsult({ p1: true }), "c1")).toEqual({ kind: "add-module", code: "C-01" });
    expect(sendMode(withConsult({}), "c1")).toEqual({ kind: "blocked", reason: "ต้องส่ง B-01 ก่อน" });
  });

  it("are asked for by kind in a request: B when none is given, nothing else accepted", () => {
    expect(kindOf(undefined)).toBe("B");
    expect(kindOf("B")).toBe("B");
    expect(kindOf("C")).toBe("C");
    expect(kindOf("c")).toBeNull();
    expect(kindOf("D")).toBeNull();
    expect(kindOf(3)).toBeNull();
  });

  it("pass the check before a send, and other letters do not", () => {
    const block = systemBlock(withConsult({ p1: true }), "c1");
    expect(systemProblem(block, "c1")).toBeNull();
    expect(systemProblem({ ...block, module: { code: "D-01", name: "x" } }, "c1")).toMatch(/รหัสโมดูล/);
  });
});

describe("the system's look", () => {
  it("is carried by the shared kit's frame files", () => {
    expect(usesKit(base)).toBe(true);
    expect(usesKit({ "src/App.tsx": "x" })).toBe(false);
    expect(usesKit(null)).toBe(false);
  });

  it("takes only the frame files, and index.html for its fonts", () => {
    expect(Object.keys(frameOf(base)).sort()).toEqual(
      ["index.html", "src/components/ui/kit.tsx", "src/components/ui/shell.tsx", "src/components/ui/ui.tsx", "src/index.css"].sort()
    );
  });

  it("moves into a module without touching its screens, data or documents", () => {
    const next = withFrame(module2, frameOf(base));
    expect(next["src/components/ui/shell.tsx"]).toBe(base["src/components/ui/shell.tsx"]);
    expect(next["src/components/ui/ui.tsx"]).toBe(base["src/components/ui/ui.tsx"]);
    expect(next["src/components/ui/kit.tsx"]).toBe(base["src/components/ui/kit.tsx"]);
    expect(next["src/index.css"]).toBe(base["src/index.css"]);
    expect(next["src/pages/Ledger.tsx"]).toBe(module2["src/pages/Ledger.tsx"]);
    expect(next["src/data/accounts.ts"]).toBe(module2["src/data/accounts.ts"]);
    expect(next["docs/PRD.md"]).toBe(module2["docs/PRD.md"]);
    expect(next["src/pages/Orders.tsx"]).toBeUndefined();
  });

  it("gives index.html the system's fonts but keeps the module's title and body", () => {
    const html = withFrame(module2, frameOf(base))["index.html"];
    expect(html).toContain("family=Sarabun");
    expect(html).not.toContain("family=Kanit");
    expect(html).toContain("<title>การเงิน</title>");
    expect(html).toContain('<body class="bg-slate-50">');
  });

  it("knows when a module already has the system's look", () => {
    expect(frameDiffers(module2, frameOf(base))).toBe(true);
    expect(frameDiffers(withFrame(module2, frameOf(base)), frameOf(base))).toBe(false);
  });
});

describe("what a module is sent to the Code Runner as", () => {
  it("is a normal send when the project is in no system", () => {
    expect(sendMode(null, "p9")).toEqual({ kind: "standalone" });
  });

  it("builds the system's first module in the system layout", () => {
    expect(sendMode(system({}), "p1")).toEqual({ kind: "system-base", code: "B-01" });
  });

  it("adds a later module to the system once B-01 has been sent", () => {
    expect(sendMode(system({ p1: true }), "p2")).toEqual({ kind: "add-module", code: "B-02" });
  });

  it("refuses a later module while B-01 has never been sent", () => {
    expect(sendMode(system({}), "p2")).toEqual({ kind: "blocked", reason: "ต้องส่ง B-01 ก่อน" });
  });

  it("tells CRN the whole menu, in code order", () => {
    expect(systemBlock(system({ p1: true }), "p2")).toEqual({
      id: "sys-1",
      name: "ระบบ Seishin",
      module: { code: "B-02", name: "การเงิน" },
      base_project_id: "p1",
      modules: [
        { code: "B-01", name: "MMDS", project_id: "p1" },
        { code: "B-02", name: "การเงิน", project_id: "p2" },
      ],
    });
  });
});

describe("a module whose code lives at the Code Runner", () => {
  // Its code moved on at CRN (change requests, hand merges): a send from the
  // older prototype would roll that work back, so FITT Builder never sends it.
  const owned = (sent: Record<string, boolean>): SystemInfo => ({
    ...system(sent),
    modules: system(sent).modules.map((m) => (m.projectId === "p2" ? { ...m, crnOwned: true } : m)),
  });

  it("is never sent from FITT Builder, and says why", () => {
    const mode = sendMode(owned({ p1: true }), "p2");
    expect(mode.kind).toBe("blocked");
    expect(mode.kind === "blocked" && mode.reason).toMatch(/ดูแลที่ Code Runner/);
  });

  it("does not stop the other modules from being sent", () => {
    const sys = { ...owned({ p1: true }), modules: [...owned({ p1: true }).modules, { code: "C-01", kind: "C" as const, seq: 1, projectId: "c1", name: "x", sent: false }] };
    expect(sendMode(sys, "c1")).toEqual({ kind: "add-module", code: "C-01" });
  });

  it("cannot leave the system", () => {
    expect(canUnlink(owned({}), "p2")).toMatch(/Code Runner/);
  });
});

describe("taking a module out", () => {
  it("is refused for B-01 and for a module already sent to the Code Runner", () => {
    expect(canUnlink(system({}), "p1")).toMatch(/B-01/);
    expect(canUnlink(system({ p2: true }), "p2")).toMatch(/Code Runner/);
    expect(canUnlink(system({}), "p2")).toBeNull();
  });
});

describe("whether B-01's frame can replace a module's", () => {
  const frame = {
    "src/components/ui/shell.tsx": 'import { Toaster } from "./kit";\nexport function Shell() {}\nexport type NavItem = { id: string };',
    "src/components/ui/ui.tsx": "export function Button() {}\nexport const PALETTE = [];",
    "src/components/ui/kit.tsx": "export function DataTable() {}\nexport function Toaster() {}",
  };

  it("names nothing when every piece the module uses is in B-01's frame", () => {
    const module = {
      ...frame,
      "src/App.tsx": 'import { Shell, type NavItem } from "./components/ui/shell";\nimport { Button } from "./components/ui/ui";',
    };
    expect(missingFromFrame(module, frame)).toEqual([]);
  });

  it("names the pieces a newer kit gave the module that B-01's lacks", () => {
    const module = {
      ...frame,
      "src/screens/Bom.tsx": 'import { DataTable, Drawer, Wizard as Steps } from "../components/ui/kit";\nimport { Button, Gauge } from "../components/ui/ui";',
    };
    expect(missingFromFrame(module, frame)).toEqual(["Drawer", "Gauge", "Wizard"]);
  });

  it("ignores what the frame files import from each other — they are replaced together", () => {
    const module = { ...frame, "src/components/ui/shell.tsx": 'import { Gone } from "./kit";\nexport function Shell() {}' };
    expect(missingFromFrame(module, frame)).toEqual([]);
  });
});
