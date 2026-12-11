import { describe, expect, it } from "vitest";
import {
  ACCOUNTS, COMPANY, TRADE_SETTINGS, createContact, createDoc, createProduct, docTitle, lowStock, newDocDefaults, nextNo, onHand,
  tradeSettingsErrors, updateCompany, updateTradeSettings,
} from "../../demo/modules/sl/data";
import type { DocInput } from "../../demo/modules/sl/data";

/**
 * The trade system's settings, as the source product keeps them: how document
 * numbers run, what each paper is called, the remark a new document starts with,
 * the price mode it starts in, whether a sale may take stock below zero, and the
 * business and payment details printed on the paper.
 */

const DAY = "2026-10-05";
createContact({ code: "S-CUS", kind: "ลูกค้า", entity: "นิติบุคคล", name: "บจก. ทดสอบตั้งค่า", taxId: "0105561012346", branch: "สำนักงานใหญ่", address: "1 ถนนทดสอบ", contactName: "", phone: "", email: "", creditDays: 30 });
createProduct({ code: "S-001", name: "สินค้าทดสอบตั้งค่า", type: "นับสต็อก", category: "ทดสอบ", unit: "ชิ้น", units: [], barcode: "", salePrice: 100, buyPrice: 50, minQty: 0, opening: [{ warehouse: "WH-01", qty: 5, cost: 50 }], description: "" });

const quote = (over: Partial<DocInput> = {}): DocInput => ({
  kind: "QT", date: DAY, contact: "S-CUS", creditDays: 30, salesperson: "", project: "", reference: "", warehouse: "WH-01",
  priceMode: "ไม่รวมภาษี", vat: true, discount: { type: "%", value: 0 }, whtRate: 0, note: "",
  lines: [{ product: "S-001", name: "สินค้าทดสอบตั้งค่า", qty: 1, unit: "ชิ้น", price: 100 }],
  ...over,
});

describe("document numbers", () => {
  it("run by day by default: prefix, year-month-day, four digits", () => {
    expect(nextNo("QT", DAY)).toBe("QT202610050001");
  });

  it("can run by month, by year, or straight on from one", () => {
    updateTradeSettings({ numberFormat: "เดือน" });
    expect(createDoc(quote()).no).toBe("QT2026100001");
    expect(createDoc(quote()).no).toBe("QT2026100002");
    updateTradeSettings({ numberFormat: "ปี" });
    expect(nextNo("IV", DAY)).toBe("IV2026000001");
    updateTradeSettings({ numberFormat: "ต่อเนื่อง" });
    expect(nextNo("IV", DAY)).toBe("IV000001");
    updateTradeSettings({ numberFormat: "วัน" });
  });

  it("take the prefix set for the document", () => {
    updateTradeSettings({ prefixes: { ...TRADE_SETTINGS.prefixes, QT: "SV" } });
    expect(createDoc(quote()).no).toBe("SV202610050001");
    updateTradeSettings({ prefixes: { ...TRADE_SETTINGS.prefixes, QT: "QT" } });
  });

  it("refuse an empty, foreign or shared prefix", () => {
    expect(tradeSettingsErrors({ prefixes: { ...TRADE_SETTINGS.prefixes, QT: "" } })["prefix.QT"]).toBe("ใส่ตัวอักษรนำหน้าเลขที่");
    expect(tradeSettingsErrors({ prefixes: { ...TRADE_SETTINGS.prefixes, QT: "ใบ" } })["prefix.QT"]).toBe("ใช้ตัวอักษรภาษาอังกฤษหรือตัวเลข 1–6 ตัว ขึ้นต้นด้วยตัวอักษร");
    expect(tradeSettingsErrors({ prefixes: { ...TRADE_SETTINGS.prefixes, QT: "IV" } })["prefix.QT"]).toBe("ซ้ำกับใบแจ้งหนี้/ใบกำกับภาษี");
    expect(() => updateTradeSettings({ prefixes: { ...TRADE_SETTINGS.prefixes, QT: "IV" } })).toThrow("ซ้ำกับใบแจ้งหนี้/ใบกำกับภาษี");
  });
});

describe("what a document is called", () => {
  it("can be renamed — the source account calls its quotation ใบส่งมอบบริการ", () => {
    expect(docTitle("QT")).toBe("ใบเสนอราคา");
    updateTradeSettings({ titles: { ...TRADE_SETTINGS.titles, QT: "ใบส่งมอบบริการ" } });
    expect(docTitle("QT")).toBe("ใบส่งมอบบริการ");
    expect(tradeSettingsErrors({ titles: { ...TRADE_SETTINGS.titles, QT: " " } })["title.QT"]).toBe("ใส่ชื่อเอกสาร");
  });
});

describe("a new document", () => {
  it("starts with the remark and the price mode set for it", () => {
    updateTradeSettings({ remarks: { QT: "ราคานี้ยืนยัน 30 วัน" }, priceMode: "รวมภาษี" });
    expect(newDocDefaults("QT")).toMatchObject({ note: "ราคานี้ยืนยัน 30 วัน", priceMode: "รวมภาษี", warehouse: "WH-01" });
    expect(newDocDefaults("IV").note).toBe("");
  });

  it("leaves the warehouse for the person to pick when the main one is not the default", () => {
    updateTradeSettings({ mainWarehouse: false });
    expect(newDocDefaults("IV").warehouse).toBe("");
    updateTradeSettings({ mainWarehouse: true });
  });
});

describe("selling beyond the stock on hand", () => {
  it("is refused unless the setting allows stock below zero", () => {
    const sale = quote({ kind: "IV", lines: [{ product: "S-001", name: "สินค้าทดสอบตั้งค่า", qty: 8, unit: "ชิ้น", price: 100 }] });
    expect(() => createDoc(sale)).toThrow(/เหลือ 5 ชิ้น ไม่พอ/);
    updateTradeSettings({ allowNegativeStock: true });
    createDoc(sale);
    expect(onHand("S-001", "WH-01")).toBe(-3);
    updateTradeSettings({ allowNegativeStock: false });
  });

  it("lists a product whose stock is at or below its minimum, as the source product does", () => {
    createProduct({ code: "S-002", name: "สินค้าพอดีขั้นต่ำ", type: "นับสต็อก", category: "ทดสอบ", unit: "ชิ้น", units: [], barcode: "", salePrice: 100, buyPrice: 50, minQty: 4, opening: [{ warehouse: "WH-01", qty: 4, cost: 50 }], description: "" });
    expect(lowStock().some((r) => r.product.code === "S-002")).toBe(true);
  });

  it("drops out of the low-stock list when that list is switched off", () => {
    expect(lowStock().length).toBeGreaterThan(0);
    updateTradeSettings({ showLowStock: false });
    expect(lowStock()).toEqual([]);
    updateTradeSettings({ showLowStock: true });
  });
});

describe("the business and payment details on the paper", () => {
  it("change the one company every module prints under", () => {
    expect(() => updateCompany({ ...COMPANY, taxId: "123" })).toThrow();
    updateCompany({ ...COMPANY, name: "บริษัท ตั้งค่าใหม่ จำกัด" });
    expect(COMPANY.name).toBe("บริษัท ตั้งค่าใหม่ จำกัด");
  });

  it("put each bank account in the lists money is received into and paid from", () => {
    updateTradeSettings({ banks: [{ bank: "กรุงเทพ", number: "111-2-33333-4", branch: "สีลม", name: "บริษัท ตัวอย่าง", online: true }] });
    expect(ACCOUNTS).toEqual(["เงินสด", "กรุงเทพ 111-2-33333-4"]);
    expect(tradeSettingsErrors({ banks: [{ bank: "กรุงเทพ", number: "", branch: "", name: "", online: false }] })["bank.0"]).toBe("ใส่ธนาคารและเลขที่บัญชี");
  });
});
