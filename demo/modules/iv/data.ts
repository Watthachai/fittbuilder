import { commit } from "../kit";
import { PRODUCTS, PRODUCT_TYPES, WAREHOUSES, avgCost, cellOf, counted, createProduct, notNumber, numberCell, onHand, productErrors, stockMoves, unmapped } from "../sl/data";
import type { ImportField, ImportMapping, ImportProblem, Product, ProductType } from "../sl/data";

/**
 * สินค้าและสต๊อก — มุมมองสต๊อกบนสมุดเอกสารเล่มเดียวของงานขาย
 *
 * สินค้า คลัง ยอดยกมา และเอกสารที่ทำให้สต๊อกเปลี่ยน (ขาย รับเข้า รับคืน โอน ปรับยอด)
 * อยู่ใน ../sl/data ทั้งหมด ไฟล์นี้แค่เรียงความเคลื่อนไหวเป็นบัตรสต๊อก รวมยอดคงเหลือ
 * และแปลงผลตรวจนับเป็นรายการปรับยอด — ไม่มีตัวเลขสต๊อกชุดที่สอง
 */

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export type CardRow = { date: string; doc: string; kind: string; warehouse: string; in: number; out: number; balance: number; cost?: number };

/** บัตรสต๊อก: ยอดยกมาก่อน แล้วเรียงตามวันที่ตามลำดับที่บันทึก พร้อมยอดคงเหลือสะสม */
export function stockCard(product: string, warehouse?: string): CardRow[] {
  const moves = stockMoves(product)
    .filter((m) => !warehouse || m.warehouse === warehouse)
    // ยอดยกมาก่อน แล้วตามวันที่ — วันเดียวกันคงลำดับที่บันทึกเอกสาร (sort ของ JS คงลำดับเดิมเมื่อเท่ากัน)
    .sort((a, b) => (a.kind === "ยอดยกมา" ? 0 : 1) - (b.kind === "ยอดยกมา" ? 0 : 1) || a.date.localeCompare(b.date));
  let balance = 0;
  return moves.map((m) => {
    balance = round2(balance + m.qty);
    return { date: m.date, doc: m.doc, kind: m.kind, warehouse: m.warehouse, in: m.qty > 0 ? m.qty : 0, out: m.qty < 0 ? -m.qty : 0, balance, cost: m.cost };
  });
}

export type BalanceRow = { product: Product; byWarehouse: Record<string, number>; total: number; avgCost: number; value: number };

/** สินค้าคงเหลือทุกตัวที่นับสต็อก แยกคลัง พร้อมมูลค่าตามต้นทุนเฉลี่ย */
export function stockBalance(): BalanceRow[] {
  return PRODUCTS.filter((p) => p.type === "นับสต็อก").map((p) => {
    const byWarehouse: Record<string, number> = {};
    for (const w of WAREHOUSES) {
      const q = onHand(p.code, w.code);
      if (q !== 0) byWarehouse[w.code] = q;
    }
    const total = onHand(p.code);
    const cost = avgCost(p.code);
    return { product: p, byWarehouse, total, avgCost: cost, value: round2(total * cost) };
  });
}

/** ผลตรวจนับ → รายการปรับยอดที่ทำให้ยอดในระบบเท่ากับที่นับได้ (รายการที่ตรงอยู่แล้วไม่ต้องปรับ) */
export function countToAdjust(warehouse: string, counts: { product: string; counted: number }[]): { product: string; qty: number }[] {
  return counts
    .filter((c) => counted(c.product))
    .map((c) => ({ product: c.product, qty: round2(c.counted - onHand(c.product, warehouse)) }))
    .filter((l) => l.qty !== 0);
}

const PREFIX: Record<ProductType, { head: string; first: number }> = {
  นับสต็อก: { head: "P-", first: 1001 },
  ไม่นับสต็อก: { head: "N-", first: 3001 },
  บริการ: { head: "S-", first: 2001 },
};

/** รหัสสินค้าใหม่ต่อจากรหัสล่าสุดของประเภทเดียวกัน */
export function nextProductCode(type: ProductType): string {
  const { head, first } = PREFIX[type];
  const used = PRODUCTS.map((p) => p.code)
    .filter((c) => c.startsWith(head) && /^\d+$/.test(c.slice(head.length)))
    .map((c) => Number(c.slice(head.length)));
  return head + (used.length ? Math.max(...used) + 1 : first);
}

/* ------------------------------------------------- import from a spreadsheet */

export const PRODUCT_FIELDS: ImportField[] = [
  { key: "code", label: "รหัสสินค้า", aliases: ["รหัส", "code", "sku"] },
  { key: "name", label: "ชื่อสินค้า", required: true, aliases: ["ชื่อ", "name"] },
  { key: "type", label: "ประเภทสินค้า", required: true, aliases: ["ประเภท", "type"] },
  { key: "category", label: "หมวดหมู่", aliases: ["หมวดหมู่สินค้า", "category"] },
  { key: "unit", label: "หน่วย", aliases: ["หน่วยนับ", "unit"] },
  { key: "salePrice", label: "ราคาขาย", aliases: ["sale price", "price"] },
  { key: "buyPrice", label: "ราคาซื้อ", aliases: ["buy price", "cost"] },
  { key: "barcode", label: "บาร์โค้ด", aliases: ["barcode"] },
  { key: "minQty", label: "จำนวนขั้นต่ำ", aliases: ["ขั้นต่ำ", "min"] },
  { key: "openingQty", label: "จำนวนยกมา", aliases: ["ยอดยกมา"] },
  { key: "openingCost", label: "ต้นทุนยกมาต่อหน่วย", aliases: ["ต้นทุนยกมา"] },
  { key: "description", label: "รายละเอียด", aliases: ["description"] },
];

const NUMBERS: [string, string][] = [
  ["salePrice", "ราคาขาย"],
  ["buyPrice", "ราคาซื้อ"],
  ["minQty", "จำนวนขั้นต่ำ"],
  ["openingQty", "จำนวนยกมา"],
  ["openingCost", "ต้นทุนยกมาต่อหน่วย"],
];

/** ตรวจทุกแถวของไฟล์สินค้า: ยอดยกมาเข้าคลังหลัก รหัสว่างได้รหัสใหม่ตามประเภท */
export function previewProducts(rows: string[][], map: ImportMapping): { ready: Product[]; problems: ImportProblem[] } {
  const missing = unmapped(PRODUCT_FIELDS, map);
  if (missing.length) return { ready: [], problems: missing };
  const ready: Product[] = [];
  const problems: ImportProblem[] = [];
  const taken = new Set(PRODUCTS.map((p) => p.code));
  const fresh = (type: ProductType) => {
    let code = nextProductCode(type);
    const head = code.slice(0, 2);
    while (taken.has(code)) code = head + (Number(code.slice(2)) + 1);
    return code;
  };
  rows.slice(1).forEach((r, i) => {
    const row = i + 2;
    const get = (k: string) => cellOf(r, map, k);
    const type = get("type") as ProductType;
    if (!PRODUCT_TYPES.includes(type)) return problems.push({ row, message: "ประเภทสินค้าต้องเป็น บริการ ไม่นับสต็อก หรือ นับสต็อก" });
    if (!get("unit")) return problems.push({ row, message: "ใส่หน่วยนับ" });
    const n: Record<string, number> = {};
    for (const [k, label] of NUMBERS) {
      n[k] = numberCell(get(k));
      if (Number.isNaN(n[k])) return problems.push({ row, message: notNumber(label) });
    }
    if (n.openingQty > 0 && type !== "นับสต็อก") return problems.push({ row, message: "ยอดยกมาใส่ได้เฉพาะสินค้านับสต็อก" });
    const code = get("code") || fresh(type);
    if (taken.has(code)) return problems.push({ row, message: `รหัส ${code} มีอยู่แล้ว` });
    const p: Product = {
      code,
      name: get("name"),
      type,
      category: get("category"),
      unit: get("unit"),
      units: [],
      barcode: get("barcode"),
      salePrice: n.salePrice,
      buyPrice: n.buyPrice,
      minQty: n.minQty,
      opening: n.openingQty > 0 ? [{ warehouse: WAREHOUSES[0].code, qty: n.openingQty, cost: n.openingCost || n.buyPrice }] : [],
      description: get("description"),
    };
    const e = productErrors(p);
    if (Object.keys(e).length) return problems.push({ row, message: Object.values(e)[0] });
    taken.add(code);
    ready.push(p);
  });
  return { ready, problems };
}

export function importProducts(list: Product[]): number {
  return commit(() => list.map((p) => createProduct(p)).length);
}
