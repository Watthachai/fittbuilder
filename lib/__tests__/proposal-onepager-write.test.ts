import { describe, expect, it } from "vitest";
import { emptyFacts, type DealFacts } from "@/lib/proposal-facts";
import { buildOnePagerUser, parseOnePagerAnswer } from "@/lib/proposal-onepager-write";

/** The first-page writer: what it is given, and what of its answer survives. Invented sample. */

const facts: DealFacts = {
  ...emptyFacts(),
  meeting: { who: "คุณมานี", date: "2026-12-01" },
  heard: ["ตัดไม้ผิดขนาดบ่อย", "ลูกค้ารอนาน"],
  demoReady: ["สั่งตัดโต๊ะ 1 ตัว"],
  whyUs: ["เดโมพร้อม"],
  forbidden: ["ตัวเลขกำไร"],
};

const answer = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    subject: "ระบบสั่งตัดไม้ ที่ออกแบบจากวิธีทำงานของร้านไม้ดี",
    onePager: {
      summary: "ร้านไม้ดีกำลังเปิดสาขาใหม่",
      heard: ["ก", "ข", "ค", "ง", "จ"],
      criteria: "ใช้ง่าย",
      compare: [{ topic: "สั่งตัด", today: "สมุด", start: "หน้าจอ" }],
      hardest: { title: "สั่งตัดโต๊ะ", steps: ["1", "2", "3", "4"], demoCase: "เคส X" },
      whyUs: [{ lead: "เดโมพร้อม", text: "ลองได้" }, { lead: "ไม่มีที่มา", text: "…" }],
      lowRisk: [{ lead: "รายเดือน", text: "ดูใบเสนอราคา" }],
      excludedShort: "งานบัญชี",
      nextStep: "นัดดูเดโม",
      service: ["ติดตั้งให้"],
      sources: {
        summary: ["deadline"],
        "heard.0": ["heard.0"], "heard.1": ["heard.1"], "heard.2": ["heard.0"], "heard.3": ["heard.1"], "heard.4": ["heard.0"],
        "compare.0": ["currentSystem"],
        "whyUs.0": ["whyUs.0"],
        "lowRisk.0": ["pricingModel"],
        "service.0": ["pricingTerms"],
      },
    },
    points: [{ title: "งานขาย", problem: "ช้า", feature: "เร็ว", outcome: "ดี", sources: ["heard.0"] }],
    ...over,
  });

describe("what the first-page writer is given", () => {
  it("carries the confirmed facts and the forbidden words", () => {
    const user = buildOnePagerUser({ projectName: "ระบบสั่งตัดไม้", customerName: "ร้านไม้ดี", brandName: "ทีมเรา", brd: "", prd: "", screens: [], modules: ["งานขาย"], facts, excluded: ["งานบัญชี"] });
    expect(user).toContain("ตัดไม้ผิดขนาดบ่อย");
    expect(user).toContain("ตัวเลขกำไร");
    expect(user).toContain("งานบัญชี");
  });
});

describe("reading its answer", () => {
  it("keeps at most 3 heard and 3 steps", () => {
    const out = parseOnePagerAnswer(answer(), facts)!;
    expect(out.onePager.heard).toEqual(["ก", "ข", "ค"]);
    expect(out.onePager.hardest.steps).toEqual(["1", "2", "3"]);
  });

  it("drops an item with no source and counts it", () => {
    const out = parseOnePagerAnswer(answer(), facts)!;
    expect(out.onePager.whyUs).toEqual([{ lead: "เดโมพร้อม", text: "ลองได้" }]);
    expect(out.dropped).toBe(1);
  });

  it("clears a demo case that is not ready", () => {
    expect(parseOnePagerAnswer(answer(), facts)!.onePager.hardest.demoCase).toBe("");
  });

  it("keeps a demo case that is ready", () => {
    const raw = answer();
    const fixed = raw.replace("เคส X", "สั่งตัดโต๊ะ 1 ตัว");
    expect(parseOnePagerAnswer(fixed, facts)!.onePager.hardest.demoCase).toBe("สั่งตัดโต๊ะ 1 ตัว");
  });

  it("keeps the rows' titles", () => {
    const out = parseOnePagerAnswer(answer(), facts)!;
    expect(out.points[0]).toMatchObject({ title: "งานขาย", problem: "ช้า", feature: "เร็ว", outcome: "ดี" });
    expect(out.subject).toContain("ร้านไม้ดี");
  });

  it("is nothing when nothing survives", () => {
    expect(parseOnePagerAnswer("{}", facts)).toBeNull();
    expect(parseOnePagerAnswer("not json", facts)).toBeNull();
  });
});
