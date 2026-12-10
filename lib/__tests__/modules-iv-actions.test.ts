import { describe, expect, it } from "vitest";
import { adjustStock, avgCost, createDoc, createProduct, onHand, productOf, transferStock, updateProduct, voidDoc } from "../../demo/modules/sl/data";
import type { DocKind, LineInput } from "../../demo/modules/sl/data";
import { countToAdjust, nextProductCode, stockBalance, stockCard } from "../../demo/modules/iv/data";

/**
 * Stock over the one trade ledger: every figure here comes from documents — the
 * opening balance, goods received, sales, transfers and adjustments — counted in
 * the product's base unit. Worked by hand: 100 @ 10 opening plus 5 boxes of 10 @ 130
 * a box (13 a piece) gives an average cost of (1,000 + 650) ÷ 150 = 11.
 */

const product = (code: string, opening: { warehouse: string; qty: number; cost: number }[]) =>
  createProduct({
    code, name: `สินค้าทดสอบ ${code}`, type: "นับสต็อก", category: "ทดสอบ", unit: "ชิ้น", units: [{ unit: "กล่อง", factor: 10 }],
    barcode: "", salePrice: 20, buyPrice: 10, minQty: 0, opening, description: "",
  });

const doc = (kind: DocKind, contact: string, warehouse: string, lines: LineInput[]) =>
  createDoc({
    kind, date: "2026-09-22", contact, creditDays: 0, salesperson: "", project: "", reference: "", warehouse,
    priceMode: "ไม่รวมภาษี", vat: true, discount: { type: "%", value: 0 }, whtRate: 0, lines, note: "",
  });

const line = (code: string, qty: number, unit: string, price: number): LineInput => ({ product: code, name: `สินค้าทดสอบ ${code}`, qty, unit, price });

product("T-1", [{ warehouse: "WH-01", qty: 100, cost: 10 }]);
doc("RI", "V-001", "WH-01", [line("T-1", 5, "กล่อง", 130)]);
doc("IV", "C-001", "WH-01", [line("T-1", 30, "ชิ้น", 20)]);
transferStock({ date: "2026-09-22", from: "WH-01", to: "WH-02", lines: [{ product: "T-1", qty: 20 }], note: "" });
adjustStock({ date: "2026-09-22", warehouse: "WH-02", reason: "ชำรุด", lines: [{ product: "T-1", qty: -5 }] });

describe("the stock card", () => {
  it("keeps a running balance per warehouse in the base unit", () => {
    const rows = (wh: string) => stockCard("T-1", wh).map((r) => [r.kind, r.in, r.out, r.balance]);
    expect(rows("WH-01")).toEqual([
      ["ยอดยกมา", 100, 0, 100],
      ["รับเข้า", 50, 0, 150],
      ["ขายออก", 0, 30, 120],
      ["โอนออก", 0, 20, 100],
    ]);
    expect(rows("WH-02")).toEqual([
      ["โอนเข้า", 20, 0, 20],
      ["ปรับลด", 0, 5, 15],
    ]);
  });
});

describe("the stock balance", () => {
  it("values what is on hand at the average cost", () => {
    expect(avgCost("T-1")).toBe(11);
    expect(stockBalance().find((r) => r.product.code === "T-1")).toMatchObject({ byWarehouse: { "WH-01": 100, "WH-02": 15 }, total: 115, avgCost: 11, value: 1265 });
  });
});

describe("a stock count", () => {
  it("becomes the adjustment that makes the books match, skipping lines that already match", () => {
    product("T-4", [{ warehouse: "WH-01", qty: 40, cost: 5 }]);
    const lines = countToAdjust("WH-01", [
      { product: "T-1", counted: 97 },
      { product: "T-4", counted: 40 },
    ]);
    expect(lines).toEqual([{ product: "T-1", qty: -3 }]);
    adjustStock({ date: "2026-09-22", warehouse: "WH-01", reason: "ตรวจนับ", lines });
    expect(onHand("T-1", "WH-01")).toBe(97);
  });
});

describe("transfers and adjustments", () => {
  it("refuse to move more than the source warehouse holds, within one warehouse, or a service", () => {
    expect(() => transferStock({ date: "2026-09-22", from: "WH-02", to: "WH-01", lines: [{ product: "T-1", qty: 16 }], note: "" })).toThrow(/ไม่พอ/);
    expect(() => transferStock({ date: "2026-09-22", from: "WH-01", to: "WH-01", lines: [{ product: "T-1", qty: 1 }], note: "" })).toThrow(/ต้องต่างกัน/);
    expect(() => transferStock({ date: "2026-09-22", from: "WH-01", to: "WH-02", lines: [{ product: "S-2001", qty: 1 }], note: "" })).toThrow(/ไม่ได้นับสต็อก/);
  });

  it("refuse an adjustment without a reason or one that takes a warehouse below zero", () => {
    expect(() => adjustStock({ date: "2026-09-22", warehouse: "WH-02", reason: " ", lines: [{ product: "T-1", qty: 1 }] })).toThrow(/เหตุผล/);
    expect(() => adjustStock({ date: "2026-09-22", warehouse: "WH-02", reason: "นับผิด", lines: [{ product: "T-1", qty: -16 }] })).toThrow(/ปรับลดเกิน/);
  });
});

describe("voiding a document that brought stock in", () => {
  it("is refused once those goods have been sold or moved on", () => {
    product("T-2", [{ warehouse: "WH-01", qty: 10, cost: 10 }]);
    const tr = transferStock({ date: "2026-09-22", from: "WH-01", to: "WH-02", lines: [{ product: "T-2", qty: 10 }], note: "" });
    const sale = doc("IV", "C-001", "WH-02", [line("T-2", 8, "ชิ้น", 20)]);
    expect(() => voidDoc(tr.no, "โอนผิด")).toThrow(/ติดลบ/);
    voidDoc(sale.no, "ขายผิด");
    voidDoc(tr.no, "โอนผิด");
    expect(onHand("T-2", "WH-01")).toBe(10);
  });

  it("is refused for goods received that were already sold", () => {
    createProduct({ code: "T-3", name: "สินค้าทดสอบ T-3", type: "นับสต็อก", category: "ทดสอบ", unit: "ชิ้น", units: [], barcode: "", salePrice: 20, buyPrice: 10, minQty: 0, opening: [], description: "" });
    const ri = doc("RI", "V-001", "WH-01", [line("T-3", 10, "ชิ้น", 10)]);
    doc("IV", "C-001", "WH-01", [line("T-3", 6, "ชิ้น", 20)]);
    expect(() => voidDoc(ri.no, "รับผิด")).toThrow(/ติดลบ/);
  });
});

describe("a new product's code", () => {
  it("follows the last code of its type: P- counted, N- not counted, S- service", () => {
    // sample products: P-1001…P-1008, N-3001, S-2001…S-2003
    expect(nextProductCode("นับสต็อก")).toBe("P-1009");
    expect(nextProductCode("ไม่นับสต็อก")).toBe("N-3002");
    expect(nextProductCode("บริการ")).toBe("S-2004");
  });
});

describe("a product already used in documents", () => {
  it("keeps its type and base unit, so its stock history still adds up", () => {
    const p = productOf("T-1")!;
    expect(() => updateProduct("T-1", { ...p, type: "บริการ", opening: [] })).toThrow(/มีเอกสารใช้แล้ว/);
    expect(() => updateProduct("T-1", { ...p, unit: "โหล" })).toThrow(/มีเอกสารใช้แล้ว/);
    expect(updateProduct("T-1", { ...p, salePrice: 25 }).salePrice).toBe(25);
  });
});
