import { describe, expect, it } from "vitest";
import { newProposal, parseProposal, type ProposalDoc } from "@/lib/proposal";
import { emptyFacts } from "@/lib/proposal-facts";
import {
  applyPhraseRules,
  emptyOnePager,
  hasOnePager,
  onePagerChecks,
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
