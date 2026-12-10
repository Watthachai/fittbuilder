import { describe, expect, it } from "vitest";
import {
  ASSETS, WHT_CERTS, accumulated, bookValue, depreciationFor, disposeAsset, expensesByCategory, issueWhtCert, monthlyDepreciation, nextDepreciationMonth,
  postDepreciation, registerAsset, whtCertErrors, whtSummary,
} from "../../demo/modules/pu/data";
import { createContact, createDoc } from "../../demo/modules/sl/data";

/**
 * Purchasing's own records on top of the trade ledger: withholding-tax
 * certificates (50 ทวิ) and the asset register with its monthly depreciation.
 * Figures are worked by hand from the rules: tax withheld on the pre-VAT amount,
 * the form chosen by who was paid (a company files ภ.ง.ด.53, a person ภ.ง.ด.3),
 * straight-line depreciation with the first month counted by days in service.
 */

createContact({ code: "PU-CO", kind: "ผู้จำหน่าย", entity: "นิติบุคคล", name: "บจก. ทดสอบบริการ", taxId: "0105561012346", branch: "สำนักงานใหญ่", address: "", contactName: "", phone: "", email: "", creditDays: 0 });
createContact({ code: "PU-ME", kind: "ผู้จำหน่าย", entity: "บุคคลธรรมดา", name: "นายทดสอบ ช่างซ่อม", taxId: "0105561012346", branch: "สำนักงานใหญ่", address: "", contactName: "", phone: "", email: "", creditDays: 0 });

const expense = (contact: string, price: number, whtRate: number, category: string) =>
  createDoc({
    kind: "EXP", date: "2026-10-01", contact, creditDays: 0, salesperson: "", project: "", reference: "", warehouse: "WH-01",
    priceMode: "ไม่รวมภาษี", vat: true, discount: { type: "%", value: 0 }, whtRate,
    lines: [{ product: "", name: "ค่าบริการ", qty: 1, unit: "งาน", price, category }], note: "",
  });

describe("withholding certificates", () => {
  it("withhold on the pre-VAT amount and pick the form by who was paid", () => {
    // 10,000 × 3% = 300, paid to a company → ภ.ง.ด.53
    const a = issueWhtCert({ source: expense("PU-CO", 10000, 3, "ค่าจ้าง/บริการ").no, income: "ค่าบริการ", date: "2026-10-01" });
    expect(a).toMatchObject({ form: "ภ.ง.ด.53", base: 10000, rate: 3, tax: 300 });
    expect(a.no).toBe("WT202610010001");
    // 2,500 × 3% = 75, paid to a person → ภ.ง.ด.3
    const b = issueWhtCert({ source: expense("PU-ME", 2500, 3, "ซ่อมแซมบำรุงรักษา").no, income: "ค่าจ้างทำของ", date: "2026-10-01" });
    expect(b).toMatchObject({ form: "ภ.ง.ด.3", tax: 75 });
  });

  it("are issued once per document, only where tax was withheld", () => {
    const d = expense("PU-CO", 1000, 0, "ค่าจ้าง/บริการ");
    expect(whtCertErrors(d.no)).toMatch(/ไม่ได้หัก/);
    const w = expense("PU-CO", 1000, 1, "ค่าขนส่งสินค้า/ลอจิสติกส์");
    issueWhtCert({ source: w.no, income: "ค่าขนส่ง", date: "2026-10-01" });
    expect(whtCertErrors(w.no)).toMatch(/ออกแล้ว/);
  });

  it("sum by form for the month's return", () => {
    const s = whtSummary("2026-10");
    // ภ.ง.ด.53: 300 + 10 · ภ.ง.ด.3: 75
    expect(s.find((x) => x.form === "ภ.ง.ด.53")).toMatchObject({ count: 2, base: 11000, tax: 310 });
    expect(s.find((x) => x.form === "ภ.ง.ด.3")).toMatchObject({ count: 1, base: 2500, tax: 75 });
    expect(WHT_CERTS.length).toBeGreaterThanOrEqual(3);
  });
});

describe("the asset register", () => {
  it("depreciates straight-line, the first month by the days it was in use", () => {
    // (36,001 − 1) ÷ 36 = 1,000.00 a month · in use 16–30 Sep = 15 of 30 days → 500.00
    const a = registerAsset({ name: "คอมพิวเตอร์ทดสอบ", category: "คอมพิวเตอร์และอุปกรณ์ไอที", acquired: "2026-09-16", cost: 36001, salvage: 1, source: "" });
    expect(monthlyDepreciation(a)).toBe(1000);
    expect(depreciationFor(a, "2026-09")).toBe(500);
    expect(depreciationFor(a, "2026-10")).toBe(1000);
    expect(depreciationFor(a, "2026-08")).toBe(0);
  });

  it("catches up the months already closed when a back-dated asset is registered", () => {
    // the sample books closed July and August 2569; 5 years: 60,000 ÷ 60 = 1,000 a month
    // in use since January → January to August already behind us = 8,000
    const a = registerAsset({ name: "เครื่องพิมพ์ทดสอบ", category: "เครื่องใช้สำนักงาน", acquired: "2026-01-01", cost: 60001, salvage: 1, source: "" });
    expect(accumulated(a.code)).toBe(8000);
    expect(nextDepreciationMonth()).toBe("2026-09");
  });

  it("posts one month at a time, after the last one posted", () => {
    expect(() => postDepreciation("2026-04")).toThrow(/ต่อจากเดือน 2026-08/);
    expect(() => postDepreciation("2026-11")).toThrow(/ต่อจากเดือน 2026-08/);
  });

  it("posts a month once, and the book value falls by what was posted", () => {
    const a = ASSETS.find((x) => x.name === "เครื่องพิมพ์ทดสอบ")!;
    const run = postDepreciation("2026-09");
    expect(run.lines.find((l) => l.asset === a.code)?.amount).toBe(1000);
    expect(() => postDepreciation("2026-09")).toThrow(/บันทึกแล้ว/);
    expect(accumulated(a.code)).toBe(9000);
    expect(bookValue(a.code)).toBe(51001);
    expect(nextDepreciationMonth()).toBe("2026-10");
  });

  it("stops depreciating an asset that was disposed of", () => {
    const a = registerAsset({ name: "โต๊ะทดสอบ", category: "เฟอร์นิเจอร์และเครื่องตกแต่ง", acquired: "2026-01-01", cost: 6000, salvage: 0, source: "" });
    disposeAsset(a.code, "2026-03-31", "ชำรุด");
    expect(depreciationFor(a, "2026-04")).toBe(0);
    expect(ASSETS.find((x) => x.code === a.code)?.status).toBe("เลิกใช้แล้ว");
  });

  it("refuses an asset without a cost or a known category", () => {
    expect(() => registerAsset({ name: "", category: "ไม่มีหมวดนี้", acquired: "2026-01-01", cost: 0, salvage: 0, source: "" })).toThrow();
  });
});

describe("expenses by category", () => {
  it("add up the pre-VAT amounts of the period's live expenses", () => {
    const rows = expensesByCategory("2026-10-01", "2026-10-31");
    // ค่าจ้าง/บริการ: 10,000 + 1,000 = 11,000
    expect(rows.find((r) => r.category === "ค่าจ้าง/บริการ")?.amount).toBe(11000);
  });
});
