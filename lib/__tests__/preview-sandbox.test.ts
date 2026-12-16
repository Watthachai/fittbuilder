import { describe, expect, it } from "vitest";
import { PREVIEW_SANDBOX, sandboxForShare } from "../preview-sandbox";

/**
 * The demo runs in a sandboxed frame in the studio preview and on share links.
 * A demo that hands the viewer a file (an Excel export, a printed PDF) needs
 * downloads allowed there, or the browser drops the download silently.
 */
describe("the preview frame's sandbox", () => {
  it("lets the demo hand the viewer a file", () => {
    expect(PREVIEW_SANDBOX.split(" ")).toContain("allow-downloads");
  });

  it("keeps what demos already rely on", () => {
    expect(PREVIEW_SANDBOX.split(" ")).toEqual(expect.arrayContaining(["allow-scripts", "allow-same-origin", "allow-forms"]));
  });
});

/**
 * A short share link (/share/<token>) is a project someone signed in shared;
 * the old fragment link (/share#…) carries a whole project in the address that
 * anyone can write, so it must not be able to hand out files on our domain.
 */
describe("a share link's sandbox", () => {
  it("allows downloads for a project shared from the studio", () => {
    expect(sandboxForShare("short").split(" ")).toContain("allow-downloads");
  });

  it("allows no downloads for a project carried in the address", () => {
    const flags = sandboxForShare("fragment").split(" ");
    expect(flags).not.toContain("allow-downloads");
    expect(flags).toEqual(expect.arrayContaining(["allow-scripts", "allow-same-origin", "allow-forms"]));
  });
});
