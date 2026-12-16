import { describe, expect, it } from "vitest";
import { proposalDocx } from "@/lib/proposal-word";
import { newProposal, type ProposalDoc } from "@/lib/proposal";
import { emptyRow, newDoc } from "@/lib/quote";
import type { Shot } from "@/lib/shots";
import { PIXEL, readWord } from "./fixtures/word";
import { emptyFacts } from "@/lib/proposal-facts";
import { emptyOnePager } from "@/lib/proposal-onepager";
import { newGrowth } from "@/lib/proposal-growth";

/**
 * Case #27: the proposal as a Word file — ProposalPrint's switches hold in the
 * .docx exactly as they do on paper.
 */
const shots: Shot[] = [
  { path: "a.png", name: "รายการสินค้า", parent: null, index: 0, url: "https://x/a.png", from: null, via: null },
  { path: "b.png", name: "ตะกร้า", parent: null, index: 1, url: "https://x/b.png", from: "รายการสินค้า", via: "หยิบใส่ตะกร้า" },
];
const art = {
  logo: null,
  shots: new Map(shots.map((s) => [s.url, { data: PIXEL, type: "png" as const, width: 4, height: 3 }])),
};
const quote = { ...newDoc([], "Mabuchi", "2026-10-14"), quoteNo: "SQP-0001" };

function proposal(over: Partial<ProposalDoc> = {}): ProposalDoc {
  return {
    ...newProposal("Mabuchi", "2026-10-14"),
    proposalNo: "PRP-0003",
    screenDocs: { ตะกร้า: { does: "รวมสินค้าที่เลือก", how: "- กดหยิบใส่ตะกร้า\n- ตรวจจำนวน", result: "" } },
    excluded: ["เชื่อมต่อ ERP"],
    ...over,
  };
}

describe("the proposal as a Word file", () => {
  it("walks every step with its manual, numbered under the step", async () => {
    const { header, body, pictures } = await readWord(proposalDocx(proposal(), quote, shots, art));
    expect(header).toContain("ข้อเสนอโครงการ");
    expect(header).toContain("PRP-0003");
    expect(body).toContain("ขั้นตอนที่ 2");
    expect(body).toContain("จากหน้า “รายการสินค้า” กด “หยิบใส่ตะกร้า” → ตะกร้า");
    expect(body).toContain("2.1\tกดหยิบใส่ตะกร้า");
    expect(body).toContain("2.2\tตรวจจำนวน");
    expect(body).toContain("เชื่อมต่อ ERP");
    expect(pictures.body).toBe(2);
  });

  it("keeps the walk but packs no picture when the screenshots are switched off", async () => {
    const { body, pictures } = await readWord(proposalDocx(proposal({ showShots: false }), quote, shots, art));
    expect(body).toContain("รวมสินค้าที่เลือก");
    expect(pictures.body).toBe(0);
  });

  it("names the quotation in the header and the price section only while the switch is on", async () => {
    const on = await readWord(proposalDocx(proposal(), quote, [], art));
    const off = await readWord(proposalDocx(proposal({ showQuoteRef: false }), quote, [], art));
    expect(on.header).toContain("อ้างถึงใบเสนอราคา :");
    expect(on.body).toContain("ตามใบเสนอราคาเลขที่ SQP-0001");
    expect(off.header).not.toContain("SQP-0001");
    expect(off.body).not.toContain("ราคาและเงื่อนไขการชำระเงิน");
  });

  it("leaves the build time out when the quotation counts no man-days", async () => {
    const byUnit = { ...quote, rows: [{ ...emptyRow(), name: "ค่าพัฒนาระบบ", pricing: "unit" as const, qty: 1, unitPrice: 450_000 }] };
    const { body } = await readWord(proposalDocx(proposal(), byUnit, [], art));
    expect(body).not.toContain("วันทำการ");
    expect(body).toContain("ตรวจรับหลังส่งมอบ");
  });
});

describe("the short proposal as a Word file", () => {
  const modules = [
    { id: "m1", name: "ระบบขายหน้าร้าน", parts: [{ id: "p1", name: "ตะกร้าสินค้า", points: ["รวมสินค้าที่เลือก"], screens: ["ตะกร้า"] }] },
  ];

  it("states the scope by module, walks no screen and packs no picture", async () => {
    const { body, pictures } = await readWord(proposalDocx(proposal({ short: true, modules }), quote, shots, art));
    expect(body).toContain("ขอบเขตงาน");
    expect(body).toContain("ระบบขายหน้าร้าน");
    expect(body).toContain("1.1");
    expect(body).toContain("รวมสินค้าที่เลือก");
    expect(body).not.toContain("ขั้นตอนที่ 2");
    expect(pictures.body).toBe(0);
  });
});

/** Case #49: blank lines left in a part's points are no bullets in the Word file either. */
describe("blank lines in a part's points, as a Word file", () => {
  const withPoints = (points: string[]) =>
    proposal({ short: true, modules: [{ id: "m1", name: "งานจัดส่ง", parts: [{ id: "p1", name: "ระบบสืบค้นเอกสาร", points, screens: [] }] }] });

  it("packs no empty bullet for them", async () => {
    const blank = await readWord(proposalDocx(withPoints(["ค้นหาเอกสาร", "", "  ", "ส่งออกผลการค้นหา", ""]), quote, shots, art));
    const clean = await readWord(proposalDocx(withPoints(["ค้นหาเอกสาร", "ส่งออกผลการค้นหา"]), quote, shots, art));
    expect(blank.body).toBe(clean.body);
  });
});

describe("the current situation as a Word file", () => {
  it("writes the intro, then each dashed point as its own numbered paragraph", async () => {
    const word = await readWord(
      proposalDocx(proposal({ context: "ปัญหาที่พบ (Pain Points)\n- ขาดเครื่องมือ\n- ข้อมูลกระจัดกระจาย" }), quote, shots, art)
    );
    expect(word.body).toContain("ปัญหาที่พบ (Pain Points)\nขาดเครื่องมือ\nข้อมูลกระจัดกระจาย\n");
    expect(word.body).not.toContain("- ขาดเครื่องมือ");
    // The numbering sits in the point's own paragraph.
    expect(word.bodyXml).toMatch(/<w:p><w:pPr>(?:(?!<\/w:p>).)*<w:numPr>(?:(?!<\/w:p>).)*ขาดเครื่องมือ/);
  });

  it("numbers a second list from 1 again", async () => {
    const word = await readWord(proposalDocx(proposal({ context: "- ก\nสรุป\n- ข", excluded: [] }), quote, shots, art));
    const numIds = [...word.bodyXml.matchAll(/<w:numId w:val="(\d+)"\/>/g)].map((m) => m[1]);
    expect(numIds).toHaveLength(2);
    expect(numIds[0]).not.toBe(numIds[1]);
  });
});

/** The first page in the Word file: same sections and order as the paper. Invented sample. */
function story(demoCase = ""): ProposalDoc {
  return proposal({
    context: "ก่อนมีระบบ งานจดในสมุด",
    points: [{ id: "p1", title: "งานขาย", problem: "ใบสั่งอยู่ในแชต", feature: "ใบสั่งในระบบ", outcome: "ไม่ตกหล่น" }],
    modules: [{ id: "m1", name: "Module: Sales (งานขาย)", parts: [{ id: "a", name: "ใบสั่งตัด", points: ["บันทึกใบสั่ง"], screens: [] }] }],
    facts: {
      ...emptyFacts(),
      meeting: { who: "คุณมานี", date: "2026-12-01" },
      customerShort: "ร้านไม้ดี",
      ourShort: "ทีมเรา",
      demoReady: ["สั่งตัดโต๊ะ 1 ตัว"],
      rollout: [{ modules: ["งานขาย"], when: "", label: "" }],
    },
    onePager: {
      ...emptyOnePager(),
      summary: "ร้านไม้ดีกำลังเปิดสาขาใหม่",
      heard: ["ตัดไม้ผิดขนาดบ่อย"],
      criteria: "ใช้ง่าย",
      compare: [{ topic: "งานสั่งตัด", today: "จดในสมุด", start: "สั่งตัดจากหน้าจอ" }],
      hardest: { title: "สั่งตัดโต๊ะ 1 ตัว", steps: ["เลือกขนาด", "ระบบคำนวณไม้", "ส่งให้ช่าง"], demoCase },
      whyUs: [{ lead: "เดโมพร้อม", text: "เห็นงานจริง" }],
      lowRisk: [{ lead: "รายเดือน", text: "ดูใบเสนอราคา" }],
      excludedShort: "งานบัญชี",
      nextStep: "นัดคุณมานีดูเดโม",
      service: ["ติดตั้งบนเครื่องของร้าน"],
    },
  });
}

describe("the first page in the Word file", () => {
  it("carries the sections in the paper's order, then a new page", async () => {
    const { body, bodyXml } = await readWord(proposalDocx(story(), quote, shots, art));
    const at = ["สรุป", "สิ่งที่เราได้รับฟังจากคุณมานี (1 ธ.ค. 2569)", "สิ่งที่คุณมานีให้ความสำคัญ:", "เทียบระหว่างใช้วิธีเดิมต่อไป กับเริ่มใช้ระบบตอนนี้", "ถ้าใช้วิธีเดิมต่อไป", "เมื่อเริ่มใช้ระบบใหม่", "งานที่ยากที่สุดของร้านไม้ดี และระบบช่วยได้อย่างไร", "ทำไมต้องเป็น ทีมเรา", "เริ่มต้นได้โดยมีความเสี่ยงน้อย", "ไม่รวมในข้อเสนอนี้:", "(รายการทั้งหมดอยู่ท้ายขอบเขตงาน)", "ขั้นตอนถัดไป:", "รายละเอียดแต่ละงาน", "\nขอบเขตงาน\n", "การติดตั้งและบริการ"].map((t) => body.indexOf(t));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    expect(body).not.toContain("สภาพการทำงานในปัจจุบัน");
    expect(bodyXml).toContain("<w:pageBreakBefore/>");
    expect(body).toContain("ลำดับแรก");
  });

  it("offers to try a case only when it is ready", async () => {
    expect((await readWord(proposalDocx(story(), quote, shots, art))).body).not.toContain("ทดลองใช้ได้จริงในเดโม");
    expect((await readWord(proposalDocx(story("สั่งตัดโต๊ะ 1 ตัว"), quote, shots, art))).body).toContain("ทดลองใช้ได้จริงในเดโม");
  });

  it("prints a row's title above its problem", async () => {
    const { body } = await readWord(proposalDocx(story(), quote, shots, art));
    expect(body).toContain("งานขาย\nใบสั่งอยู่ในแชต");
  });
});

describe("the Word file like the owner's v20", () => {
  const v20 = (over: Partial<ProposalDoc> = {}): ProposalDoc => ({
    ...story(),
    customerAttn: "คุณมานี ใจดี",
    customerName: "บริษัท ร้านไม้ดี จำกัด",
    customerAddress: "9 ถนนตัวอย่าง",
    customerPhone: "02 000 0000",
    presentedBy: "นายสมมุติ ทดสอบ",
    brand: { ...story().brand, name: "บริษัท ทีมเรา จำกัด", address: "1 ถนนตัวอย่าง", taxId: "0000000000000", tagline: "ทำระบบตามงานจริง" },
    ...over,
  });
  const count = (s: string, x: string) => s.split(x).length - 1;

  it("tops every page with the number, the date and the customer", async () => {
    const { header, body } = await readWord(proposalDocx(v20(), quote, shots, art));
    expect(header).toContain("เลขที่ : PRP-0003 · วันที่ : 14/10/2569");
    expect(header).toContain("เรียน : คุณมานี ใจดี · บริษัท ร้านไม้ดี จำกัด");
    expect(header).not.toContain("ที่อยู่ :");
    expect(body).toContain("9 ถนนตัวอย่าง");
    expect(body).toContain("นำเสนอโดย นายสมมุติ ทดสอบ");
  });

  it("numbers the pages in the footer, page one with our address", async () => {
    const { footer, footerXml, bodyXml } = await readWord(proposalDocx(v20(), quote, shots, art));
    expect(footerXml).toContain("NUMPAGES");
    expect(footerXml).toMatch(/PAGE\b/);
    expect(footer).toContain("บริษัท ทีมเรา จำกัด · 1 ถนนตัวอย่าง · เลขผู้เสียภาษี 0000000000000");
    expect(footer).toContain("บริษัท ทีมเรา จำกัด · ทำระบบตามงานจริง");
    expect(bodyXml).toContain("<w:titlePg/>");
  });

  it("ticks every outcome", async () => {
    expect((await readWord(proposalDocx(v20(), quote, shots, art))).body).toContain("✓ ไม่ตกหล่น");
  });

  it("adds page 3 between the detail and the scope, with the hardware only for the customer's own server", async () => {
    const d = v20();
    const without = (await readWord(proposalDocx({ ...d, growth: newGrowth(d) }, quote, shots, art))).body;
    const at = ["รายละเอียดแต่ละงาน", "ระบบเดียว ที่โตไปกับร้านไม้ดี", "\nขอบเขตงาน\n"].map((x) => without.indexOf(x));
    expect(at.every((i) => i >= 0)).toBe(true);
    expect([...at].sort((a, b) => a - b)).toEqual(at);
    for (const x of ["วางรากฐานด้วย 1 โมดูลหลัก", "รวมในข้อเสนอนี้", "ต่อยอด AI สู่การทำงานจริง", "รวมในค่าบริการรายเดือนแล้ว", "พัฒนาต่อเนื่อง ปรับได้เสมอ", "ขยายโมดูลใหม่ ครอบคลุมทุกส่วนงาน", "เสนอราคาแยกเมื่อพร้อม", "Business Data Platform", "นอกจากการขยายโมดูลใหม่ ทุกอย่างรวมในค่าบริการรายเดือน"]) {
      expect(without).toContain(x);
    }
    expect(without).not.toContain("ลงทุนฮาร์ดแวร์");
    expect(without).not.toContain("สิ่งที่ลูกค้าต้องจัดเตรียม");
    const own = (await readWord(proposalDocx({ ...d, growth: { ...newGrowth(d), hardware: { users: 20, price: 80000 } } }, quote, shots, art))).body;
    expect(own).toContain("ลงทุนฮาร์ดแวร์ของร้านไม้ดีเอง ได้อะไรกลับมา");
    expect(own).toContain("ประมาณ 80,000 บาท");
    expect(own).toContain("สิ่งที่ลูกค้าต้องจัดเตรียม:");
  });

  it("names modules Thai first, numbers installation after them, and says once what is not included", async () => {
    const { body } = await readWord(proposalDocx(v20({ excluded: ["งานบัญชี", "ขายออนไลน์"] }), null, shots, art));
    expect(body).toContain("งานขาย (Sales)");
    expect(body).toContain("2  การติดตั้งและบริการ");
    expect(count(body, "ไม่รวมในเฟสนี้:")).toBe(1);
    expect(body).not.toContain("สิ่งที่ไม่รวมในเฟสนี้");
    expect(body).not.toContain("ราคาและเงื่อนไขการชำระเงิน");
  });
});

describe("the classic layout in the Word file", () => {
  it("prints the proposal as before: no page 1, no page 3, the opening and the closing", async () => {
    const d = story();
    const both = { ...d, growth: newGrowth(d), context: "ทุกวันนี้จดในสมุด" };
    const fresh = (await readWord(proposalDocx(both, quote, shots, art))).body;
    expect(fresh).toContain("สิ่งที่เราได้รับฟังจากคุณมานี");
    const classic = (await readWord(proposalDocx({ ...both, layout: "classic" }, quote, shots, art))).body;
    expect(classic).not.toContain("สิ่งที่เราได้รับฟังจากคุณมานี");
    expect(classic).not.toContain("ระบบเดียว ที่โตไปกับ");
    expect(classic).toContain("ทุกวันนี้จดในสมุด");
  });
});
