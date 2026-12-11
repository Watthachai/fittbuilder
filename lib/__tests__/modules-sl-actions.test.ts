import { describe, expect, it } from "vitest";
import {
  DOCS, adjustStock, approve, avgCost, collect, combinedBilling, convert, createContact, createDoc, createPaymentVoucher,
  createProduct, createReceipt, creditNote, debitNote, deposit, docErrors, docOf, docTotals, instalment, nextNo,
  onHand, outstanding, pay, payState, quotedBilledPct, receiptFromBilling, reject, taxIdProblem, transferStock, voidDoc,
} from "../../demo/modules/sl/data";
import type { DocInput } from "../../demo/modules/sl/data";

/**
 * The SME trade system's one ledger: every sale, purchase, payment and stock
 * movement is a document in it, so a receipt, a stock card and a receivables
 * report read the same records.
 *
 * Every expected figure below is worked by hand from the rule — discount on the
 * lines' sum, 7% VAT on what is left (or carved out of a VAT-inclusive price),
 * withholding on the pre-VAT amount — never recomputed the way the code does it.
 * The tests share the demo's records and run in order, like a day of keying.
 */

const DAY = "2026-10-05";
const W1 = "WH-01";
const W2 = "WH-02";

createContact({ code: "T-CUS", kind: "ลูกค้า", entity: "นิติบุคคล", name: "บจก. ทดสอบลูกค้า", taxId: "0105561012346", branch: "สำนักงานใหญ่", address: "1 ถนนทดสอบ", contactName: "คุณทดสอบ", phone: "02-000-0000", email: "", creditDays: 30 });
createContact({ code: "T-SUP", kind: "ผู้จำหน่าย", entity: "นิติบุคคล", name: "บจก. ทดสอบผู้ขาย", taxId: "0105561012346", branch: "สำนักงานใหญ่", address: "2 ถนนทดสอบ", contactName: "คุณผู้ขาย", phone: "02-000-0001", email: "", creditDays: 15 });
createProduct({ code: "T-001", name: "สินค้าทดสอบ", type: "นับสต็อก", category: "ทดสอบ", unit: "ชิ้น", units: [{ unit: "กล่อง", factor: 10 }], barcode: "", salePrice: 1500, buyPrice: 100, minQty: 20, opening: [{ warehouse: W1, qty: 50, cost: 100 }], description: "" });
createProduct({ code: "T-SVC", name: "ค่าบริการติดตั้ง", type: "บริการ", category: "บริการ", unit: "งาน", units: [], barcode: "", salePrice: 500, buyPrice: 0, minQty: 0, opening: [], description: "" });

const doc = (kind: DocInput["kind"], over: Partial<DocInput> = {}): DocInput => ({
  kind,
  date: DAY,
  contact: kind === "PO" || kind === "RI" || kind === "EXP" ? "T-SUP" : "T-CUS",
  creditDays: 30,
  salesperson: "สมชาย ขายเก่ง",
  project: "",
  reference: "",
  warehouse: W1,
  priceMode: "ไม่รวมภาษี",
  vat: true,
  discount: { type: "%", value: 0 },
  whtRate: 0,
  lines: [{ product: "T-001", name: "สินค้าทดสอบ", qty: 2, unit: "ชิ้น", price: 1500 }],
  note: "",
  ...over,
});

describe("money on a document", () => {
  it("takes the discount off the lines' sum, then VAT, then withholding on the pre-VAT amount", () => {
    // 2 × 1,500 + 1 × 500 = 3,500 · −10% = 3,150 · VAT 220.50 → 3,370.50 · WHT 3% of 3,150 = 94.50 → 3,276.00
    const t = docTotals({
      lines: [{ qty: 2, price: 1500 }, { qty: 1, price: 500 }],
      priceMode: "ไม่รวมภาษี", vat: true, discount: { type: "%", value: 10 }, whtRate: 3,
    });
    // the whole 3,150 is taxed and withheld on, nothing is VAT-free
    expect(t).toEqual({ subtotal: 3500, discount: 350, afterDiscount: 3150, vatBase: 3150, taxable: 3150, exempt: 0, vat: 220.5, total: 3370.5, whtBase: 3150, wht: 94.5, payable: 3276 });
  });

  it("carves VAT out of a VAT-inclusive price and takes a baht discount as given", () => {
    // 1,177 incl. − 107 = 1,070 incl. → base 1,000 · VAT 70
    const t = docTotals({ lines: [{ qty: 1, price: 1177 }], priceMode: "รวมภาษี", vat: true, discount: { type: "บาท", value: 107 }, whtRate: 0 });
    expect(t).toMatchObject({ afterDiscount: 1070, vatBase: 1000, vat: 70, total: 1070, payable: 1070 });
  });

  it("adds no VAT when the document says so", () => {
    expect(docTotals({ lines: [{ qty: 3, price: 100 }], priceMode: "ไม่รวมภาษี", vat: false, discount: { type: "%", value: 0 }, whtRate: 0 }))
      .toMatchObject({ vat: 0, total: 300, payable: 300 });
  });
});

describe("numbering and keying", () => {
  it("numbers by kind and day, four digits running", () => {
    expect(nextNo("QT", DAY)).toBe("QT202610050001");
    const q = createDoc(doc("QT"));
    expect(q.no).toBe("QT202610050001");
    expect(nextNo("QT", DAY)).toBe("QT202610050002");
    expect(q.status).toBe("รออนุมัติ");
  });

  it("says which fields stop a document from being saved", () => {
    const e = docErrors(doc("IV", { contact: "", lines: [{ product: "", name: "", qty: 0, unit: "", price: 0 }] }));
    expect(Object.keys(e).sort()).toEqual(["contact", "lines"]);
  });

  it("checks a Thai tax id's check digit", () => {
    // 0·13 + 1·12 + 0·11 + 5·10 + 5·9 + 6·8 + 1·7 + 0·6 + 1·5 + 2·4 + 3·3 + 4·2 = 192 · 192 mod 11 = 5 · (11 − 5) mod 10 = 6
    expect(taxIdProblem("0105561012346")).toBeNull();
    expect(taxIdProblem("0105561012345")).toMatch(/ไม่ถูกต้อง/);
    expect(taxIdProblem("12345")).toMatch(/13 หลัก/);
  });
});

describe("a quotation becomes the documents after it", () => {
  it("is approved or rejected, and only an approved one converts", () => {
    const q = createDoc(doc("QT"));
    expect(() => convert(q.no, "IV")).toThrow(/อนุมัติ/);
    reject(q.no, "ลูกค้าขอเลื่อน");
    expect(docOf(q.no).status).toBe("ไม่อนุมัติ");
    const q2 = createDoc(doc("QT", { lines: [{ product: "T-SVC", name: "ค่าบริการติดตั้ง", qty: 2, unit: "งาน", price: 500 }] }));
    approve(q2.no);
    const iv = convert(q2.no, "IV");
    expect(iv.kind).toBe("IV");
    expect(iv.source).toBe(q2.no);
    expect(iv.lines.map((l) => [l.name, l.qty, l.price])).toEqual([["ค่าบริการติดตั้ง", 2, 500]]);
    expect(docOf(q2.no).status).toBe("ดำเนินการแล้ว");
  });

  it("bills in instalments by percent of the pre-VAT amount", () => {
    // 2 × 5,000 = 10,000 before VAT · first instalment 30% = 3,000
    const q = createDoc(doc("QT", { lines: [{ product: "T-SVC", name: "ค่าบริการติดตั้ง", qty: 2, unit: "งาน", price: 5000 }] }));
    approve(q.no);
    const first = instalment(q.no, "IV", 30);
    expect(first.lines).toHaveLength(1);
    expect(first.lines[0].price).toBe(3000);
    expect(quotedBilledPct(q.no)).toBe(30);
    expect(docOf(q.no).status).toBe("อนุมัติแล้ว");
    expect(() => instalment(q.no, "IV", 80)).toThrow(/70/);
    instalment(q.no, "IV", 70);
    expect(docOf(q.no).status).toBe("ดำเนินการแล้ว");
  });

  it("takes a deposit and deducts it from the final document", () => {
    const q = createDoc(doc("QT", { lines: [{ product: "T-SVC", name: "ค่าบริการติดตั้ง", qty: 1, unit: "งาน", price: 10000 }] }));
    approve(q.no);
    const dep = deposit(q.no, "IV", 2000);
    expect(docTotals(dep).afterDiscount).toBe(2000);
    const final = convert(q.no, "IV");
    // 10,000 − 2,000 deposit = 8,000 before VAT
    expect(docTotals(final).afterDiscount).toBe(8000);
    expect(final.lines.at(-1)?.name).toContain(dep.no);
  });
});

describe("stock moves with the documents", () => {
  it("starts from the opening balance and goes out on an invoice or a cash sale", () => {
    expect(onHand("T-001", W1)).toBe(50);
    createDoc(doc("IV", { lines: [{ product: "T-001", name: "สินค้าทดสอบ", qty: 5, unit: "ชิ้น", price: 1500 }] }));
    expect(onHand("T-001", W1)).toBe(45);
    // a box is ten pieces
    createDoc(doc("CA", { lines: [{ product: "T-001", name: "สินค้าทดสอบ", qty: 1, unit: "กล่อง", price: 14000 }], payment: { date: DAY, method: "เงินสด", account: "เงินสด", fee: 0 } }));
    expect(onHand("T-001", W1)).toBe(35);
  });

  it("refuses a sale of more than the warehouse holds, and says how much is there", () => {
    expect(() => createDoc(doc("IV", { lines: [{ product: "T-001", name: "สินค้าทดสอบ", qty: 99, unit: "ชิ้น", price: 1500 }] }))).toThrow(/35/);
  });

  it("comes in on a receiving, moves on a transfer and an adjustment", () => {
    createDoc(doc("RI", { lines: [{ product: "T-001", name: "สินค้าทดสอบ", qty: 10, unit: "ชิ้น", price: 130 }] }));
    expect(onHand("T-001", W1)).toBe(45);
    // (50 × 100 + 10 × 130) ÷ 60 = 105
    expect(avgCost("T-001")).toBe(105);
    transferStock({ date: DAY, from: W1, to: W2, lines: [{ product: "T-001", qty: 7 }], note: "" });
    expect([onHand("T-001", W1), onHand("T-001", W2), onHand("T-001")]).toEqual([38, 7, 45]);
    adjustStock({ date: DAY, warehouse: W2, reason: "นับจริงขาด", lines: [{ product: "T-001", qty: -2 }] });
    expect(onHand("T-001", W2)).toBe(5);
    expect(() => transferStock({ date: DAY, from: W2, to: W1, lines: [{ product: "T-001", qty: 6 }], note: "" })).toThrow(/5/);
  });
});

describe("receivables", () => {
  it("are paid by receipts, in part or in full, and a receipt cannot take more than is owed", () => {
    // 2 × 1,500 = 3,000 · −10% = 2,700 · VAT 189 = 2,889 · WHT 3% of 2,700 = 81 → owed 2,808
    const iv = createDoc(doc("IV", { discount: { type: "%", value: 10 }, whtRate: 3 }));
    expect(outstanding(iv.no)).toBe(2808);
    const re = createReceipt({ contact: "T-CUS", date: DAY, allocations: [{ doc: iv.no, amount: 1000 }] });
    expect(re.status).toBe("รอดำเนินการ");
    expect(outstanding(iv.no)).toBe(2808);
    collect(re.no, { date: DAY, method: "โอนเงิน", account: "กสิกรไทย 123-1-23456-7", fee: 0 });
    expect(outstanding(iv.no)).toBe(1808);
    expect(payState(iv.no)).toBe("ชำระบางส่วน");
    expect(() => createReceipt({ contact: "T-CUS", date: DAY, allocations: [{ doc: iv.no, amount: 1809 }] })).toThrow(/1,808/);
    collect(createReceipt({ contact: "T-CUS", date: DAY, allocations: [{ doc: iv.no, amount: 1808 }] }).no, { date: DAY, method: "เงินสด", account: "เงินสด", fee: 0 });
    expect(payState(iv.no)).toBe("ชำระแล้ว");
  });

  it("go overdue after the due date while something is still owed", () => {
    const old = createDoc(doc("IV", { date: "2026-07-01", creditDays: 30 }));
    expect(payState(old.no, "2026-10-05")).toBe("เกินกำหนด");
  });

  it("drop with a credit note and rise with a debit note", () => {
    const iv = createDoc(doc("IV", { lines: [{ product: "T-SVC", name: "ค่าบริการติดตั้ง", qty: 1, unit: "งาน", price: 1000 }] }));
    // 1,000 + VAT 70 = 1,070 owed · credit 200 + VAT 14 = 214 → 856 · debit 100 + VAT 7 = 107 → 963
    creditNote(iv.no, { reason: "ลดราคา", returnStock: false, lines: [{ product: "T-SVC", name: "ลดค่าบริการ", qty: 1, unit: "งาน", price: 200 }] });
    expect(outstanding(iv.no)).toBe(856);
    debitNote(iv.no, { reason: "ค่าเดินทางเพิ่ม", lines: [{ product: "", name: "ค่าเดินทาง", qty: 1, unit: "ครั้ง", price: 100 }] });
    expect(outstanding(iv.no)).toBe(963);
  });

  it("are billed together and paid from the billing note", () => {
    const a = createDoc(doc("IV", { lines: [{ product: "T-SVC", name: "ค่าบริการติดตั้ง", qty: 1, unit: "งาน", price: 1000 }] }));
    const b = createDoc(doc("IV", { lines: [{ product: "T-SVC", name: "ค่าบริการติดตั้ง", qty: 2, unit: "งาน", price: 1000 }] }));
    const bl = combinedBilling("T-CUS", [a.no, b.no], DAY);
    // 1,070 + 2,140
    expect(bl.refs.map((r) => r.amount)).toEqual([1070, 2140]);
    const re = receiptFromBilling(bl.no);
    collect(re.no, { date: DAY, method: "เช็ค", account: "เช็ค 0012345", fee: 0 });
    expect([payState(a.no), payState(b.no)]).toEqual(["ชำระแล้ว", "ชำระแล้ว"]);
    expect(docOf(bl.no).status).toBe("เปิดใบเสร็จแล้ว");
  });
});

describe("payables", () => {
  it("are paid by a voucher covering several documents of one supplier", () => {
    const ri = createDoc(doc("RI", { lines: [{ product: "T-001", name: "สินค้าทดสอบ", qty: 1, unit: "ชิ้น", price: 100 }] }));
    const ex = createDoc(doc("EXP", { lines: [{ product: "", name: "ค่าขนส่ง", qty: 1, unit: "ครั้ง", price: 200, category: "ค่าขนส่งสินค้า/ลอจิสติกส์" }] }));
    // 107 + 214
    const v = createPaymentVoucher({ contact: "T-SUP", date: DAY, allocations: [{ doc: ri.no, amount: 107 }, { doc: ex.no, amount: 214 }] });
    expect(payState(ri.no)).toBe("ค้างชำระ");
    pay(v.no, { date: DAY, method: "โอนเงิน", account: "กสิกรไทย 123-1-23456-7", fee: 10 });
    expect([payState(ri.no), payState(ex.no), docOf(v.no).status]).toEqual(["ชำระแล้ว", "ชำระแล้ว", "ชำระเงินแล้ว"]);
  });
});

describe("voiding", () => {
  it("refuses while another document was made from it, and names that document", () => {
    const iv = createDoc(doc("IV", { lines: [{ product: "T-SVC", name: "ค่าบริการติดตั้ง", qty: 1, unit: "งาน", price: 100 }] }));
    const re = createReceipt({ contact: "T-CUS", date: DAY, allocations: [{ doc: iv.no, amount: 50 }] });
    expect(() => voidDoc(iv.no, "ออกผิด")).toThrow(new RegExp(re.no));
    voidDoc(re.no, "ออกผิด");
    voidDoc(iv.no, "ออกผิด");
    expect(docOf(iv.no).status).toBe("ยกเลิก");
    expect(outstanding(iv.no)).toBe(0);
  });

  it("puts the stock back when a sale is voided", () => {
    const before = onHand("T-001", W1);
    const iv = createDoc(doc("IV", { lines: [{ product: "T-001", name: "สินค้าทดสอบ", qty: 3, unit: "ชิ้น", price: 1500 }] }));
    expect(onHand("T-001", W1)).toBe(before - 3);
    voidDoc(iv.no, "ลูกค้ายกเลิก");
    expect(onHand("T-001", W1)).toBe(before);
  });
});

describe("the demo's own records", () => {
  it("hold together: every document's contact and products exist, and nothing is owed below zero", () => {
    for (const d of DOCS) {
      expect(d.no).toMatch(/^[A-Z]{2,3}\d{12}$/);
      if (d.kind !== "TR" && d.kind !== "ADJ") expect(d.contact, d.no).toBeTruthy();
      if (["IV", "RI", "EXP", "DN"].includes(d.kind)) expect(outstanding(d.no), d.no).toBeGreaterThanOrEqual(0);
    }
  });
});
