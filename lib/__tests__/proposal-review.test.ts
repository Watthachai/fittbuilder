import { describe, expect, it } from "vitest";
import { newProposal, parseProposal, type ProposalDoc } from "@/lib/proposal";
import { emptyFacts } from "@/lib/proposal-facts";
import { emptyOnePager } from "@/lib/proposal-onepager";
import { newDoc } from "@/lib/quote";
import {
  RUBRIC,
  combineRuns,
  isStale,
  proposalText,
  quoteBrief,
  reviewRevision,
  type Criterion,
  type ReviewRun,
} from "@/lib/proposal-review";

/** Rubric v2: how three independent runs become one verdict. Invented sample. */

const run = (s: Partial<Record<Criterion, number>> = {}, over: Partial<ReviewRun> = {}): ReviewRun => ({
  scores: Object.fromEntries(RUBRIC.map((c) => [c.id, { score: s[c.id] ?? 5, evidence: [`หน้า 1: ข้อความของ ${c.id}`] }])) as ReviewRun["scores"],
  issues: [],
  q1: { answer: "ไป", reason: "เห็นเคสที่ลองได้" },
  q2: { answer: "ตอบไม่ได้", reason: "ไม่มีใบเสนอราคาแนบ" },
  questions: [],
  fixes: [],
  needsCustomer: false,
  ...over,
});
const all = (n: number) => Object.fromEntries(RUBRIC.map((c) => [c.id, n])) as Record<Criterion, number>;

describe("the rubric", () => {
  it("weighs to 100", () => {
    expect(RUBRIC.reduce((s, c) => s + c.weight, 0)).toBe(100);
    expect(RUBRIC.map((c) => c.id)).toEqual(["A", "B", "C", "D", "E", "F1", "F2", "G"]);
  });
});

describe("combining three runs", () => {
  it("takes the median of each criterion and flags a wide spread", () => {
    const r = combineRuns([run(all(4)), run(all(3.5)), run(all(4.5))], false, []);
    expect(r.scores.A).toMatchObject({ score: 4, points: 12 });
    expect(r.total).toBe(80);
    expect(r.spread).toBe(20);
    expect(r.needsHuman).toBe(true);
  });

  it("trusts close runs", () => {
    const r = combineRuns([run(all(4.5)), run(all(4.5)), run(all(4.5))], false, []);
    expect(r).toMatchObject({ total: 90, spread: 0, needsHuman: false, runs: 3 });
  });

  it("asks for a person when a run is missing", () => {
    expect(combineRuns([run(all(4.5)), run(all(4.5))], false, []).needsHuman).toBe(true);
  });

  it("keeps a critical issue found by a single run, which blocks sending", () => {
    const critical = { severity: "critical" as const, text: "สัญญาเดโมเคสที่ยังไม่พร้อม", why: "demoReady มีเคสเดียว" };
    const r = combineRuns([run(all(4.5)), run(all(4.5), { issues: [critical] }), run(all(4.5))], false, []);
    expect(r.issues).toContainEqual(critical);
    expect(r.verdict).toBe("แก้ก่อนส่ง");
  });

  it("refuses an empty list", () => {
    expect(() => combineRuns([], false, [])).toThrow();
  });
});

describe("the verdict", () => {
  const verdict = (s: Partial<Record<Criterion, number>>, hasQuote = false, over: Partial<ReviewRun> = {}) =>
    combineRuns([run(s, over), run(s, over), run(s, over)], hasQuote, []).verdict;

  it("sends a strong proposal with no quotation attached", () => {
    expect(verdict(all(4.5))).toBe("ส่งได้");
  });

  it("holds it when the quotation is there but the price could not be judged", () => {
    expect(verdict(all(4.5), true)).toBe("แก้ก่อนส่ง");
    expect(verdict(all(4.5), true, { q2: { answer: "ไป", reason: "ราคาสมเหตุสมผล" } })).toBe("ส่งได้");
  });

  it("fixes first when one criterion is weak", () => {
    expect(verdict({ D: 2 })).toBe("แก้ก่อนส่ง");
  });

  it("rewrites below 60", () => {
    expect(verdict({ ...all(2.5), A: 3 })).toBe("เขียนใหม่");
  });

  it("goes back to the customer when the proposal does not understand them", () => {
    expect(verdict({ A: 2 })).toBe("กลับไปคุยลูกค้า");
    expect(verdict(all(4.5), false, { needsCustomer: true })).toBe("กลับไปคุยลูกค้า");
  });

  it("holds it when the co-decision-maker would not go on", () => {
    expect(verdict(all(4.5), false, { q1: { answer: "ไม่ไป", reason: "ไม่เห็นความคุ้ม" } })).toBe("แก้ก่อนส่ง");
  });
});

const story = (): ProposalDoc => ({
  ...newProposal("ร้านไม้ดี", "2026-12-13"),
  subject: "ระบบสั่งตัดไม้ ที่ออกแบบจากวิธีทำงานของร้านไม้ดี",
  points: [{ id: "p1", title: "งานขาย", problem: "ใบสั่งอยู่ในแชต", feature: "ใบสั่งในระบบ", outcome: "ไม่ตกหล่น" }],
  facts: { ...emptyFacts(), meeting: { who: "คุณมานี", date: "2026-12-01" }, customerShort: "ร้านไม้ดี", ourShort: "ทีมเรา" },
  onePager: { ...emptyOnePager(), summary: "ร้านไม้ดีกำลังเปิดสาขาใหม่", heard: ["ตัดไม้ผิดขนาดบ่อย"], nextStep: "นัดดูเดโม" },
});

describe("what the reviewer reads", () => {
  it("is the paper in its order", () => {
    const text = proposalText(story());
    const at = ["เรื่อง", "สรุป", "สิ่งที่เราได้รับฟังจากคุณมานี", "ขั้นตอนถัดไป", "รายละเอียดแต่ละงาน", "งานขาย"].map((t) => text.indexOf(t));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it("knows when the proposal changed after the review", () => {
    const doc = story();
    const reviewed = { ...doc, review: { at: "2026-12-13T10:00:00Z", revision: reviewRevision(doc), review: combineRuns([run()], false, []) } };
    expect(isStale(reviewed)).toBe(false);
    expect(isStale({ ...reviewed, onePager: { ...reviewed.onePager, summary: "ข้อความใหม่" } })).toBe(true);
  });

  it("reads an older proposal as never reviewed", () => {
    const old = { ...newProposal("x", "2026-12-13") } as Record<string, unknown>;
    delete old.review;
    expect(parseProposal(old, "2026-12-13")!.review).toBeNull();
  });
});

describe("the quotation brief", () => {
  it("is empty without a quotation", () => {
    expect(quoteBrief(null)).toBe("");
  });

  it("names the quotation and its total", () => {
    const q = { ...newDoc([], "ร้านไม้ดี", "2026-12-13"), quoteNo: "SQP-0009" };
    const brief = quoteBrief(q);
    expect(brief).toContain("SQP-0009");
    expect(brief).toContain("รวมทั้งสิ้น");
  });
});
