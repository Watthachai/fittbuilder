import { describe, expect, it } from "vitest";
import {
  TRADE_SETTINGS, approve, convert, createContact, createDoc, createProduct, debitNote, docErrors, docTotals, instalment, lineNets,
  newDocDefaults, updateTradeSettings,
} from "../../demo/modules/sl/data";
import type { DocInput, LineMode } from "../../demo/modules/sl/data";
import { issueWhtCert } from "../../demo/modules/pu/data";

/**
 * VAT, discount and withholding set line by line, as the source product allows
 * when a document's lines are not taxed alike — the everyday case being goods
 * and their installation on one invoice, where the customer withholds 3% on the
 * installation only. Every figure is worked by hand.
 */

const DAY = "2026-10-06";
createContact({ code: "L-CUS", kind: "ลูกค้า", entity: "นิติบุคคล", name: "บจก. ทดสอบรายบรรทัด", taxId: "0105561012346", branch: "สำนักงานใหญ่", address: "", contactName: "", phone: "", email: "", creditDays: 30 });
createContact({ code: "L-SUP", kind: "ผู้จำหน่าย", entity: "นิติบุคคล", name: "บจก. ผู้รับจ้างรายบรรทัด", taxId: "0105561012346", branch: "สำนักงานใหญ่", address: "", contactName: "", phone: "", email: "", creditDays: 0 });
createProduct({ code: "L-001", name: "เครื่องปรับอากาศทดสอบ", type: "ไม่นับสต็อก", category: "ทดสอบ", unit: "เครื่อง", units: [], barcode: "", salePrice: 10000, buyPrice: 8000, minQty: 0, opening: [], description: "" });

const ALL: LineMode = { vat: true, discount: true, wht: true };
const NONE: LineMode = { vat: false, discount: false, wht: false };

const doc = (over: Partial<DocInput>): DocInput => ({
  kind: "IV", date: DAY, contact: "L-CUS", creditDays: 30, salesperson: "", project: "", reference: "", warehouse: "WH-01",
  priceMode: "ไม่รวมภาษี", vat: true, discount: { type: "%", value: 0 }, whtRate: 0, note: "", lineMode: ALL,
  lines: [
    { product: "L-001", name: "เครื่องปรับอากาศทดสอบ", qty: 1, unit: "เครื่อง", price: 10000, vat: true, wht: 0, discount: 0 },
    { product: "", name: "ค่าติดตั้ง", qty: 1, unit: "งาน", price: 2000, vat: true, wht: 3, discount: 0 },
  ],
  ...over,
});

describe("withholding set line by line", () => {
  it("is taken on the installation only", () => {
    // 12,000 + VAT 840 = 12,840; 3% of the 2,000 installation = 60; pay 12,780
    expect(docTotals(doc({}))).toMatchObject({ subtotal: 12000, taxable: 12000, exempt: 0, vat: 840, total: 12840, whtBase: 2000, wht: 60, payable: 12780 });
  });
});

describe("VAT set line by line", () => {
  it("leaves a VAT-free line out of the taxed value, also when prices include VAT", () => {
    const t = docTotals(
      doc({
        priceMode: "รวมภาษี",
        lines: [
          { product: "", name: "สินค้ามี VAT", qty: 1, unit: "ชิ้น", price: 1070, vat: true, wht: 0, discount: 0 },
          { product: "", name: "สินค้าไม่มี VAT", qty: 1, unit: "ชิ้น", price: 500, vat: false, wht: 0, discount: 0 },
        ],
      }),
    );
    // 1,070 including VAT = 1,000 + 70; the 500 carries none
    expect(t).toMatchObject({ subtotal: 1570, taxable: 1000, exempt: 500, vatBase: 1500, vat: 70, total: 1570, wht: 0 });
  });

  it("gives each line its own value before VAT", () => {
    const d = doc({
      priceMode: "รวมภาษี",
      lines: [
        { product: "", name: "มี VAT", qty: 2, unit: "ชิ้น", price: 535, vat: true, wht: 0, discount: 0 },
        { product: "", name: "ไม่มี VAT", qty: 1, unit: "ชิ้น", price: 500, vat: false, wht: 0, discount: 0 },
      ],
    });
    expect(lineNets(d).map((n) => Math.round(n * 100) / 100)).toEqual([1000, 500]);
  });
});

describe("discount set line by line", () => {
  it("comes off its own line, and the document's discount no longer applies", () => {
    const t = docTotals(
      doc({
        lineMode: { ...NONE, discount: true },
        discount: { type: "%", value: 50 },
        lines: [
          { product: "", name: "ชิ้นที่ลด", qty: 2, unit: "ชิ้น", price: 500, discount: 100 },
          { product: "", name: "ชิ้นราคาเต็ม", qty: 1, unit: "ชิ้น", price: 1000, discount: 0 },
        ],
      }),
    );
    // 900 + 1,000 = 1,900; VAT 133; 2,033
    expect(t).toMatchObject({ subtotal: 1900, discount: 0, afterDiscount: 1900, vat: 133, total: 2033 });
  });
});

describe("a document set line by line", () => {
  it("refuses a withholding rate the list does not have, and a discount larger than its line", () => {
    const bad = doc({
      lines: [
        { product: "", name: "รายการแรก", qty: 1, unit: "งาน", price: 1000, vat: true, wht: 4, discount: 0 },
        { product: "", name: "รายการสอง", qty: 1, unit: "งาน", price: 100, vat: true, wht: 0, discount: 150 },
      ],
    });
    expect(docErrors(bad).lines).toBe("หัก ณ ที่จ่ายของรายการที่ 1 ต้องเป็น 0, 1, 1.5, 2, 3 หรือ 5%");
    expect(docErrors({ ...bad, lines: [bad.lines[1]] }).lines).toBe("ส่วนลดของรายการที่ 1 เกินยอดของรายการ");
  });

  it("keeps its lines' settings when converted, and a purchase order made from it withholds nothing", () => {
    const qt = createDoc(doc({ kind: "QT" }));
    approve(qt.no);
    const iv = convert(qt.no, "IV");
    expect(docTotals(iv)).toMatchObject({ total: 12840, wht: 60, payable: 12780 });
    const qt2 = createDoc(doc({ kind: "QT" }));
    approve(qt2.no);
    const po = convert(qt2.no, "PO", { contact: "L-SUP" });
    expect(docTotals(po)).toMatchObject({ total: 12840, wht: 0 });
  });

  it("cannot be split into instalments while its lines are taxed differently", () => {
    const qt = createDoc(doc({ kind: "QT" }));
    approve(qt.no);
    expect(() => instalment(qt.no, "IV", 50)).toThrow("รายการในใบนี้คิดภาษีหรือหัก ณ ที่จ่ายต่างกัน แบ่งจ่ายหรือรับมัดจำไม่ได้ — สร้างเอกสารทั้งใบแทน");
  });

  it("debit notes against it withhold nothing", () => {
    const iv = createDoc(doc({}));
    const dn = debitNote(iv.no, { reason: "ค่าติดตั้งเพิ่ม", lines: [{ product: "", name: "ติดตั้งท่อเพิ่ม", qty: 1, unit: "งาน", price: 500, vat: true, wht: 3, discount: 0 }] });
    expect(docTotals(dn)).toMatchObject({ total: 535, wht: 0 });
  });
});

describe("the setting", () => {
  it("is kept apart for sales and purchase documents, and starts every new document", () => {
    expect(TRADE_SETTINGS.lineMode).toEqual({ sales: NONE, purchase: NONE });
    updateTradeSettings({ lineMode: { sales: { ...NONE, wht: true }, purchase: NONE } });
    expect(newDocDefaults("IV").lineMode).toEqual({ ...NONE, wht: true });
    expect(newDocDefaults("PO").lineMode).toEqual(NONE);
    updateTradeSettings({ lineMode: { sales: NONE, purchase: NONE } });
  });
});

describe("a withholding certificate", () => {
  it("covers only the lines withheld on", () => {
    const exp = createDoc(
      doc({
        kind: "EXP", contact: "L-SUP", warehouse: "", lineMode: { ...NONE, wht: true },
        lines: [
          { product: "", name: "วัสดุติดตั้ง", qty: 1, unit: "ชุด", price: 3000, wht: 0, category: "ซ่อมแซมบำรุงรักษา" },
          { product: "", name: "ค่าแรงติดตั้ง", qty: 1, unit: "งาน", price: 2000, wht: 3, category: "ซ่อมแซมบำรุงรักษา" },
        ],
      }),
    );
    expect(issueWhtCert({ source: exp.no, income: "ค่าจ้างทำของ", date: DAY })).toMatchObject({ rate: 3, base: 2000, tax: 60 });
  });
});
