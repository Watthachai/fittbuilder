import { describe, expect, it } from "vitest";
import { newProposal, parseProposal, type ProposalDoc } from "@/lib/proposal";
import { emptyFacts } from "@/lib/proposal-facts";
import {
  applyPhraseRules,
  emptyOnePager,
  hasOnePager,
  LINE_BUDGETS,
  onePagerChecks,
  pageOneLabels,
  sectionsOver,
  type OnePager,
} from "@/lib/proposal-onepager";

/** The first page as data, its line budgets, and what code checks after writing. Invented sample. */

const page = (over: Partial<OnePager> = {}): OnePager => ({
  ...emptyOnePager(),
  summary: "ร้านไม้ดีกำลังเปิดสาขาใหม่ เราเสนอระบบสั่งตัดไม้",
  heard: ["ตัดไม้ผิดขนาดบ่อย"],
  criteria: "ใช้ง่าย · ไม่เพิ่มงานคีย์",
  compare: [{ topic: "งานสั่งตัด", today: "จดในสมุด", start: "สั่งตัดจากหน้าจอ" }],
  hardest: { title: "สั่งตัดโต๊ะ 1 ตัว", steps: ["เลือกขนาด", "ระบบคำนวณไม้", "ส่งให้ช่าง"], demoCase: "" },
  whyUs: [{ lead: "เดโมของร้านพร้อม", text: "ลองดูได้ก่อนตัดสินใจ" }],
  lowRisk: [{ lead: "บริการรายเดือน", text: "ไม่ต้องจ่ายก้อนใหญ่ (ดูใบเสนอราคา)" }],
  excludedShort: "งานบัญชี",
  nextStep: "นัดคุณมานีดูเดโม",
  ...over,
});

const doc = (over: Partial<ProposalDoc> = {}): ProposalDoc => ({
  ...newProposal("ร้านไม้ดี", "2026-12-01"),
  modules: [{ id: "m1", name: "Module: Sales (งานขาย)", parts: [] }],
  facts: { ...emptyFacts(), demoReady: ["สั่งตัดโต๊ะ 1 ตัว"], rollout: [{ modules: ["งานขาย"], when: "", label: "" }] },
  onePager: page(),
  ...over,
});

describe("a proposal saved before page 1 existed", () => {
  it("reads with an empty page 1 and untitled points", () => {
    const old = { ...newProposal("ร้านไม้ดี", "2026-12-01"), points: [{ id: "p1", problem: "ช้า", feature: "เร็ว", outcome: "ดี" }] } as Record<string, unknown>;
    delete old.onePager;
    const parsed = parseProposal(old, "2026-12-01")!;
    expect(parsed.onePager).toEqual(emptyOnePager());
    expect(hasOnePager(parsed)).toBe(false);
    expect(parsed.points[0].title).toBe("");
  });

  it("has page 1 once its summary is written", () => {
    expect(hasOnePager(doc())).toBe(true);
  });
});

describe("line budgets", () => {
  it("names the sections taller than their budget", () => {
    expect(sectionsOver([{ id: "heard", px: 6 * 22 }, { id: "summary", px: 2 * 22 }], 22)).toEqual([{ id: "heard", lines: 6, budget: 5 }]);
  });
});

describe("the printed labels", () => {
  it("read as polite, complete phrases", () => {
    const f = { ...emptyFacts(), meeting: { who: "คุณมานี", date: "2026-12-01" }, customerShort: "ร้านไม้ดี", ourShort: "ทีมเรา" };
    const l = pageOneLabels(f);
    expect(l.heard).toBe("สิ่งที่เราได้รับฟังจากคุณมานี (1 ธ.ค. 2569)");
    expect(l.criteria).toBe("สิ่งที่คุณมานีให้ความสำคัญ:");
    expect(l.compare).toBe("เทียบระหว่างใช้วิธีเดิมต่อไป กับเริ่มใช้ระบบตอนนี้");
    expect(l.compareHeads).toEqual(["หัวข้อ", "ถ้าใช้วิธีเดิมต่อไป", "เมื่อเริ่มใช้ระบบใหม่"]);
    expect(l.hardest).toBe("งานที่ยากที่สุดของร้านไม้ดี และระบบช่วยได้อย่างไร");
    expect(l.hardestCase("สั่งตัดโต๊ะ 1 ตัว", true)).toBe("ตัวอย่าง: สั่งตัดโต๊ะ 1 ตัว — ทดลองใช้ได้จริงในเดโม");
    expect(l.hardestCase("สั่งตัดโต๊ะ 1 ตัว", false)).toBe("ตัวอย่าง: สั่งตัดโต๊ะ 1 ตัว");
    expect(l.whyUs).toBe("ทำไมต้องเป็น ทีมเรา");
    expect(l.lowRisk).toBe("เริ่มต้นได้โดยมีความเสี่ยงน้อย");
    // the full list is now at the end of the scope, after page 3 (the owner's v20)
    expect(l.excluded("งานบัญชี")).toBe("ไม่รวมในข้อเสนอนี้: งานบัญชี (รายการทั้งหมดอยู่ท้ายขอบเขตงาน)");
    expect(l.nextStep).toBe("ขั้นตอนถัดไป:");
  });

  it("leaves out the date when the meeting has none", () => {
    expect(pageOneLabels({ ...emptyFacts(), meeting: { who: "คุณมานี", date: "" } }).heard).toBe("สิ่งที่เราได้รับฟังจากคุณมานี");
  });
});

describe("4 reasons why us", () => {
  it("share a row with the 4 low-risk points, so they get the same lines", () => {
    expect(LINE_BUDGETS.whyUs).toBe(LINE_BUDGETS.lowRisk);
  });
});

describe("phrase rules", () => {
  it("change every field they match and say how many", () => {
    const { onePager, changed } = applyPhraseRules(page({ summary: "ทำมา 36 ปี", heard: ["ใช้ระบบเดิมมา 36 ปี"] }), [{ from: "36 ปี", to: "หลายสิบปี" }]);
    expect(onePager.summary).toBe("ทำมา หลายสิบปี");
    expect(onePager.heard[0]).toBe("ใช้ระบบเดิมมา หลายสิบปี");
    expect(changed).toBe(2);
  });
});

describe("checks after writing", () => {
  it("passes a clean page", () => {
    expect(onePagerChecks(doc())).toEqual([]);
  });

  it("flags a forbidden word", () => {
    const d = doc({ facts: { ...doc().facts, forbidden: ["ตัวเลขกำไร"] }, onePager: page({ summary: "เห็นตัวเลขกำไรทันที" }) });
    expect(onePagerChecks(d).map((c) => c.kind)).toEqual(["forbidden"]);
  });

  it("flags a promise to try a case nobody can press", () => {
    const d = doc({ onePager: page({ nextStep: "นัดดูเดโม ลองกดได้จริง" }) });
    expect(onePagerChecks(d).map((c) => c.kind)).toEqual(["demo"]);
  });

  it("lets the word try stand for a case that is ready", () => {
    const d = doc({ onePager: page({ nextStep: "นัดลองเคสสั่งตัดโต๊ะ", hardest: { ...page().hardest, demoCase: "สั่งตัดโต๊ะ 1 ตัว" } }) });
    expect(onePagerChecks(d)).toEqual([]);
  });

  it("flags a price on page 1", () => {
    const d = doc({ onePager: page({ lowRisk: [{ lead: "ราคา", text: "เดือนละ 25,000 บาท" }] }) });
    expect(onePagerChecks(d).map((c) => c.kind)).toEqual(["money"]);
  });

  it("flags an absolute word", () => {
    const d = doc({ onePager: page({ summary: "ช่วยได้ทุกงาน" }) });
    expect(onePagerChecks(d).map((c) => c.kind)).toEqual(["absolute"]);
  });

  it("flags a module left out of the rollout", () => {
    const d = doc({ modules: [...doc().modules, { id: "m2", name: "Module: Stock (สต็อก)", parts: [] }] });
    const checks = onePagerChecks(d);
    expect(checks.map((c) => c.kind)).toEqual(["coverage"]);
    expect(checks[0].text).toContain("สต็อก");
  });
});

/**
 * "แบบเดิม": a team not used to the first page yet can keep the proposal as it
 * was. Switching only hides page 1 (and page 3); what was written stays, so
 * switching back brings it back.
 */
describe("the classic layout", () => {
  it("is not the default for a new proposal", () => {
    expect(newProposal("ร้านไม้ดี", "2026-12-01").layout).toBe("new");
  });

  it("is not what a proposal saved before the switch opens in", () => {
    const old = { ...newProposal("ร้านไม้ดี", "2026-12-01") } as Record<string, unknown>;
    delete old.layout;
    expect(parseProposal(old, "2026-12-01")!.layout).toBe("new");
  });

  it("stays chosen once saved", () => {
    expect(parseProposal({ ...doc(), layout: "classic" }, "2026-12-01")!.layout).toBe("classic");
  });

  it("prints no page 1, yet keeps what page 1 says", () => {
    const classic = doc({ layout: "classic" });
    expect(hasOnePager(classic)).toBe(false);
    expect(classic.onePager.summary).not.toBe("");
    expect(hasOnePager({ ...classic, layout: "new" })).toBe(true);
  });
});
