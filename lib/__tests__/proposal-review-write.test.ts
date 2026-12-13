import { describe, expect, it } from "vitest";
import { emptyFacts } from "@/lib/proposal-facts";
import { RUBRIC } from "@/lib/proposal-review";
import { buildReviewUser, parseReviewRun } from "@/lib/proposal-review-write";

/** The reviewer's answer, read by code: scores clamped, quotes required, E from its issues. */

const answer = (over: Record<string, unknown> = {}, scores: Record<string, unknown> = {}) =>
  JSON.stringify({
    scores: { ...Object.fromEntries(RUBRIC.map((c) => [c.id, { score: 4, evidence: [`หน้า 1: ${c.id}`] }])), ...scores },
    issues: [],
    q1: { answer: "ไป", reason: "เห็นเคสที่ลองได้" },
    q2: { answer: "ตอบไม่ได้", reason: "ไม่มีใบเสนอราคา" },
    questions: ["ค่าใช้จ่ายรวมปีแรกเท่าไร"],
    fixes: ["ใส่ตัวเลขที่ลูกค้าพูดเอง"],
    needsCustomer: false,
    ...over,
  });

describe("reading a run", () => {
  it("caps a score that quotes nothing at 2", () => {
    const run = parseReviewRun(answer({}, { A: { score: 5, evidence: [] } }))!;
    expect(run.scores.A.score).toBe(2);
  });

  it("clamps a score outside 0 to 5", () => {
    expect(parseReviewRun(answer({}, { B: { score: 7, evidence: ["x"] } }))!.scores.B.score).toBe(5);
    expect(parseReviewRun(answer({}, { B: { score: -1, evidence: ["x"] } }))!.scores.B.score).toBe(0);
  });

  it("works out E from its issues, not from the score it was given", () => {
    const critical = [{ severity: "critical", text: "สัญญาสิ่งที่ทำไม่ได้", why: "…" }];
    expect(parseReviewRun(answer({ issues: critical }, { E: { score: 5, evidence: ["x"] } }))!.scores.E.score).toBe(1);
    const mixed = [
      { severity: "major", text: "พูดเกินหลักฐาน", why: "…" },
      { severity: "minor", text: "ทุกงาน", why: "…" },
      { severity: "minor", text: "ครบวงจร", why: "…" },
      { severity: "minor", text: "ไม่มีปัญหา", why: "…" },
    ];
    expect(parseReviewRun(answer({ issues: mixed }))!.scores.E.score).toBe(3);
    expect(parseReviewRun(answer())!.scores.E.score).toBe(5);
  });

  it("reads an answer it does not know as the cautious one", () => {
    const run = parseReviewRun(answer({ q1: { answer: "อาจจะ", reason: "" }, q2: { answer: "?", reason: "" } }))!;
    expect(run.q1.answer).toBe("ไม่ไป");
    expect(run.q2.answer).toBe("ตอบไม่ได้");
  });

  it("is nothing when a criterion is missing or the answer is not JSON", () => {
    const missing = JSON.parse(answer());
    delete missing.scores.G;
    expect(parseReviewRun(JSON.stringify(missing))).toBeNull();
    expect(parseReviewRun("not json")).toBeNull();
  });
});

describe("what the reviewer is given", () => {
  it("says when there is no quotation, and names what was declined", () => {
    const user = buildReviewUser({ text: "เรื่อง : ระบบสั่งตัดไม้", facts: { ...emptyFacts(), declined: ["numbers"] }, excluded: [], quote: "" });
    expect(user).toContain("ไม่มีใบเสนอราคาแนบ");
    expect(user).toContain("ตัวเลขที่ลูกค้าพูดเอง");
    expect(user).toContain("เรื่อง : ระบบสั่งตัดไม้");
  });
});
