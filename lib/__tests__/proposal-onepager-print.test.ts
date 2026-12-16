import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ProposalPrint from "@/components/studio/ProposalPrint";
import { newProposal, type ProposalDoc } from "@/lib/proposal";
import { emptyFacts } from "@/lib/proposal-facts";
import { emptyOnePager, thaiDateAbbr } from "@/lib/proposal-onepager";
import { newGrowth } from "@/lib/proposal-growth";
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
      "(รายการทั้งหมดอยู่ท้ายขอบเขตงาน)",
      "ขั้นตอนถัดไป:",
      "รายละเอียดแต่ละงาน",
      "ขอบเขตงานมี 2 ส่วน",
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
    const foot = html.slice(html.indexOf("@page fitt-proposal:first"));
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
    const scope = html.slice(html.indexOf("ขอบเขตงานมี"));
    expect(scope.indexOf("งานขาย (Sales)")).toBeGreaterThan(-1);
    expect(scope.indexOf("งานขาย (Sales)")).toBeLessThan(scope.indexOf("สต็อก (Stock)"));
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
    expect(html).not.toContain("@page fitt-proposal");
  });
});

describe("the meeting date", () => {
  it("reads as day, short month, Buddhist year", () => {
    expect(thaiDateAbbr("2026-11-26")).toBe("26 พ.ย. 2569");
    expect(thaiDateAbbr("ไม่ใช่วันที่")).toBe("ไม่ใช่วันที่");
  });
});

describe("the paper like the owner's v20", () => {
  const text = (html: string) => html.replace(/<style[^>]*>[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, "");
  const full = (over: Partial<ProposalDoc> = {}) =>
    story({
      proposalNo: "PRP-9001",
      customerAttn: "คุณมานี ใจดี",
      customerAddress: "9 ถนนตัวอย่าง",
      customerPhone: "02 000 0000",
      brand: { ...story().brand, tagline: "ทำระบบตามงานจริง" },
      ...over,
    });

  it("puts the number and the date on one line", () => {
    expect(text(paper(full()))).toContain("เลขที่ : PRP-9001 · วันที่ : 13/12/2569");
  });

  it("names the customer under the letterhead, on every page", () => {
    const html = paper(full());
    const head = html.slice(html.indexOf("<thead>"), html.indexOf("</thead>"));
    expect(text(head)).toContain("เรียน : คุณมานี ใจดี · บริษัท ร้านไม้ดี จำกัด");
  });

  it("keeps the address and phone on page one without saying เรียน twice", () => {
    const t = text(paper(full()));
    expect(t).toMatch(/ที่อยู่ :\s*9 ถนนตัวอย่าง/);
    expect(t).toMatch(/โทร\. :\s*02 000 0000/);
    expect(t.split("เรียน :").length - 1).toBe(1);
  });

  it("keeps a company name with control characters inside its footer string", () => {
    // A CSS string ends at any newline — \f and \r as well as \n. A brand name
    // carrying one must not close the string and add rules of its own.
    const evil = "ทีมเรา\f} body { display: none } @page x { \u2028";
    const html = paper(full({ brand: { ...story().brand, name: evil, tagline: "ทำระบบ" } }));
    const css = html.slice(html.indexOf("<style>") + 7, html.indexOf("</style>"));
    expect(css).not.toMatch(/[\u0000-\u001f\u007f\u2028\u2029]/);
    // with every string literal taken out, nothing of the name is left as CSS
    expect(css.replace(/"(?:[^"\\]|\\.)*"/g, '""')).not.toContain("display: none");
  });

  it("names the presenter on the นำเสนอโดย line", () => {
    expect(text(paper(full({ presentedBy: "นายสมมุติ ทดสอบ" })))).toContain("นำเสนอโดย นายสมมุติ ทดสอบ");
  });

  it("prints the footers and the page numbers in the page margin", () => {
    const html = paper(full());
    expect(html).toContain('"หน้า " counter(page) " / " counter(pages)');
    expect(html.slice(html.indexOf("@page fitt-proposal:first"))).toContain("เลขผู้เสียภาษี 0000000000000");
    expect(html).toContain("บริษัท ทีมเรา จำกัด · ทำระบบตามงานจริง");
  });

  it("ticks every outcome", () => {
    expect(paper(full()).split('class="p-ok"').length - 1).toBe(2);
  });

  it("has no page 3 until one is added", () => {
    expect(paper(full())).not.toContain("Business Data Platform");
  });

  it("adds page 3 between the detail and the scope", () => {
    const d = full();
    const t = text(paper({ ...d, growth: newGrowth(d) }));
    const at = ["รายละเอียดแต่ละงาน", "ระบบเดียว ที่โตไปกับร้านไม้ดี", "ขอบเขตงานมี 2 ส่วน"].map((x) => t.indexOf(x));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    for (const x of ["วางรากฐานด้วย 2 โมดูลหลัก", "รวมในข้อเสนอนี้", "ต่อยอด AI สู่การทำงานจริง", "รวมในค่าบริการรายเดือนแล้ว", "พัฒนาต่อเนื่อง ปรับได้เสมอ", "ขยายโมดูลใหม่ ครอบคลุมทุกส่วนงาน", "เสนอราคาแยกเมื่อพร้อม", "คลังข้อมูล", "Business Data Platform", "นอกจากการขยายโมดูลใหม่ ทุกอย่างรวมในค่าบริการรายเดือน"]) {
      expect(t).toContain(x);
    }
  });

  it("prints the hardware and what the customer prepares only for the customer's own server", () => {
    const d = full();
    const none = text(paper({ ...d, growth: newGrowth(d) }));
    expect(none).not.toContain("ลงทุนฮาร์ดแวร์");
    expect(none).not.toContain("สิ่งที่ลูกค้าต้องจัดเตรียม");
    const own = text(paper({ ...d, growth: { ...newGrowth(d), hardware: { users: 20, price: 80000 } } }));
    expect(own).toContain("ลงทุนฮาร์ดแวร์ของร้านไม้ดีเอง ได้อะไรกลับมา");
    expect(own).toContain("ประมาณ 80,000 บาท");
    expect(own).toContain("สิ่งที่ลูกค้าต้องจัดเตรียม:");
  });

  it("opens the scope with its parts and names each module Thai first", () => {
    const t = text(paper(full()));
    expect(t).toContain("ขอบเขตงานมี 2 ส่วน ได้แก่ งานขาย และสต็อก เรียงตามลำดับการเปิดใช้งาน");
    expect(t).toContain("งานขาย (Sales)");
    expect(t).not.toContain("Module: Sales");
  });

  it("numbers installation and service after the modules, then says once what is not included", () => {
    const html = paper(full());
    expect(html).toContain('<span class="p-n">3</span> การติดตั้งและบริการ');
    const t = text(html);
    expect(t.split("ไม่รวมในเฟสนี้:").length - 1).toBe(1);
    expect(t).not.toContain("สิ่งที่ไม่รวมในเฟสนี้");
    expect(t.indexOf("ไม่รวมในเฟสนี้:")).toBeGreaterThan(t.indexOf("การติดตั้งและบริการ"));
  });

  it("prints the price section only with a quotation number", () => {
    expect(text(paper(full()))).not.toContain("ราคาและเงื่อนไขการชำระเงิน");
    expect(text(paper(full({ quoteNo: "QT-1" })))).toContain("ตามใบเสนอราคาเลขที่ QT-1");
  });
});
