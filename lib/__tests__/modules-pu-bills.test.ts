import { describe, expect, it } from "vitest";
import { createContact, docTotals } from "../../demo/modules/sl/data";
import { expenseFromReading, supplierFromReading } from "../../demo/modules/pu/data";
import type { BillReading } from "../../demo/modules/pu/reader";

/**
 * "นำเข้าบิลและใบเสร็จ": a receipt read from a picture becomes an expense ready
 * to check — its lines, date and number, priced VAT-inclusive so the total is
 * the total printed on the receipt.
 */

createContact({ code: "B-SUP", kind: "ผู้จำหน่าย", entity: "นิติบุคคล", name: "บริษัท เครื่องเขียนทดสอบ จำกัด", taxId: "0105565012341", branch: "สำนักงานใหญ่", address: "", contactName: "", phone: "", email: "", creditDays: 0 });

const reading = (over: Partial<BillReading> = {}): BillReading => ({
  origin: "AI",
  merchant: "เครื่องเขียนทดสอบ",
  receiptNo: "RC-889",
  date: "2026-09-18",
  totalSatang: 53500,
  items: [
    { name: "กระดาษ A4 80 แกรม", qty: 2, unitSatang: 12500, amountSatang: 25000 },
    { name: "หมึกพิมพ์สีดำ", qty: 1, unitSatang: 28500, amountSatang: 28500 },
  ],
  extra: [{ label: "เลขประจำตัวผู้เสียภาษี", value: "0105565012341" }],
  needsReview: [],
  ...over,
});

describe("an expense from a receipt", () => {
  it("carries the lines, date and receipt number, VAT carved out of the printed total", () => {
    const input = expenseFromReading(reading(), { contact: "B-SUP", category: "วัสดุสำนักงาน/เครื่องเขียน" });
    expect(input).toMatchObject({ kind: "EXP", date: "2026-09-18", contact: "B-SUP", reference: "RC-889", priceMode: "รวมภาษี", vat: true });
    expect(input.lines.map((l) => [l.name, l.qty, l.price, l.category])).toEqual([
      ["กระดาษ A4 80 แกรม", 2, 125, "วัสดุสำนักงาน/เครื่องเขียน"],
      ["หมึกพิมพ์สีดำ", 1, 285, "วัสดุสำนักงาน/เครื่องเขียน"],
    ]);
    // 535 including VAT: 500 + 35
    expect(docTotals(input)).toMatchObject({ vatBase: 500, vat: 35, total: 535 });
  });

  it("falls back to one line for the printed total when the lines do not add up to it", () => {
    const input = expenseFromReading(reading({ totalSatang: 60000 }), { contact: "B-SUP", category: "วัสดุสำนักงาน/เครื่องเขียน" });
    expect(input.lines).toEqual([{ product: "", name: "ตามใบเสร็จ เครื่องเขียนทดสอบ เลขที่ RC-889", qty: 1, unit: "", price: 600, category: "วัสดุสำนักงาน/เครื่องเขียน" }]);
  });

  it("finds the supplier by tax id first, then by name, and offers the rest as a new one", () => {
    expect(supplierFromReading(reading())).toEqual({ code: "B-SUP", name: "เครื่องเขียนทดสอบ", taxId: "0105565012341" });
    expect(supplierFromReading(reading({ extra: [] }))).toMatchObject({ code: "B-SUP" });
    expect(supplierFromReading(reading({ merchant: "ร้านใหม่ไม่เคยซื้อ", extra: [] }))).toEqual({ code: "", name: "ร้านใหม่ไม่เคยซื้อ", taxId: "" });
  });
});
