import { describe, expect, it } from "vitest";
import { renderSystemModule } from "@/lib/prompts";
import { moduleFrame } from "@/lib/systems";

/**
 * A module is built inside its system: the model is told which module it is,
 * which others exist, to keep the system's frame and fonts, and to keep its
 * data apart with the module's own prefix.
 */
describe("the build rules for a system module", () => {
  const block = renderSystemModule({
    code: "B-02",
    name: "การเงิน",
    systemName: "ระบบ Seishin",
    modules: [
      { code: "B-01", name: "MMDS" },
      { code: "B-02", name: "การเงิน" },
    ],
    fontLinks: ['<link href="https://fonts.googleapis.com/css2?family=Sarabun&display=swap" rel="stylesheet" />'],
  });

  it("names the module, its system and the other modules", () => {
    expect(block).toContain("B-02");
    expect(block).toContain("การเงิน");
    expect(block).toContain("ระบบ Seishin");
    expect(block).toContain("B-01 MMDS");
  });

  it("asks to keep the system's frame and fonts, and to prefix the module's data", () => {
    expect(block).toMatch(/keep .*frame/i);
    expect(block).toContain("family=Sarabun");
    expect(block).toContain("b02_");
  });

  it("says nothing about fonts when the system has none to give", () => {
    const plain = renderSystemModule({ code: "B-03", name: "x", systemName: "y", modules: [], fontLinks: [] });
    expect(plain).not.toMatch(/index\.html/);
    expect(plain).toContain("b03_");
  });
});

describe("the frame a module's first build starts from", () => {
  it("is B-01's frame files without index.html, which the model writes with the fonts it is given", () => {
    const frame = moduleFrame({
      "index.html": '<head><link href="https://fonts.googleapis.com/css2?family=Sarabun" rel="stylesheet" /></head>',
      "src/index.css": "tokens",
      "src/components/ui/shell.tsx": "shell",
      "src/pages/A.tsx": "page",
    });
    expect(frame.files).toEqual({ "src/index.css": "tokens", "src/components/ui/shell.tsx": "shell" });
    expect(frame.fontLinks).toEqual(['<link href="https://fonts.googleapis.com/css2?family=Sarabun" rel="stylesheet" />']);
  });
});
