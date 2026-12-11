import { posix } from "node:path";
import { describe, expect, it } from "vitest";
import { projectFilesFor } from "../modules/project";
import { FAMILIES, modulesOf } from "../modules/registry";
import { withNeeded } from "../modules/needs";
import { hasRunnableApp } from "../define";

/**
 * A module selection has to arrive in the studio as a project that is already
 * running. The studio boots the preview on open when — and only when — the files
 * contain a package.json; anything short of that drops the user into the live
 * scaffold and an interview they did not ask for.
 */
describe("projectFilesFor", () => {
  const files = projectFilesFor(withNeeded(modulesOf("hr")));

  it("is a project the studio will boot straight into a preview", () => {
    expect(hasRunnableApp(files)).toBe(true);
  });

  it("carries the plumbing a module never writes", () => {
    for (const path of ["index.html", "src/main.tsx", "vite.config.js", "tsconfig.json"]) {
      expect(files[path]).toBeTruthy();
    }
  });

  it("keeps the composed shell, not the scaffold's placeholder app", () => {
    expect(files["src/App.tsx"]).toContain("ทะเบียนพนักงาน");
  });

  it("writes the scope down where the production build will read it", () => {
    // CRN rebuilds from the documents, so a project born from modules still has
    // to say what it is in the PRD or the scope never leaves the demo.
    expect(files["docs/PRD.md"]).toContain("ทะเบียนพนักงาน");
    expect(files["docs/PRD.md"]).toContain("เงินเดือน");
  });

  it("ships every module's own source", () => {
    expect(files["src/modules/pa/screen.tsx"]).toBeTruthy();
    expect(files["src/modules/py/data.ts"]).toBeTruthy();
  });
});

/**
 * "สร้างโปรเจกต์จากระบบนี้" on a trial of one system took that system's parts
 * and nothing else. The expense modules read the employee register, so the
 * project opened with imports of a file it did not have, and the studio's first
 * turn had the model invent five employees to fill the hole.
 */
describe("a project taken from one system", () => {
  const resolves = (files: Record<string, string>, from: string, spec: string) => {
    const target = posix.normalize(posix.join(posix.dirname(from), spec));
    return [target, `${target}.ts`, `${target}.tsx`, `${target}/index.ts`, `${target}/index.tsx`].some((c) => c in files);
  };

  it("brings the modules that system reads from, so every module import resolves", () => {
    for (const family of FAMILIES) {
      const files = projectFilesFor(withNeeded(modulesOf(family.id)));
      for (const [path, text] of Object.entries(files)) {
        if (!path.startsWith("src/modules/")) continue;
        for (const [, spec] of text.matchAll(/from\s+"(\.{1,2}\/[^"]+)"/g)) {
          expect(resolves(files, path, spec), `${family.id}: ${path} imports ${spec}`).toBe(true);
        }
      }
    }
  });

  it("the expense system comes with the employee register it reads", () => {
    expect(withNeeded(modulesOf("expense")).map((m) => m.id)).toContain("pa");
  });

  it("refuses a selection that leaves a module without the data it reads", () => {
    expect(() => projectFilesFor(modulesOf("expense"))).toThrow(
      "เบิกค่าใช้จ่าย อ่านข้อมูลจาก ทะเบียนพนักงาน — สร้างโปรเจกต์พร้อม ทะเบียนพนักงาน ด้วย"
    );
  });
});

/**
 * The scaffold's index.css says `color-scheme: dark` — right for the waiting
 * stage, wrong for module screens, which are drawn on white cards. Text without
 * a colour of its own (the AI reading's item rows, case #58) came out white on
 * white.
 */
describe("a module project's page colours", () => {
  const css = projectFilesFor(withNeeded(modulesOf("expense")))["src/index.css"];

  it("starts light, the way the module screens are drawn", () => {
    expect(css).toMatch(/^:root \{ color-scheme: light; \}/);
  });

  it("turns dark only with the app's own theme switch", () => {
    expect(css).toContain("html.dark { color-scheme: dark; }");
  });
});
