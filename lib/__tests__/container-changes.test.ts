import { describe, expect, it } from "vitest";
import { changedInContainer } from "../container-changes";

/**
 * Opening the Code panel pulls the container's files back into the project so a
 * package installed from the Shell shows up. It used to take every file the
 * container held — including the copies it was booted with — so a PRD rewritten
 * by "อัปเดต PRD", or a fix the team wrote into the project, went back to the
 * boot-time text the moment someone looked at the code.
 */
describe("changedInContainer", () => {
  const written = new Map([
    ["docs/PRD.md", "# PRD ฉบับตอนเปิดพรีวิว"],
    ["src/modules/ex/receipt-view.tsx", "old viewer"],
    ["package.json", '{"dependencies":{}}'],
  ]);

  it("leaves out a file the container still holds as it was written", () => {
    const tree = { "docs/PRD.md": "# PRD ฉบับตอนเปิดพรีวิว", "src/modules/ex/receipt-view.tsx": "old viewer" };
    expect(changedInContainer(tree, written)).toEqual({});
  });

  it("takes a file changed inside the container", () => {
    const tree = { "package.json": '{"dependencies":{"dayjs":"^1"}}' };
    expect(changedInContainer(tree, written)).toEqual(tree);
  });

  it("takes a file the container made that was never written into it", () => {
    const tree = { "package-lock.json": "{}" };
    expect(changedInContainer(tree, written)).toEqual(tree);
  });
});
