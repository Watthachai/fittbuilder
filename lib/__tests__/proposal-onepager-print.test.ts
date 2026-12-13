import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ProposalPrint from "@/components/studio/ProposalPrint";
import { newProposal, type ProposalDoc } from "@/lib/proposal";
import { emptyFacts } from "@/lib/proposal-facts";
import { emptyOnePager, thaiDateAbbr } from "@/lib/proposal-onepager";
import type { Shot } from "@/lib/shots";

/**
 * The proposal with a first page: the reference's 11 sections on page one,
 * then the detail table, the scope in rollout order, installation and service.
 * Invented sample — a furniture maker.
 */

const shots: Shot[] = [{ path: "a.png", name: "สั่งตัด", parent: null, index: 0, url: "https://x/a.png", from: null, via: null }];

function story(over: Partial<ProposalDoc> = {}): ProposalDoc {
  return {
    ...newProposal("ร้านไม้ดี", "2026-12-13"),
    subject: "ระบบสั่งตัดไม้ ที่ออกแบบจากวิธีทำงานของร้านไม้ดี",
    customerName: "บริษัท ร้านไม้ดี จำกัด",
    brand: { ...newProposal("x", "2026-12-13").brand, name: "บริษัท ทีมเรา จำกัด", address: "1 ถนนตัวอย่าง", taxId: "0000000000000" },
    context: "ก่อนมีระบบ งานจดในสมุด",
    points: [
      { id: "p1", title: "งานขาย", problem: "ใบสั่งอยู่ในแชต", feature: "ใบสั่งในระบบ", outcome: "ไม่ตกหล่น" },
      { id: "p2", title: "สต็อก", problem: "ไม้ไม่พอ", feature: "เช็กไม้ทันที", outcome: "รู้ก่อนรับงาน" },
    ],
    excluded: ["งานบัญชี", "ขายออนไลน์"],
    modules: [
      { id: "m2", name: "Module: Stock (สต็อก)", parts: [{ id: "a", name: "คลังไม้", points: ["ดูไม้คงเหลือ"], screens: [] }] },
      { id: "m1", name: "Module: Sales (งานขาย)", parts: [{ id: "b", name: "ใบสั่งตัด", points: ["บันทึกใบสั่ง"], screens: [] }] },
    ],
    facts: {
      ...emptyFacts(),
      meeting: { who: "คุณมานี", date: "2026-12-01" },
      customerShort: "ร้านไม้ดี",
      ourShort: "ทีมเรา",
      demoReady: ["สั่งตัดโต๊ะ 1 ตัว"],
      rollout: [{ modules: ["งานขาย"], when: "", label: "" }, { modules: ["สต็อก"], when: "", label: "" }],
    },
    onePager: {
      ...emptyOnePager(),
      summary: "ร้านไม้ดีกำลังเปิดสาขาใหม่ เราเสนอระบบสั่งตัดไม้",
      heard: ["ตัดไม้ผิดขนาดบ่อย", "ลูกค้ารอนาน", "ไม้ขาดบ่อย"],
      criteria: "ใช้ง่าย · ไม่เพิ่มงานคีย์",
      compare: [{ topic: "งานสั่งตัด", today: "จดในสมุด", start: "สั่งตัดจากหน้าจอ" }],
      hardest: { title: "สั่งตัดโต๊ะ 1 ตัว", steps: ["เลือกขนาด", "ระบบคำนวณไม้", "ส่งให้ช่าง"], demoCase: "" },
      whyUs: [{ lead: "เดโมของร้านพร้อม", text: "เห็นงานจริงก่อนตัดสินใจ" }],
      lowRisk: [{ lead: "บริการรายเดือน", text: "ไม่ต้องจ่ายก้อนใหญ่ (ดูใบเสนอราคา)" }],
      excludedShort: "งานบัญชี และขายออนไลน์",
      nextStep: "นัดคุณมานีดูเดโม",
      service: ["ติดตั้งบนเครื่องของร้าน"],
    },
    ...over,
  };
}

const paper = (doc: ProposalDoc) => renderToStaticMarkup(createElement(ProposalPrint, { doc, quote: null, shots }));

/** Indexes of each text in the html, to read the order things print in. */
const order = (html: string, texts: string[]) => texts.map((t) => html.indexOf(t));

describe("the first page", () => {
  it("prints the 11 sections in the reference's order, then the rest", () => {
    const html = paper(story());
    const at = order(html, [
      "เรื่อง :",
      "สรุป",
      "สิ่งที่เราได้รับฟังจากคุณมานี (1 ธ.ค. 2569)",
      "สิ่งที่คุณมานีให้ความสำคัญ:",
      "เทียบระหว่างใช้วิธีเดิมต่อไป กับเริ่มใช้ระบบตอนนี้",
      "ถ้าใช้วิธีเดิมต่อไป",
      "เมื่อเริ่มใช้ระบบใหม่",
      "งานที่ยากที่สุดของร้านไม้ดี และระบบช่วยได้อย่างไร",
      "ทำไมต้องเป็น ทีมเรา",
      "เริ่มต้นได้โดยมีความเสี่ยงน้อย",
      "ไม่รวมในข้อเสนอนี้:",
      "(รายการทั้งหมดอยู่ในหน้า 2)",
      "ขั้นตอนถัดไป:",
      "รายละเอียดแต่ละงาน",
      "ขอบเขตงาน",
      "การติดตั้งและบริการ",
    ]);
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
  });

  it("leaves out the old opening, which page one now says", () => {
    expect(paper(story())).not.toContain("สภาพการทำงานในปัจจุบัน");
  });

  it("says a case can be tried only when it is ready", () => {
    expect(paper(story())).not.toContain("ทดลองใช้ได้จริงในเดโม");
    const ready = story({ onePager: { ...story().onePager, hardest: { ...story().onePager.hardest, demoCase: "สั่งตัดโต๊ะ 1 ตัว" } } });
    expect(paper(ready)).toContain("ทดลองใช้ได้จริงในเดโม");
  });

  it("puts our address in the footer, not beside the customer", () => {
    const html = paper(story());
    expect(html).toContain("p-footline");
    const foot = html.slice(html.indexOf("p-footline"));
    expect(foot).toContain("1 ถนนตัวอย่าง");
    expect(html.indexOf("1 ถนนตัวอย่าง")).toBe(html.lastIndexOf("1 ถนนตัวอย่าง"));
  });

  it("prints a row's title above its problem", () => {
    const html = paper(story());
    expect(html).toContain('<strong class="p-row-title">งานขาย</strong>');
    expect(html.indexOf('<strong class="p-row-title">งานขาย</strong>')).toBeLessThan(html.indexOf("ใบสั่งอยู่ในแชต"));
  });
});

describe("the scope after the first page", () => {
  it("lists modules in rollout order with their labels", () => {
    const html = paper(story());
    const scope = html.slice(html.indexOf("ขอบเขตงาน"));
    expect(scope.indexOf("Module: Sales (งานขาย)")).toBeLessThan(scope.indexOf("Module: Stock (สต็อก)"));
    expect(scope).toContain("ลำดับแรก");
    expect(scope).toContain("ตามหลังงานขาย");
  });

  it("keeps the scope and drops the walk in the short edition", () => {
    const html = paper(story({ short: true }));
    expect(html).toContain("ขอบเขตงาน");
    expect(html).not.toContain("ขั้นตอนที่ 1");
  });

  it("walks the screens in the full edition", () => {
    expect(paper(story())).toContain("ขั้นตอนที่ 1");
  });
});

describe("a proposal without a first page", () => {
  it("prints as it always did", () => {
    const html = paper({ ...newProposal("Pace", "2026-10-12"), context: "ก่อนมีระบบ", points: [{ id: "p", title: "", problem: "ช้า", feature: "เร็ว", outcome: "ดี" }] });
    expect(html).toContain("สภาพการทำงานในปัจจุบัน");
    expect(html).toContain("ระบบนี้แก้ปัญหาอะไรให้บ้าง");
    expect(html).not.toContain("p-story");
    expect(html).not.toContain("p-footline");
  });
});

describe("the meeting date", () => {
  it("reads as day, short month, Buddhist year", () => {
    expect(thaiDateAbbr("2026-11-26")).toBe("26 พ.ย. 2569");
    expect(thaiDateAbbr("ไม่ใช่วันที่")).toBe("ไม่ใช่วันที่");
  });
});
