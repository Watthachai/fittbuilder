import { describe, expect, it } from "vitest";
import { emptyFacts } from "@/lib/proposal-facts";
import { buildFactsUser, parseFactsAnswer } from "@/lib/proposal-facts-write";

/** The questions round before writing: what the AI is told, and what of its answer is kept. */

const input = (over: Partial<Parameters<typeof buildFactsUser>[0]> = {}) => ({
  projectName: "ระบบสั่งตัดไม้",
  customerName: "บริษัท ร้านไม้ดี จำกัด",
  brandName: "บริษัท ทีมเรา จำกัด",
  brd: "",
  prd: "",
  voice: "",
  orgContext: "",
  screens: [{ name: "สั่งตัด", note: "" }],
  journey: [],
  modules: ["งานขาย"],
  facts: emptyFacts(),
  excluded: [],
  ...over,
});

describe("what the questions round is told", () => {
  it("tells it not to suggest a field the person declined", () => {
    const user = buildFactsUser(input({ facts: { ...emptyFacts(), declined: ["numbers"] } }));
    expect(user).toMatch(/ตัวเลขที่ลูกค้าพูดเอง[^\n]*ห้ามเสนอ/);
  });

  it("clips a long BRD", () => {
    expect(buildFactsUser(input({ brd: "ก".repeat(10_000) }))).toContain("(ตัดทอน)");
  });

  it("lists what is already known", () => {
    expect(buildFactsUser(input({ facts: { ...emptyFacts(), currentSystem: "จดในสมุด" } }))).toContain("จดในสมุด");
  });
});

describe("reading its answer", () => {
  it("drops a suggestion for a declined field", () => {
    const raw = JSON.stringify({ suggestions: { numbers: ["4 เดือน"], deadline: "ต้นปี" }, questions: [] });
    const out = parseFactsAnswer(raw, { ...emptyFacts(), declined: ["numbers"] })!;
    expect(out.suggestions).toEqual({ deadline: "ต้นปี" });
  });

  it("keeps at most 7 questions and numbers them", () => {
    const questions = Array.from({ length: 9 }, (_, i) => ({ path: "criteria", question: `ข้อ ${i}`, options: [], multi: false, why: "" }));
    const out = parseFactsAnswer(JSON.stringify({ suggestions: {}, questions }), emptyFacts())!;
    expect(out.questions).toHaveLength(7);
    expect(out.questions[0].id).toBe("q-1");
  });

  it("drops a question about a field that does not exist", () => {
    const raw = JSON.stringify({ suggestions: {}, questions: [{ path: "colour", question: "สีอะไร", options: [], multi: false, why: "" }] });
    expect(parseFactsAnswer(raw, emptyFacts())!.questions).toEqual([]);
  });

  it("is nothing when the answer is not JSON", () => {
    expect(parseFactsAnswer("not json", emptyFacts())).toBeNull();
  });
});
