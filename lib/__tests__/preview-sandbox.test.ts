import { describe, expect, it } from "vitest";
import { PREVIEW_SANDBOX } from "../preview-sandbox";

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
