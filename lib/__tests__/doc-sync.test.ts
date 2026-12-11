import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { docTabAfterTurn } from "../define";

/**
 * The brief has to be able to catch up with the build.
 *
 * BRD/PRD are written at Define/Plan time and then the demo moves on — pages
 * added, a tier built, menus grown — while the docs keep describing what was
 * originally asked for. Everything downstream reads them: the Code Runner
 * hand-off, the quotation's scope, the premium analysis. A stale brief becomes a
 * wrong deliverable without anyone editing it.
 */
const studio = readFileSync("components/studio/Studio.tsx", "utf8");
const stepper = readFileSync("components/studio/PhaseStepper.tsx", "utf8");
const chat = readFileSync("components/studio/ChatPanel.tsx", "utf8");
const modal = readFileSync("components/studio/DocPreviewModal.tsx", "utf8");

describe("updating the docs from the built project", () => {
  // Bounded at its own closing deps array — a longer window runs into the next
  // callback, which legitimately calls generate() and made this pass vacuously.
  const start = studio.indexOf("const syncDocsFromProject");
  const sync = studio.slice(start, studio.indexOf("}, [busy, readOnly, persist, reviseDoc]);", start));

  it("describes what the demo actually contains", () => {
    const body = sync;
    expect(body).toContain("screenIndexEntries");
    expect(body).toContain("src\\/pages\\/");
    expect(body).toContain("extraDepsOf");
  });

  it("goes through the doc path, so it cannot touch application code", () => {
    // reviseDoc runs the phase agent, which writes docs/ and chains BRD → PRD.
    // Reaching for generate() here would put the whole file map in play for a
    // change that is meant to be prose only.
    expect(sync).toContain("docSyncTarget(");
    expect(sync).toContain("reviseDoc(\n      target");
    expect(sync).not.toMatch(/\bgenerate\(/);
  });

  it("is offered to a project made from the marketplace, which has a PRD and no BRD", () => {
    // The button once needed both documents, so a marketplace project never saw
    // it and its PRD stayed as first written however many menus were added.
    expect(studio).toMatch(/const canSyncDocs = [^\n]*docSyncTarget\(reworkDocs\)/);
    expect(stepper).toMatch(/\{canSyncDocs && \(\s*<button\s*onClick=\{onSyncDocs\}/);
  });

  it("is offered wherever the opposite direction already is", () => {
    // "สร้างใหม่จากเอกสาร" rebuilds the app FROM the docs; this is the same
    // relationship read the other way, so it belongs beside it.
    expect(stepper).toContain("onSyncDocs");
    expect(stepper).toContain("อัปเดตเอกสารจากของจริง");
  });

  /**
   * Updating prose about finished work is not a decision to redo the plan.
   *
   * reviseDoc walks the project back to the phase that owns the doc — correct
   * when you are reworking that phase, wrong here: pressing "อัปเดตเอกสาร" sent a
   * project sitting in Build back to Plan, which reads as "everything has to be
   * built again".
   */
  it("puts the phase back where it was", () => {
    expect(sync).toContain("const wasPhase = current.phase");
    expect(sync).toContain("phase: wasPhase");
    expect(sync).toContain("approvedPhases: wasApproved");
  });
});

describe("where a written doc opens", () => {
  it("opens the reader, not the code panel", () => {
    // A brief is a document. Dropping the user into raw Markdown in the Code
    // panel shows them the file instead of what the file says.
    const write = studio.slice(studio.indexOf("files[DOC_PATHS[kind]] = contents"));
    expect(write.slice(0, 700)).toContain("setPreviewPhase(");
    expect(write.slice(0, 700)).not.toContain('setView("code")');
  });

  // Define keeps IDEA beside BRD. An older IDEA on top after a new BRD reads as the new result.
  it("opens on the document the turn wrote, not the phase's first tab", () => {
    expect(docTabAfterTurn(["idea", "brd"], ["brd"])).toBe("brd");
    expect(docTabAfterTurn(["idea", "brd"], ["idea"])).toBe("idea");
  });

  it("opens on the later document when a turn wrote both", () => {
    expect(docTabAfterTurn(["idea", "brd"], ["brd", "idea"])).toBe("brd");
  });

  it("leaves the first tab when the turn wrote nothing this phase shows", () => {
    expect(docTabAfterTurn(["idea", "brd"], ["prd"])).toBeNull();
  });

  it("hands that tab to the window", () => {
    const write = studio.slice(studio.indexOf("files[DOC_PATHS[kind]] = contents"));
    expect(write.slice(0, 900)).toContain("setPreviewKind(docTab)");
    expect(studio).toContain("initialKind={previewKind}");
  });

  // Testing 0.129.1 live: the button under a reply that wrote BRD still opened IDEA.
  it("a reply's “ดูเอกสาร” opens the document that reply wrote", () => {
    expect(studio).toContain("assistantMsg.docKind = docTab");
    expect(chat).toContain("onViewDoc(message.phase!, message.docKind ?? null)");
  });

  // The rail says BRD.md and the revise box talks about BRD, and replies from
  // before messages kept their document have nothing else to go on.
  it("with no document named, opens on the phase's latest one", () => {
    const look = studio.slice(studio.indexOf("const previewPhaseDoc"));
    expect(look.slice(0, 300)).toContain("kind: DocKind | null = null");
    expect(look.slice(0, 300)).toContain("setPreviewKind(kind)");
    expect(modal).toContain("?? docs[docs.length - 1] ?? null");
  });
});
