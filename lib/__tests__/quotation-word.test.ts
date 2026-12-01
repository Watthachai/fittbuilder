import { describe, expect, it } from "vitest";
import { quotationDocx } from "@/lib/quotation-word";
import { emptyRow, newDoc, type QuoteDoc } from "@/lib/quote";
import { PIXEL, readWord } from "./fixtures/word";

/**
 * Case #27: the quotation as a Word file someone can keep editing — the same
 * paper the print path produces, read off the same document.
 */
function quote(over: Partial<QuoteDoc> = {}): QuoteDoc {
  const doc = newDoc([], "Mabuchi WMS", "2026-10-14");
  return {
    ...doc,
    quoteNo: "SQP12605-0007",
    customerName: "บริษัท มาบูชิ จำกัด",
    customerAddress: "88 ถนนบางนา\nบางนา กรุงเทพฯ 10260",
    brand: { ...doc.brand, name: "บริษัท ฟิตต์ จำกัด" },
    rows: [
      { ...emptyRow(), name: "รับสินค้าเข้าคลัง", days: 4, note: "สแกนบาร์โค้ด\nพิมพ์ใบรับ" },
      { ...emptyRow(), name: "ค่าบริการรายปี", pricing: "unit", qty: 12, unit: "เดือน", unitPrice: 12_500 },
    ],
    ...over,
  };
}

const NO_ART = { logo: null, shots: new Map() };

describe("the quotation as a Word file", () => {
  it("carries the letterhead on every page and the priced rows in the body", async () => {
    const { header, body } = await readWord(quotationDocx(quote(), [], [], NO_ART));
    expect(header).toContain("ใบเสนอราคา");
    expect(header).toContain("SQP12605-0007");
    expect(header).toContain("บริษัท มาบูชิ จำกัด");
    expect(header).toContain("88 ถนนบางนา\nบางนา กรุงเทพฯ 10260");
    expect(header).toContain("บริษัท ฟิตต์ จำกัด");
    expect(body).toContain("รับสินค้าเข้าคลัง");
    expect(body).toContain("สแกนบาร์โค้ด\nพิมพ์ใบรับ");
    expect(body).toContain("12 เดือน × 12,500");
    expect(body).toContain("150,000");
  });
});

describe("the quotation's switches in the Word file", () => {
  // Case #52, moved above the number by case #56: between the title and เลขที่, as on paper.
  it("prints the headline between the title and the number", async () => {
    const doc = quote({ headline: { text: "Exclusive Offer – ประหยัด 311,000 บาท", accent: false } });
    const { header } = await readWord(quotationDocx(doc, [], [], NO_ART));
    expect(header).toContain("ใบเสนอราคา\nExclusive Offer – ประหยัด 311,000 บาท\n\tเลขที่ :");
  });

  it("colours the headline with the darkened brand colour when asked to stand out", async () => {
    const doc = quote({
      headline: { text: "Exclusive Offer – ประหยัด 311,000 บาท", accent: true },
      brand: { ...quote().brand, accent: "#f59e0b" },
    });
    const { headerXml } = await readWord(quotationDocx(doc, [], [], NO_ART));
    expect(headerXml).toMatch(/<w:b\/>(?:(?!<\/w:rPr>).)*<w:color w:val="B87708"\/>(?:(?!<\/w:r>).)*Exclusive Offer/);
  });

  it("prints nothing between the title and the number without a headline", async () => {
    const { header } = await readWord(quotationDocx(quote(), [], [], NO_ART));
    expect(header).toContain("ใบเสนอราคา\n\tเลขที่ :");
  });

  it("leaves the price basis out when it is switched off", async () => {
    const on = await readWord(quotationDocx(quote(), [], [], NO_ART));
    const off = await readWord(quotationDocx(quote({ showBasis: false }), [], [], NO_ART));
    expect(on.body).toContain("12 เดือน × 12,500");
    expect(off.body).not.toContain("12 เดือน × 12,500");
    expect(off.body).toContain("150,000");
  });

  it("quotes a lump sum as one line whose scope is the rows, with no per-row price", async () => {
    const doc = quote({ lumpSum: { enabled: true, title: "ระบบคลังสินค้า", amount: 300_000 } });
    const { body } = await readWord(quotationDocx(doc, [], [], NO_ART));
    expect(body).toContain("ระบบคลังสินค้า");
    expect(body).toContain("รับสินค้าเข้าคลัง");
    expect(body).not.toContain("12 เดือน × 12,500");
  });

  it("splits each instalment into before-VAT, VAT and total", async () => {
    const { body } = await readWord(quotationDocx(quote(), [], [], NO_ART));
    expect(body).toContain("งวดการชำระเงิน / Payment Schedule");
    expect(body).toContain("VAT 7%");
    expect(body).toContain("ราคาสุทธิ / Net");
  });

  it("packs the screenshot appendix only when the switch is on", async () => {
    const shots = [{ path: "a.png", name: "รับสินค้า", parent: null, index: 0, url: "https://x/a.png" }];
    const art = { logo: null, shots: new Map([["https://x/a.png", { data: PIXEL, type: "png" as const, width: 4, height: 3 }]]) };
    const on = await readWord(quotationDocx(quote(), shots, [], art));
    const off = await readWord(quotationDocx(quote({ showShots: false }), shots, [], art));
    expect(on.body).toContain("ภาคผนวก — หน้าจอที่เสนอราคา (1)");
    expect(on.pictures.body).toBe(1);
    expect(off.body).not.toContain("ภาคผนวก");
    expect(off.pictures.body).toBe(0);
  });

  it("puts the logo in the letterhead", async () => {
    const art = { logo: { data: PIXEL, type: "png" as const, width: 400, height: 100 }, shots: new Map() };
    const { pictures } = await readWord(quotationDocx(quote(), [], [], art));
    expect(pictures.header).toBe(1);
  });
});

describe("a row priced at 0 in the Word file", () => {
  it("describes the line but prints no amount and no price basis", async () => {
    const doc = quote({
      rows: [
        { ...emptyRow(), name: "Module: Product Library", pricing: "unit", qty: 1, unitPrice: 240_000 },
        { ...emptyRow(), name: "Module: Sale", note: "ระบบ Dashboard สำหรับฝ่ายขาย", pricing: "unit", qty: 1, unitPrice: 0 },
      ],
    });
    const { body } = await readWord(quotationDocx(doc, [], [], NO_ART));
    expect(body).toContain("Module: Sale");
    expect(body).toContain("ระบบ Dashboard สำหรับฝ่ายขาย");
    expect(body).toContain("1 × 240,000");
    expect(body).not.toContain("1 × 0");
    expect(body.split("\n")).not.toContain("0");
  });
});

describe("the Word MA table", () => {
  it("carries the billing cycle when one is chosen", async () => {
    const doc = quote();
    const withCycle = await readWord(
      quotationDocx({ ...doc, ma: { ...doc.ma, enabled: true, billingCycle: "monthly" } }, [], [], NO_ART)
    );
    expect(withCycle.body).toContain("รอบการชำระ");
    expect(withCycle.body).toContain("รายเดือน");
    const without = await readWord(quotationDocx({ ...doc, ma: { ...doc.ma, enabled: true, billingCycle: null } }, [], [], NO_ART));
    expect(without.body).not.toContain("รอบการชำระ");
  });
});

describe("the payment share in the Word file (case #36)", () => {
  it("prints the share column only while it is switched on", async () => {
    const on = await readWord(quotationDocx(quote(), [], [], NO_ART));
    const off = await readWord(quotationDocx(quote({ showPercent: false }), [], [], NO_ART));
    expect(on.body).toContain("สัดส่วน");
    expect(off.body).not.toContain("สัดส่วน");
    expect(off.body).not.toContain("100%");
    expect(off.body).toContain("งวดการชำระเงิน / Payment Schedule");
  });
});

/**
 * The cover layout: a contractor's two-sheet quotation (First Chapter's Excel) —
 * a cover totalling each module, then every line under its module.
 */
describe("the cover layout in the Word file", () => {
  const modules = [
    {
      id: "m1",
      name: "ระบบคลังสินค้า",
      parts: [{ id: "p1", name: "รับเข้า", points: ["สแกนบาร์โค้ด"], screens: ["รับสินค้าเข้าคลัง"] }],
    },
  ];

  it("prints the cover's module total, the amount in words, and the detail with subtotals", async () => {
    const { body } = await readWord(quotationDocx(quote({ layout: "cover" }), [], modules, NO_ART));
    expect(body).toContain("รวมทุกรายการ");
    expect(body).toContain("ราคาสุทธิ / Grand Total");
    // 182,000 + 7% VAT = 194,740
    expect(body).toContain("(หนึ่งแสนเก้าหมื่นสี่พันเจ็ดร้อยสี่สิบบาทถ้วน)");
    expect(body).toContain("รายละเอียดใบเสนอราคา / Details");
    expect(body).toContain("รวม ระบบคลังสินค้า");
    expect(body).toContain("รายการอื่น ๆ");
    expect(body).toContain("Man-day");
    expect(body).toContain("TOTAL");
  });

  it("keeps the list layout as it was", async () => {
    const { body } = await readWord(quotationDocx(quote(), [], modules, NO_ART));
    expect(body).not.toContain("รายละเอียดใบเสนอราคา");
    expect(body).toContain("ราคาสุทธิ / Net");
  });
});

describe("the line under each instalment in the Word file (case #47)", () => {
  it("is the sender's wording when they wrote one, the days sentence when not", async () => {
    const payment = [
      { id: "a", when: "เมื่อลงนามในสัญญา", percent: 60, netDays: 7, due: "ชำระภายใน 7 วัน ณ วันสั่งซื้อ" },
      { id: "b", when: "เมื่อส่งมอบงาน", percent: 40, netDays: 30 },
    ];
    const { body } = await readWord(quotationDocx(quote({ payment }), [], [], NO_ART));
    expect(body).toContain("ชำระภายใน 7 วัน ณ วันสั่งซื้อ");
    expect(body).not.toContain("ชำระภายใน 7 วันนับจากวันที่ถึงกำหนด");
    expect(body).toContain("ชำระภายใน 30 วันนับจากวันที่ถึงกำหนด");
  });
});

/** Case #48: what the sender left blank stays blank in the Word file too. */
describe("an instalment's blank wording in the Word file", () => {
  const term = { id: "a", when: "เมื่อลงนามในสัญญา", percent: 100, netDays: 7 };

  it("leaves out the line under the condition once it is cleared", async () => {
    const doc = quote({ payment: [{ ...term, due: "" }] });
    const { body } = await readWord(quotationDocx(doc, [], [], NO_ART));
    expect(body).toContain("เมื่อลงนามในสัญญา");
    expect(body).not.toContain("นับจากวันที่ถึงกำหนด");
  });

  it("prints a blank condition as blank, and opens with both blank", async () => {
    const dash = await readWord(quotationDocx(quote({ payment: [{ ...term, when: "" }] }), [], [], NO_ART));
    expect(dash.body).toContain("ชำระภายใน 7 วันนับจากวันที่ถึงกำหนด");
    expect(dash.body).not.toContain("—\nชำระภายใน");
    const both = await readWord(quotationDocx(quote({ payment: [{ ...term, when: "", due: "" }] }), [], [], NO_ART));
    expect(both.body).toContain("100%");
  });
});

// Cases #53 and #55: the same title, name and revision note as on paper.
describe("the quotation's title, name and revision as a Word file", () => {
  it("prints the suffix in the title and the name after the number", async () => {
    const { header } = await readWord(
      quotationDocx(quote({ quoteNo: "SQP-0002", titleSuffix: "รายเดือน", editionLabel: "Monthly – 40,000 บาท/เดือน" }), [], [], NO_ART)
    );
    expect(header).toContain("ใบเสนอราคา - รายเดือน");
    expect(header).toContain("SQP-0002 (Monthly – 40,000 บาท/เดือน)");
  });

  it("notes a revision by the first number before the signatures", async () => {
    const { body } = await readWord(quotationDocx(quote({ quoteNo: "SQP-0002-Rev.1" }), [], [], NO_ART));
    const note = body.indexOf("ใบเสนอราคาฉบับนี้เป็นฉบับแก้ไข และใช้แทนใบเสนอราคาเลขที่ SQP-0002 ฉบับเดิม");
    expect(note).toBeGreaterThan(-1);
    expect(note).toBeLessThan(body.indexOf("ลงนามผู้เสนอราคา"));
  });

  it("notes nothing on an original", async () => {
    const { body } = await readWord(quotationDocx(quote({ quoteNo: "SQP-0002" }), [], [], NO_ART));
    expect(body).not.toContain("ฉบับแก้ไข");
  });
});

// A long number line (an edition name after a revision) must not run into its label.
describe("the numbered lines' label column in the Word file", () => {
  const labelStop = async (over: Partial<QuoteDoc>) => {
    const { headerXml } = await readWord(quotationDocx(quote(over), [], [], NO_ART));
    return Number(/<w:tab w:val="right" w:pos="(\d+)"\/>/.exec(headerXml)![1]);
  };

  it("stays where it was for an ordinary number", async () => {
    expect(await labelStop({ quoteNo: "SQP12605-0007" })).toBe(await labelStop({ quoteNo: "SQP-0002" }));
  });

  it("moves left far enough for a number with an edition name", async () => {
    const plain = await labelStop({ quoteNo: "SQP-0002" });
    const named = await labelStop({ quoteNo: "SQP-0002-Rev.1", editionLabel: "พิเศษ ลด 311,000 บาท" });
    // ~31 printed characters at ~7.5px each, against 130px for an ordinary number.
    expect(plain - named).toBeGreaterThan(100 * 15);
  });
});
