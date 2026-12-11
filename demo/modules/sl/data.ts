import { commit, money } from "../kit";
import { COMPANY, TODAY } from "../company";

/**
 * งานขาย ซื้อ สต๊อก — สมุดเอกสารเล่มเดียวของทั้งระบบ
 *
 * ใบเสนอราคา ใบแจ้งหนี้ ใบเสร็จ ใบรับสินค้า ค่าใช้จ่าย ใบสำคัญจ่าย ใบโอนสินค้า
 * และใบปรับยอดสต๊อก อยู่ใน DOCS ชุดเดียว ยอดค้างรับ ยอดค้างจ่าย และสินค้าคงเหลือ
 * จึงคำนวณจากเอกสารที่ออกจริง ไม่มีตัวเลขเก็บซ้ำไว้อีกที่ให้คลาดกัน
 *
 * ทุกการเปลี่ยนแปลงผ่านฟังก์ชันในไฟล์นี้ใน commit() เท่านั้น
 */

export { COMPANY, TODAY };

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** "2026-09-22" + 30 → "2026-10-22" */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "2026-09-22" → "22/09/2569" — วันที่แบบที่พิมพ์ลงเอกสาร */
export function thaiDate(date: string): string {
  if (!date) return "";
  const [y, m, d] = date.split("-");
  return `${d}/${m}/${Number(y) + 543}`;
}

/* ------------------------------------------------------------- contacts */

export type ContactKind = "ลูกค้า" | "ผู้จำหน่าย" | "ลูกค้าและผู้จำหน่าย";
export const CONTACT_KINDS: ContactKind[] = ["ลูกค้า", "ผู้จำหน่าย", "ลูกค้าและผู้จำหน่าย"];

export type Contact = {
  code: string;
  kind: ContactKind;
  entity: "นิติบุคคล" | "บุคคลธรรมดา";
  name: string;
  /** เลขประจำตัวผู้เสียภาษี 13 หลัก — ว่างได้สำหรับบุคคลที่ไม่ขอใบกำกับภาษีเต็มรูป */
  taxId: string;
  /** "สำนักงานใหญ่" หรือ "สาขาที่ 00001" */
  branch: string;
  address: string;
  contactName: string;
  phone: string;
  email: string;
  /** เครดิต (วัน) — ตั้งเป็นค่าเริ่มต้นของเอกสารที่ออกให้รายนี้ */
  creditDays: number;
  bank?: string;
  note?: string;
};

export const CONTACTS: Contact[] = [];

export const isCustomer = (c: Contact) => c.kind !== "ผู้จำหน่าย";
export const isSupplier = (c: Contact) => c.kind !== "ลูกค้า";

/** ตรวจหลักตรวจสอบของเลขประจำตัวผู้เสียภาษี (หลักที่ 13) */
export function taxIdProblem(id: string): string | null {
  if (!/^\d{13}$/.test(id)) return "เลขประจำตัวผู้เสียภาษีต้องเป็นตัวเลข 13 หลัก";
  const digits = id.split("").map(Number);
  const sum = digits.slice(0, 12).reduce((n, d, i) => n + d * (13 - i), 0);
  return (11 - (sum % 11)) % 10 === digits[12] ? null : "เลขประจำตัวผู้เสียภาษีไม่ถูกต้อง (หลักตรวจสอบไม่ตรง)";
}

/** เติมหลักตรวจสอบให้เลข 12 หลัก — ใช้สร้างข้อมูลตัวอย่างที่ผ่านการตรวจ */
function withCheckDigit(first12: string): string {
  const sum = first12.split("").map(Number).reduce((n, d, i) => n + d * (13 - i), 0);
  return first12 + String((11 - (sum % 11)) % 10);
}

export const contactOf = (code: string) => CONTACTS.find((c) => c.code === code);

export function contactErrors(c: Contact, editing?: string): Record<string, string> {
  const e: Record<string, string> = {};
  if (!c.code.trim()) e.code = "ใส่รหัสผู้ติดต่อ";
  else if (c.code !== editing && contactOf(c.code)) e.code = `รหัส ${c.code} มีอยู่แล้ว`;
  if (!c.name.trim()) e.name = "ใส่ชื่อผู้ติดต่อ";
  if (c.taxId) {
    const p = taxIdProblem(c.taxId);
    if (p) e.taxId = p;
  } else if (c.entity === "นิติบุคคล") e.taxId = "นิติบุคคลต้องมีเลขประจำตัวผู้เสียภาษี";
  if (!(c.creditDays >= 0)) e.creditDays = "เครดิตต้องเป็นจำนวนวันตั้งแต่ 0";
  return e;
}

export function createContact(c: Contact): Contact {
  const e = contactErrors(c);
  if (Object.keys(e).length) throw new Error(Object.values(e)[0]);
  return commit(() => {
    const row = { ...c, code: c.code.trim(), name: c.name.trim() };
    CONTACTS.push(row);
    return row;
  });
}

export function updateContact(code: string, next: Contact): Contact {
  const e = contactErrors(next, code);
  if (Object.keys(e).length) throw new Error(Object.values(e)[0]);
  return commit(() => {
    const i = CONTACTS.findIndex((c) => c.code === code);
    if (i < 0) throw new Error(`ไม่พบผู้ติดต่อ ${code}`);
    CONTACTS[i] = { ...next };
    return CONTACTS[i];
  });
}

/** รหัสผู้ติดต่อถัดไป: C-007, V-007 */
export function nextContactCode(kind: ContactKind): string {
  const prefix = kind === "ผู้จำหน่าย" ? "V" : "C";
  const n = CONTACTS.filter((c) => c.code.startsWith(prefix + "-")).map((c) => Number(c.code.slice(2)) || 0);
  return `${prefix}-${String(Math.max(0, ...n) + 1).padStart(3, "0")}`;
}

/* ------------------------------------------------- import from a spreadsheet */

/** อ่าน CSV ที่บันทึกจาก Excel: ช่องในเครื่องหมายคำพูดมีจุลภาคและขึ้นบรรทัดได้ แถวว่างถูกข้าม */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const src = text.replace(/^﻿/, "");
  const end = () => {
    row.push(cell);
    if (row.some((c) => c !== "")) rows.push(row);
    row = [];
    cell = "";
  };
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++;
      end();
    } else cell += ch;
  }
  if (cell !== "" || row.length) end();
  return rows;
}

/** ช่องข้อมูลที่นำเข้าได้ ชื่อหัวคอลัมน์ที่จับคู่ให้เอง และช่องที่ต้องมี */
export type ImportField = { key: string; label: string; required?: boolean; aliases: string[] };
export type ImportProblem = { row: number; message: string };
/** ช่องข้อมูล → ลำดับคอลัมน์ในไฟล์ (-1 = ไม่ได้จับคู่) */
export type ImportMapping = Record<string, number>;

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/** จับคู่หัวคอลัมน์กับช่องข้อมูลจากชื่อ ไม่สนช่องว่างและตัวพิมพ์ คอลัมน์หนึ่งใช้ได้ครั้งเดียว */
export function guessMapping(header: string[], fields: ImportField[]): ImportMapping {
  const used = new Set<number>();
  const map: ImportMapping = {};
  for (const f of fields) {
    const names = [f.label, ...f.aliases].map(norm);
    const i = header.findIndex((h, j) => !used.has(j) && names.includes(norm(h)));
    map[f.key] = i;
    if (i >= 0) used.add(i);
  }
  return map;
}

/** ช่องที่ต้องมีแต่ยังไม่ได้จับคู่ */
export function unmapped(fields: ImportField[], map: ImportMapping): ImportProblem[] {
  const missing = fields.filter((f) => f.required && !(map[f.key] >= 0));
  return missing.length ? [{ row: 1, message: `จับคู่คอลัมน์ ${missing.map((f) => f.label).join(", ")} ก่อน` }] : [];
}

/** ค่าของช่องในแถว ตามคอลัมน์ที่จับคู่ไว้ */
export const cellOf = (row: string[], map: ImportMapping, key: string) => (map[key] >= 0 ? (row[map[key]] ?? "").trim() : "");

/** ตัวเลขจากช่องในไฟล์: "1,250.50" → 1250.5 · ว่าง → 0 · อ่านไม่ได้ → NaN */
export function numberCell(v: string): number {
  const s = v.replace(/[,\s]/g, "");
  if (!s) return 0;
  return /^-?\d+(\.\d+)?$/.test(s) ? Number(s) : NaN;
}

export const notNumber = (label: string) => `${label}${label.endsWith(")") ? " " : ""}ต้องเป็นตัวเลข`;

export const CONTACT_FIELDS: ImportField[] = [
  { key: "kind", label: "ประเภทผู้ติดต่อ", required: true, aliases: ["ประเภท", "type"] },
  { key: "entity", label: "นิติบุคคลหรือบุคคลธรรมดา", aliases: ["ประเภทบุคคล", "entity"] },
  { key: "code", label: "รหัสผู้ติดต่อ", aliases: ["รหัส", "code"] },
  { key: "name", label: "ชื่อ", required: true, aliases: ["ชื่อผู้ติดต่อ", "ชื่อลูกค้า", "ชื่อผู้จำหน่าย", "name"] },
  { key: "taxId", label: "เลขประจำตัวผู้เสียภาษี", aliases: ["เลขผู้เสียภาษี", "tax id", "taxid"] },
  { key: "branch", label: "สำนักงานใหญ่หรือสาขา", aliases: ["สาขา", "branch"] },
  { key: "address", label: "ที่อยู่", aliases: ["address"] },
  { key: "contactName", label: "ผู้ติดต่อ", aliases: ["ชื่อผู้ประสานงาน", "contact"] },
  { key: "phone", label: "เบอร์โทร", aliases: ["โทรศัพท์", "phone"] },
  { key: "email", label: "อีเมล", aliases: ["email", "e-mail"] },
  { key: "creditDays", label: "เครดิต (วัน)", aliases: ["เครดิต", "credit"] },
];

/** ตรวจทุกแถวของไฟล์รายชื่อ: แถวที่ผ่านได้รหัสใหม่ต่อจากรหัสล่าสุด แถวที่ไม่ผ่านบอกเหตุผล */
export function previewContacts(rows: string[][], map: ImportMapping): { ready: Contact[]; problems: ImportProblem[] } {
  const missing = unmapped(CONTACT_FIELDS, map);
  if (missing.length) return { ready: [], problems: missing };
  const ready: Contact[] = [];
  const problems: ImportProblem[] = [];
  const taken = new Set(CONTACTS.map((c) => c.code));
  const fresh = (kind: ContactKind) => {
    const prefix = kind === "ผู้จำหน่าย" ? "V" : "C";
    const n = [...taken].filter((c) => c.startsWith(prefix + "-")).map((c) => Number(c.slice(2)) || 0);
    return `${prefix}-${String(Math.max(0, ...n) + 1).padStart(3, "0")}`;
  };
  rows.slice(1).forEach((r, i) => {
    const row = i + 2;
    const get = (k: string) => cellOf(r, map, k);
    const kind = get("kind") as ContactKind;
    if (!CONTACT_KINDS.includes(kind)) return problems.push({ row, message: "ประเภทผู้ติดต่อต้องเป็น ลูกค้า ผู้จำหน่าย หรือ ลูกค้าและผู้จำหน่าย" });
    const credit = numberCell(get("creditDays"));
    if (Number.isNaN(credit)) return problems.push({ row, message: notNumber("เครดิต (วัน)") });
    // Excel ตัดเลข 0 หน้าเลขผู้เสียภาษีที่พิมพ์เป็นตัวเลข เหลือ 12 หลัก
    const digits = get("taxId").replace(/\D/g, "");
    const taxId = digits.length === 12 ? "0" + digits : digits;
    const entityText = get("entity");
    if (entityText && entityText !== "นิติบุคคล" && entityText !== "บุคคลธรรมดา") return problems.push({ row, message: "ใส่ นิติบุคคล หรือ บุคคลธรรมดา" });
    const entity = (entityText || (taxId ? "นิติบุคคล" : "บุคคลธรรมดา")) as Contact["entity"];
    const code = get("code") || fresh(kind);
    if (taken.has(code)) return problems.push({ row, message: `รหัส ${code} มีอยู่แล้ว` });
    const c: Contact = {
      code,
      kind,
      entity,
      name: get("name"),
      taxId,
      branch: get("branch") || (entity === "นิติบุคคล" ? "สำนักงานใหญ่" : ""),
      address: get("address"),
      contactName: get("contactName"),
      phone: get("phone"),
      email: get("email"),
      creditDays: credit,
    };
    const e = contactErrors(c);
    if (Object.keys(e).length) return problems.push({ row, message: Object.values(e)[0] });
    taken.add(code);
    ready.push(c);
  });
  return { ready, problems };
}

export function importContacts(list: Contact[]): number {
  return commit(() => list.map((c) => createContact(c)).length);
}

/* ------------------------------------------------------- products, stock */

export type ProductType = "บริการ" | "ไม่นับสต็อก" | "นับสต็อก";
export const PRODUCT_TYPES: ProductType[] = ["บริการ", "ไม่นับสต็อก", "นับสต็อก"];

export type Product = {
  code: string;
  name: string;
  type: ProductType;
  category: string;
  /** หน่วยหลัก — สต๊อกนับเป็นหน่วยนี้ */
  unit: string;
  /** หน่วยอื่นที่ขายได้ เช่น กล่อง = 10 ชิ้น — ตัดสต๊อกเป็นหน่วยหลักตามตัวคูณ */
  units: { unit: string; factor: number }[];
  barcode: string;
  salePrice: number;
  buyPrice: number;
  /** จำนวนขั้นต่ำ — เหลือเท่านี้หรือต่ำกว่าขึ้นในสินค้าใกล้หมด (0 = ไม่เตือน) */
  minQty: number;
  /** ยอดยกมาแต่ละคลัง พร้อมต้นทุนต่อหน่วย */
  opening: { warehouse: string; qty: number; cost: number }[];
  description: string;
  active?: boolean;
};

export const PRODUCTS: Product[] = [];
export const productOf = (code: string) => PRODUCTS.find((p) => p.code === code);
export const counted = (code: string) => productOf(code)?.type === "นับสต็อก";

/** ตัวคูณจากหน่วยที่ขายเป็นหน่วยหลัก */
export function unitFactor(code: string, unit: string): number {
  const p = productOf(code);
  if (!p || unit === p.unit) return 1;
  return p.units.find((u) => u.unit === unit)?.factor ?? 1;
}

export function productErrors(p: Product, editing?: string): Record<string, string> {
  const e: Record<string, string> = {};
  if (!p.code.trim()) e.code = "ใส่รหัสสินค้า";
  else if (p.code !== editing && productOf(p.code)) e.code = `รหัส ${p.code} มีอยู่แล้ว`;
  if (!p.name.trim()) e.name = "ใส่ชื่อสินค้า";
  if (!p.unit.trim()) e.unit = "ใส่หน่วยหลัก";
  if (p.salePrice < 0 || p.buyPrice < 0) e.salePrice = "ราคาต้องไม่ติดลบ";
  if (p.units.some((u) => !u.unit.trim() || !(u.factor > 1))) e.units = "หน่วยเพิ่มต้องมีชื่อและตัวคูณมากกว่า 1";
  if (p.opening.some((o) => !(o.qty > 0) || o.cost < 0 || !warehouseOf(o.warehouse))) e.opening = "ยอดยกมาต้องระบุคลัง จำนวนมากกว่า 0 และต้นทุน";
  if (p.type !== "นับสต็อก" && p.opening.length) e.opening = "ยอดยกมาใช้กับสินค้านับสต็อกเท่านั้น";
  // ประเภทและหน่วยหลักกำหนดว่าเอกสารเก่าตัดสต๊อกอย่างไร เปลี่ยนหลังมีเอกสารใช้แล้วประวัติจะไม่ตรง
  const was = editing ? productOf(editing) : undefined;
  if (was && (p.type !== was.type || p.unit !== was.unit) && DOCS.some((d) => d.lines.some((l) => l.product === editing))) {
    e.type = `สินค้านี้มีเอกสารใช้แล้ว เปลี่ยนประเภทหรือหน่วยหลักไม่ได้ — สร้างรหัสใหม่แทน`;
  }
  return e;
}

export function createProduct(p: Product): Product {
  const e = productErrors(p);
  if (Object.keys(e).length) throw new Error(Object.values(e)[0]);
  return commit(() => {
    const row = { ...p, active: p.active ?? true };
    PRODUCTS.push(row);
    return row;
  });
}

export function updateProduct(code: string, next: Product): Product {
  const e = productErrors(next, code);
  if (Object.keys(e).length) throw new Error(Object.values(e)[0]);
  return commit(() => {
    const i = PRODUCTS.findIndex((p) => p.code === code);
    if (i < 0) throw new Error(`ไม่พบสินค้า ${code}`);
    PRODUCTS[i] = { ...next };
    return PRODUCTS[i];
  });
}

export type Warehouse = { code: string; name: string; address: string };
export const WAREHOUSES: Warehouse[] = [
  { code: "WH-01", name: "คลังสินค้าหลัก", address: "99/9 ถนนรัชดาภิเษก แขวงดินแดง เขตดินแดง กรุงเทพมหานคร" },
  { code: "WH-02", name: "คลังหน้าร้าน", address: "ชั้น 1 อาคารตัวอย่างทาวเวอร์" },
];
export const warehouseOf = (code: string) => WAREHOUSES.find((w) => w.code === code);

export function createWarehouse(w: Warehouse): Warehouse {
  if (!w.code.trim() || !w.name.trim()) throw new Error("ใส่รหัสและชื่อคลัง");
  if (warehouseOf(w.code)) throw new Error(`รหัสคลัง ${w.code} มีอยู่แล้ว`);
  if (WAREHOUSES.length >= 50) throw new Error("สร้างคลังได้สูงสุด 50 คลัง");
  return commit(() => {
    WAREHOUSES.push({ ...w });
    return w;
  });
}

/* ------------------------------------------------------------ documents */

export type DocKind = "QT" | "BL" | "IV" | "RE" | "CA" | "CN" | "DN" | "PO" | "RI" | "EXP" | "PAY" | "TR" | "ADJ";

export const KIND_LABEL: Record<DocKind, string> = {
  QT: "ใบเสนอราคา",
  BL: "ใบวางบิล",
  IV: "ใบแจ้งหนี้/ใบกำกับภาษี",
  RE: "ใบเสร็จรับเงิน",
  CA: "ใบกำกับภาษี/ใบเสร็จรับเงิน (ขายเงินสด)",
  CN: "ใบลดหนี้",
  DN: "ใบเพิ่มหนี้",
  PO: "ใบสั่งซื้อ",
  RI: "ใบรับสินค้า",
  EXP: "ค่าใช้จ่าย",
  PAY: "ใบสำคัญจ่าย",
  TR: "ใบโอนสินค้า",
  ADJ: "ใบปรับยอดสต๊อก",
};

export const SALES_KINDS: DocKind[] = ["QT", "BL", "IV", "RE", "CA", "CN", "DN"];
export const PURCHASE_KINDS: DocKind[] = ["PO", "RI", "EXP", "PAY"];

export type PriceMode = "ไม่รวมภาษี" | "รวมภาษี";
export type Discount = { type: "%" | "บาท"; value: number };
export type PayMethod = "เงินสด" | "โอนเงิน" | "เช็ค" | "บัตรเครดิต";
export const PAY_METHODS: PayMethod[] = ["เงินสด", "โอนเงิน", "เช็ค", "บัตรเครดิต"];
export const ACCOUNTS = ["เงินสด", "กสิกรไทย 123-1-23456-7", "ไทยพาณิชย์ 456-7-89012-3"];
export const WHT_RATES = [0, 1, 1.5, 2, 3, 5];
export const SALESPEOPLE = ["สมชาย ขายเก่ง", "วิไล ใจดี", "ธนพล รุ่งเรือง"];

/* ------------------------------------------------------------ settings */

/**
 * ภาษีมูลค่าเพิ่ม ส่วนลด และหัก ณ ที่จ่าย — คิดทั้งเอกสาร (false) หรือตั้งแยกรายการ (true)
 * เอกสารเก็บไว้ตั้งแต่สร้าง เปลี่ยนตั้งค่าภายหลังจึงไม่เปลี่ยนยอดเอกสารเก่า
 */
export type LineMode = { vat: boolean; discount: boolean; wht: boolean };
export const DOC_LEVEL: LineMode = { vat: false, discount: false, wht: false };


/** วิธีรันเลขที่เอกสาร: ต่อวัน ต่อเดือน ต่อปี หรือเลขต่อเนื่องไม่ขึ้นใหม่ */
export type NumberFormat = "วัน" | "เดือน" | "ปี" | "ต่อเนื่อง";
export const NUMBER_FORMATS: { value: NumberFormat; label: string; example: string }[] = [
  { value: "วัน", label: "ปี/เดือน/วัน", example: "IV202610050001" },
  { value: "เดือน", label: "ปี/เดือน", example: "IV2026100001" },
  { value: "ปี", label: "ปี", example: "IV2026000001" },
  { value: "ต่อเนื่อง", label: "เลขต่อเนื่อง", example: "IV000001" },
];

export type BankAccount = { bank: string; number: string; branch: string; name: string; online: boolean };

/** สีหัวเอกสารที่พิมพ์ */
export const PAPER_COLORS = [
  { name: "เทาเข้ม", hex: "#1e293b" },
  { name: "น้ำเงิน", hex: "#1d4ed8" },
  { name: "เขียว", hex: "#047857" },
  { name: "แดงเลือดหมู", hex: "#9f1239" },
];

/**
 * ตั้งค่าเอกสาร — เลขที่ ชื่อเอกสาร ค่าเริ่มต้นของเอกสารใหม่ หน้าตากระดาษ
 * และช่องทางรับชำระที่พิมพ์ท้ายเอกสาร ข้อมูลกิจการแก้ที่ COMPANY ชุดเดียวกับทุกโมดูล
 */
export const TRADE_SETTINGS = {
  numberFormat: "วัน" as NumberFormat,
  prefixes: { QT: "QT", BL: "BL", IV: "IV", RE: "RE", CA: "CA", CN: "CN", DN: "DN", PO: "PO", RI: "RI", EXP: "EXP", PAY: "PAY", TR: "TR", ADJ: "ADJ" } as Record<DocKind, string>,
  titles: {
    QT: "ใบเสนอราคา",
    BL: "ใบวางบิล",
    IV: "ใบแจ้งหนี้/ใบกำกับภาษี",
    RE: "ใบเสร็จรับเงิน",
    CA: "ใบกำกับภาษี/ใบเสร็จรับเงิน",
    CN: "ใบลดหนี้/ใบกำกับภาษี",
    DN: "ใบเพิ่มหนี้/ใบกำกับภาษี",
    PO: "ใบสั่งซื้อ",
    RI: "ใบรับสินค้า",
    EXP: "บันทึกค่าใช้จ่าย",
    PAY: "ใบสำคัญจ่าย",
    TR: "ใบโอนสินค้า",
    ADJ: "ใบปรับยอดสต๊อก",
  } as Record<DocKind, string>,
  /** ราคาที่เอกสารใหม่เริ่มด้วย */
  priceMode: "ไม่รวมภาษี" as PriceMode,
  /** ภาษี ส่วนลด และหัก ณ ที่จ่าย คิดทั้งเอกสารหรือแยกรายการ — ตั้งแยกเอกสารขายกับเอกสารซื้อและค่าใช้จ่าย */
  lineMode: { sales: { ...DOC_LEVEL }, purchase: { ...DOC_LEVEL } } as { sales: LineMode; purchase: LineMode },
  /** แสดงช่องคลังสินค้าบนเอกสาร — ปิดแล้วตัดและรับเข้าคลังหลักเสมอ */
  showWarehouse: true,
  /** ตั้งคลังหลักให้เอกสารใหม่ — ปิดแล้วต้องเลือกคลังเองทุกครั้ง */
  mainWarehouse: true,
  /** ขายสินค้านับสต็อกเกินจำนวนคงเหลือได้ (ใบแจ้งหนี้และขายเงินสดเท่านั้น) */
  allowNegativeStock: false,
  /** แสดงรายการสินค้าใกล้หมด */
  showLowStock: true,
  /** หมายเหตุที่เอกสารใหม่แต่ละประเภทเริ่มด้วย */
  remarks: {} as Partial<Record<DocKind, string>>,
  /** โลโก้และตรายางอิเล็กทรอนิกส์ (data URL) — ว่าง = ไม่พิมพ์ */
  logo: "",
  stamp: "",
  color: PAPER_COLORS[0].hex,
  /** ช่องลงนามท้ายเอกสาร ซ้ายและขวา */
  signLeft: "ผู้รับเอกสาร",
  signRight: "ผู้มีอำนาจลงนาม",
  /** ข้อมูลการรับชำระที่พิมพ์ท้ายใบเสนอราคา ใบวางบิล และใบแจ้งหนี้ */
  cashNote: "",
  transferNote: "โอนเข้าบัญชีบริษัทตามด้านล่าง แล้วส่งหลักฐานการโอนมาที่ฝ่ายบัญชี",
  chequeNote: "สั่งจ่ายในนามบริษัท ขีดคร่อม A/C Payee Only",
  banks: [
    { bank: "กสิกรไทย", number: "123-1-23456-7", branch: "รัชดาภิเษก", name: "บริษัท ตัวอย่างอุตสาหกรรม จำกัด", online: true },
    { bank: "ไทยพาณิชย์", number: "456-7-89012-3", branch: "ห้วยขวาง", name: "บริษัท ตัวอย่างอุตสาหกรรม จำกัด", online: false },
  ] as BankAccount[],
};
export type TradeSettings = typeof TRADE_SETTINGS;

export const docTitle = (kind: DocKind) => TRADE_SETTINGS.titles[kind];

const PREFIX = /^[A-Z][A-Z0-9]{0,5}$/;

export function tradeSettingsErrors(next: Partial<TradeSettings>): Record<string, string> {
  const e: Record<string, string> = {};
  if (next.prefixes) {
    const kinds = Object.keys(next.prefixes) as DocKind[];
    for (const k of kinds) {
      const p = next.prefixes[k].trim();
      if (!p) e[`prefix.${k}`] = "ใส่ตัวอักษรนำหน้าเลขที่";
      else if (!PREFIX.test(p)) e[`prefix.${k}`] = "ใช้ตัวอักษรภาษาอังกฤษหรือตัวเลข 1–6 ตัว ขึ้นต้นด้วยตัวอักษร";
      else {
        const other = kinds.find((o) => o !== k && next.prefixes![o].trim() === p);
        if (other) e[`prefix.${k}`] = `ซ้ำกับ${KIND_LABEL[other]}`;
      }
    }
  }
  if (next.titles) for (const k of Object.keys(next.titles) as DocKind[]) if (!next.titles[k].trim()) e[`title.${k}`] = "ใส่ชื่อเอกสาร";
  if (next.banks) next.banks.forEach((b, i) => { if (!b.bank.trim() || !b.number.trim()) e[`bank.${i}`] = "ใส่ธนาคารและเลขที่บัญชี"; });
  if (next.signLeft !== undefined && !next.signLeft.trim()) e.signLeft = "ใส่ชื่อช่องลงนาม";
  if (next.signRight !== undefined && !next.signRight.trim()) e.signRight = "ใส่ชื่อช่องลงนาม";
  return e;
}

/** บัญชีที่รับและจ่ายเงินได้: เงินสด และทุกบัญชีธนาคารในข้อมูลการรับชำระ */
function syncAccounts() {
  ACCOUNTS.splice(0, ACCOUNTS.length, "เงินสด", ...TRADE_SETTINGS.banks.map((b) => `${b.bank} ${b.number}`));
}

export function updateTradeSettings(next: Partial<TradeSettings>): TradeSettings {
  const e = tradeSettingsErrors(next);
  if (Object.keys(e).length) throw new Error(Object.values(e)[0]);
  return commit(() => {
    Object.assign(TRADE_SETTINGS, next);
    if (next.prefixes) for (const k of Object.keys(next.prefixes) as DocKind[]) TRADE_SETTINGS.prefixes[k] = next.prefixes[k].trim();
    if (next.banks) syncAccounts();
    return TRADE_SETTINGS;
  });
}

/** ข้อมูลกิจการที่พิมพ์บนเอกสารของทุกโมดูล */
export function updateCompany(info: { name: string; address: string; taxId: string; branch: string; phone: string }): typeof COMPANY {
  if (!info.name.trim()) throw new Error("ใส่ชื่อกิจการ");
  const problem = taxIdProblem(info.taxId);
  if (problem) throw new Error(problem);
  return commit(() => Object.assign(COMPANY, { name: info.name.trim(), address: info.address.trim(), taxId: info.taxId, branch: info.branch.trim(), phone: info.phone.trim() }));
}

/** สิ่งที่เอกสารใหม่เริ่มด้วยตามตั้งค่า */
export function newDocDefaults(kind: DocKind): { priceMode: PriceMode; note: string; warehouse: string; lineMode: LineMode } {
  return {
    lineMode: { ...TRADE_SETTINGS.lineMode[PURCHASE_KINDS.includes(kind) ? "purchase" : "sales"] },
    priceMode: TRADE_SETTINGS.priceMode,
    note: TRADE_SETTINGS.remarks[kind] ?? "",
    warehouse: TRADE_SETTINGS.mainWarehouse || !TRADE_SETTINGS.showWarehouse ? WAREHOUSES[0].code : "",
  };
}

/**
 * หมวดหมู่ค่าใช้จ่ายสำหรับ SME — แยกเป็นค่าใช้จ่าย ต้นทุน และสินทรัพย์
 * หมวดสินทรัพย์ขึ้นทะเบียนสินทรัพย์และคิดค่าเสื่อมได้ในงานซื้อ
 */
export const EXPENSE_CATEGORIES: { group: "ค่าใช้จ่าย" | "ต้นทุน" | "สินทรัพย์"; name: string }[] = [
  ...[
    "การตลาดและโฆษณา", "ส่งเสริมการขาย", "รับรอง/เลี้ยงลูกค้า", "ค่าเดินทางและที่พัก", "ค่าน้ำมัน/แก๊ส/รถยนต์", "ค่าขนส่งสินค้า/ลอจิสติกส์",
    "ค่าเช่า", "เบี้ยประกัน", "ค่าธรรมเนียมธนาคาร", "ภาษีและทะเบียน", "สินค้า/วัตถุดิบ/แพคเกจจิ้ง", "ซื้อสินค้าไว้ขาย", "ซื้อของ/วัสดุไว้ให้บริการ",
    "สินค้าตัวอย่าง/ของแจกแถม", "ออฟฟิศ", "ค่าส่งเอกสาร/เมสเซนเจอร์/ไปรษณีย์", "โปรแกรม/ซอฟท์แวร์/แอพลิเคชั่น", "วัสดุสำนักงาน/เครื่องเขียน",
    "ค่าเช่าออฟฟิศ", "โทรศัพท์", "ค่าไฟ", "อินเตอร์เน็ต", "ค่าน้ำ", "ค่าจ้าง/บริการ", "บริการทั่วไป/ฟรีแลนซ์", "บริการด้านบัญชี", "เงินเดือน/ค่าจ้าง",
    "เบี้ยเลี้ยง", "ประกันสังคม", "สวัสดิการพนักงาน", "ค่าล่วงเวลา", "ค่าคอมมิชชั่นพนักงานขาย", "ค่านายหน้าและส่วนแบ่งการขาย", "ซ่อมแซมบำรุงรักษา",
    "ดอกเบี้ยเงินกู้ยืม", "เบ็ดเตล็ด", "ค่าใช้จ่ายทั่วไป",
  ].map((name) => ({ group: "ค่าใช้จ่าย" as const, name })),
  { group: "ต้นทุน", name: "เงินมัดจำ/ประกัน" },
  ...["ซื้อของไว้ใช้ในธุรกิจ", "คอมพิวเตอร์/อุปกรณ์ไอที", "เฟอร์นิเจอร์/อุปกรณ์สำนักงาน", "เฟอร์นิเจอร์และตกแต่งสำนักงาน", "ยานพาหนะ", "ซอฟท์แวร์คอมพิวเตอร์"].map(
    (name) => ({ group: "สินทรัพย์" as const, name }),
  ),
];
export const categoryGroup = (name: string) => EXPENSE_CATEGORIES.find((c) => c.name === name)?.group;

/** discount: ส่วนลดของรายการ (บาท) · vat: รายการนี้มี VAT 7% · wht: อัตราหัก ณ ที่จ่ายของรายการ — ใช้เมื่อเอกสารตั้งแยกรายการ */
export type Line = { key: string; product: string; name: string; qty: number; unit: string; price: number; category?: string; discount?: number; vat?: boolean; wht?: number };
export type LineInput = Omit<Line, "key"> & { key?: string };
export type Payment = { date: string; method: PayMethod; account: string; fee: number; chequeNo?: string };
export type Allocation = { doc: string; amount: number };

export type Doc = {
  no: string;
  kind: DocKind;
  date: string;
  contact: string;
  creditDays: number;
  dueDate: string;
  salesperson: string;
  project: string;
  reference: string;
  warehouse: string;
  priceMode: PriceMode;
  vat: boolean;
  discount: Discount;
  whtRate: number;
  /** ไม่มี = คิดทั้งเอกสาร */
  lineMode?: LineMode;
  lines: Line[];
  note: string;
  status: string;
  /** เอกสารที่ใบนี้สร้างมาจาก */
  source?: string;
  /** งวดแบ่งจ่ายหรือเงินมัดจำของใบเสนอราคา */
  part?: { kind: "instalment" | "deposit"; pct?: number; amount: number; n?: number };
  /** ใบวางบิลรวม ใบเสร็จ ใบสำคัญจ่าย — เอกสารที่ครอบคลุมและยอดที่ตัดแต่ละใบ */
  refs: Allocation[];
  /** การรับหรือจ่ายเงินที่บันทึกแล้ว */
  payment?: Payment;
  reason?: string;
  /** ใบลดหนี้: รับคืนสินค้าเข้าคลัง */
  returnStock?: boolean;
  /** ใบโอนสินค้า: คลังปลายทาง */
  toWarehouse?: string;
  history: { at: string; text: string }[];
};

export type DocInput = {
  kind: DocKind;
  date: string;
  contact: string;
  creditDays: number;
  salesperson: string;
  project: string;
  reference: string;
  warehouse: string;
  priceMode: PriceMode;
  vat: boolean;
  discount: Discount;
  whtRate: number;
  lineMode?: LineMode;
  lines: LineInput[];
  note: string;
  payment?: Payment;
  source?: string;
};

export const DOCS: Doc[] = [];
export function docOf(no: string): Doc {
  const d = DOCS.find((x) => x.no === no);
  if (!d) throw new Error(`ไม่พบเอกสาร ${no}`);
  return d;
}
export const findDoc = (no: string) => DOCS.find((x) => x.no === no);
export const docsOf = (kind: DocKind) => DOCS.filter((d) => d.kind === kind);
const live = (d: Doc) => d.status !== "ยกเลิก";

/**
 * เลขที่เอกสาร: ตัวอักษรนำหน้าตามตั้งค่า + วันที่ตามรูปแบบ + เลขรัน
 * ปี/เดือน/วัน QT202609220001 · ปี/เดือน QT2026090001 · ปี QT2026000001 · ต่อเนื่อง QT000001
 * เปลี่ยนรูปแบบกลางปีแล้วเลขอาจกระโดด แต่ไม่ซ้ำกับใบที่มีอยู่
 */
export function nextNo(kind: DocKind, date: string): string {
  const ymd = date.replaceAll("-", "");
  const f = TRADE_SETTINGS.numberFormat;
  const head = TRADE_SETTINGS.prefixes[kind] + (f === "วัน" ? ymd : f === "เดือน" ? ymd.slice(0, 6) : f === "ปี" ? ymd.slice(0, 4) : "");
  const width = f === "วัน" || f === "เดือน" ? 4 : 6;
  const digits = new RegExp(`^\\d{${width}}$`);
  let n = DOCS.reduce((max, d) => {
    const tail = d.no.slice(head.length);
    return d.no.startsWith(head) && digits.test(tail) ? Math.max(max, Number(tail)) : max;
  }, 0);
  let no = "";
  do no = head + String(++n).padStart(width, "0");
  while (DOCS.some((d) => d.no === no));
  return no;
}

export type Totals = {
  /** รวมเป็นเงิน — หลังส่วนลดรายการแล้วเมื่อตั้งส่วนลดแยกรายการ */
  subtotal: number;
  /** ส่วนลดทั้งเอกสาร */
  discount: number;
  afterDiscount: number;
  /** มูลค่าก่อนภาษีของทั้งเอกสาร (รวมรายการที่ไม่มี VAT) */
  vatBase: number;
  /** มูลค่าที่คำนวณภาษี */
  taxable: number;
  /** มูลค่าที่ไม่มีหรือยกเว้นภาษี */
  exempt: number;
  vat: number;
  total: number;
  /** ยอดก่อนภาษีของรายการที่ถูกหัก ณ ที่จ่าย */
  whtBase: number;
  wht: number;
  payable: number;
};

type TotalsInput = {
  lines: { qty: number; price: number; discount?: number; vat?: boolean; wht?: number }[];
  priceMode: PriceMode;
  vat: boolean;
  discount: Discount;
  whtRate: number;
  lineMode?: LineMode;
};

const byLine = (m?: LineMode) => Boolean(m && (m.vat || m.discount || m.wht));

/** ยอดก่อนภาษีของแต่ละรายการ หลังส่วนลดรายการ ส่วนลดทั้งเอกสาร และถอด VAT ออกจากราคาที่รวมภาษี */
export function lineNets(d: TotalsInput): number[] {
  const m = d.lineMode ?? DOC_LEVEL;
  const after = d.lines.map((l) => l.qty * l.price - (m.discount ? (l.discount ?? 0) : 0));
  const subtotal = after.reduce((n, x) => n + x, 0);
  const docDiscount = m.discount ? 0 : d.discount.type === "%" ? (subtotal * d.discount.value) / 100 : d.discount.value;
  const share = subtotal ? (subtotal - docDiscount) / subtotal : 0;
  return d.lines.map((l, i) => {
    const taxed = m.vat ? (l.vat ?? true) : d.vat;
    return after[i] * share * (taxed && d.priceMode === "รวมภาษี" ? 100 / 107 : 1);
  });
}

/**
 * ยอดเงินของเอกสาร: รวมรายการ → หักส่วนลด → ภาษีมูลค่าเพิ่ม 7% (บวกเพิ่ม หรือถอดออก
 * จากราคาที่รวมภาษีแล้ว) → หัก ณ ที่จ่ายคิดจากยอดก่อนภาษี → ยอดที่ต้องชำระ
 */
export function docTotals(d: TotalsInput): Totals {
  if (byLine(d.lineMode)) return lineTotals(d, d.lineMode!);
  const subtotal = round2(d.lines.reduce((n, l) => n + l.qty * l.price, 0));
  const discount = round2(d.discount.type === "%" ? (subtotal * d.discount.value) / 100 : d.discount.value);
  const afterDiscount = round2(subtotal - discount);
  let vatBase = afterDiscount;
  let vat = 0;
  let total = afterDiscount;
  if (d.vat && d.priceMode === "รวมภาษี") {
    vatBase = round2((afterDiscount * 100) / 107);
    vat = round2(afterDiscount - vatBase);
  } else if (d.vat) {
    vat = round2(afterDiscount * 0.07);
    total = round2(afterDiscount + vat);
  }
  const wht = round2((vatBase * d.whtRate) / 100);
  return {
    subtotal, discount, afterDiscount, vatBase, taxable: d.vat ? vatBase : 0, exempt: d.vat ? 0 : vatBase, vat, total,
    whtBase: d.whtRate ? vatBase : 0, wht, payable: round2(total - wht),
  };
}

/** ยอดเงินเมื่อตั้งภาษี ส่วนลด หรือหัก ณ ที่จ่ายแยกรายการ — คิดทีละรายการแล้วรวม */
function lineTotals(d: TotalsInput, m: LineMode): Totals {
  const subtotal = round2(d.lines.reduce((n, l) => n + l.qty * l.price - (m.discount ? (l.discount ?? 0) : 0), 0));
  const discount = m.discount ? 0 : round2(d.discount.type === "%" ? (subtotal * d.discount.value) / 100 : d.discount.value);
  const afterDiscount = round2(subtotal - discount);
  const nets = lineNets(d);
  const taxed = d.lines.map((l) => (m.vat ? (l.vat ?? true) : d.vat));
  const rate = d.lines.map((l) => (m.wht ? (l.wht ?? 0) : d.whtRate));
  const sum = (f: (i: number) => number) => d.lines.reduce((n, _, i) => n + f(i), 0);
  const taxable = round2(sum((i) => (taxed[i] ? nets[i] : 0)));
  const exempt = round2(sum((i) => (taxed[i] ? 0 : nets[i])));
  const inclusive = d.priceMode === "รวมภาษี";
  const vat = inclusive ? round2(sum((i) => (taxed[i] ? nets[i] * 1.07 : 0)) - taxable) : round2(taxable * 0.07);
  const total = inclusive ? afterDiscount : round2(afterDiscount + vat);
  const whtBase = round2(sum((i) => (rate[i] > 0 ? nets[i] : 0)));
  const wht = round2(sum((i) => (nets[i] * rate[i]) / 100));
  return { subtotal, discount, afterDiscount, vatBase: round2(taxable + exempt), taxable, exempt, vat, total, whtBase, wht, payable: round2(total - wht) };
}

/** อัตราหัก ณ ที่จ่ายของเอกสาร — แยกรายการแล้วมีหลายอัตราได้ 0 */
export function whtRateOf(d: TotalsInput): number {
  if (!d.lineMode?.wht) return d.whtRate;
  const rates = [...new Set(d.lines.map((l) => l.wht ?? 0).filter((r) => r > 0))];
  return rates.length === 1 ? rates[0] : 0;
}

const STARTING_STATUS: Record<DocKind, string> = {
  QT: "รออนุมัติ",
  BL: "รอวางบิล",
  IV: "อนุมัติแล้ว",
  RE: "รอดำเนินการ",
  CA: "เก็บเงินแล้ว",
  CN: "ดำเนินการแล้ว",
  DN: "ดำเนินการแล้ว",
  PO: "รออนุมัติ",
  RI: "อนุมัติแล้ว",
  EXP: "อนุมัติแล้ว",
  PAY: "รอดำเนินการ",
  TR: "โอนแล้ว",
  ADJ: "ปรับแล้ว",
};

const isFilled = (l: LineInput) => l.name.trim() !== "" && l.qty !== 0;

/** สิ่งที่ทำให้บันทึกเอกสารไม่ได้ แยกตามช่อง */
export function docErrors(input: DocInput): Record<string, string> {
  const e: Record<string, string> = {};
  if (!input.date) e.date = "ใส่วันที่";
  if (input.kind !== "TR" && input.kind !== "ADJ") {
    if (!input.contact) e.contact = input.kind === "PO" || input.kind === "RI" || input.kind === "EXP" ? "เลือกผู้จำหน่าย" : "เลือกลูกค้า";
    else if (!contactOf(input.contact)) e.contact = `ไม่พบผู้ติดต่อ ${input.contact}`;
  }
  const lines = input.lines.filter(isFilled);
  if (lines.length === 0) e.lines = "ต้องมีอย่างน้อยหนึ่งรายการที่มีชื่อและจำนวน";
  else if (input.kind !== "ADJ" && lines.some((l) => l.qty < 0)) e.lines = "จำนวนต้องมากกว่า 0";
  if (input.discount.type === "%" && (input.discount.value < 0 || input.discount.value > 100)) e.discount = "ส่วนลดต้องอยู่ระหว่าง 0–100%";
  if (input.discount.type === "บาท" && input.discount.value < 0) e.discount = "ส่วนลดต้องไม่ติดลบ";
  if (!WHT_RATES.includes(input.whtRate)) e.whtRate = "อัตราหัก ณ ที่จ่ายไม่ถูกต้อง";
  const m = input.lineMode ?? DOC_LEVEL;
  lines.forEach((l, i) => {
    if (e.lines) return;
    if (m.wht && !WHT_RATES.includes(l.wht ?? 0)) e.lines = `หัก ณ ที่จ่ายของรายการที่ ${i + 1} ต้องเป็น 0, 1, 1.5, 2, 3 หรือ 5%`;
    else if (m.discount && ((l.discount ?? 0) < 0 || (l.discount ?? 0) > l.qty * l.price)) e.lines = `ส่วนลดของรายการที่ ${i + 1} เกินยอดของรายการ`;
  });
  if (input.kind === "CA" && !input.payment) e.payment = "ขายเงินสดต้องบันทึกการรับเงิน";
  const needsWarehouse = ["IV", "CA", "RI", "CN"].includes(input.kind) && lines.some((l) => counted(l.product));
  if (needsWarehouse && !warehouseOf(input.warehouse)) e.warehouse = "เลือกคลังสินค้า";
  if (input.creditDays < 0) e.creditDays = "เครดิตต้องไม่ติดลบ";
  return e;
}

/** จำนวนสินค้านับสต็อกที่เอกสารใช้ คิดเป็นหน่วยหลัก แยกตามสินค้า */
function baseQtyByProduct(lines: { product: string; qty: number; unit: string }[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const l of lines) {
    if (!counted(l.product)) continue;
    m.set(l.product, (m.get(l.product) ?? 0) + l.qty * unitFactor(l.product, l.unit));
  }
  return m;
}

function assertStock(lines: { product: string; qty: number; unit: string }[], warehouse: string) {
  for (const [code, need] of baseQtyByProduct(lines)) {
    const have = onHand(code, warehouse);
    if (need > have) {
      const p = productOf(code)!;
      throw new Error(`${p.name} ใน${warehouseOf(warehouse)?.name ?? warehouse} เหลือ ${have.toLocaleString("th-TH")} ${p.unit} ไม่พอสำหรับ ${need.toLocaleString("th-TH")} ${p.unit}`);
    }
  }
}

let lineSeq = 0;
const toLine = (l: LineInput): Line => ({ ...l, key: l.key ?? `ln-${++lineSeq}`, name: l.name.trim() });

function buildDoc(input: DocInput, extra: Partial<Doc> = {}): Doc {
  const e = docErrors(input);
  if (Object.keys(e).length) throw new Error(Object.values(e)[0]);
  const lines = input.lines.filter(isFilled).map(toLine);
  if ((input.kind === "IV" || input.kind === "CA") && !TRADE_SETTINGS.allowNegativeStock) assertStock(lines, input.warehouse);
  return {
    no: nextNo(input.kind, input.date),
    kind: input.kind,
    date: input.date,
    contact: input.contact,
    creditDays: input.creditDays,
    dueDate: addDays(input.date, input.creditDays),
    salesperson: input.salesperson,
    project: input.project,
    reference: input.reference,
    warehouse: input.warehouse,
    priceMode: input.priceMode,
    vat: input.vat,
    discount: { ...input.discount },
    whtRate: input.whtRate,
    ...(byLine(input.lineMode) ? { lineMode: { ...input.lineMode! } } : {}),
    lines,
    note: input.note,
    status: STARTING_STATUS[input.kind],
    source: input.source,
    refs: [],
    payment: input.payment,
    history: [{ at: input.date, text: `สร้าง${KIND_LABEL[input.kind]}` }],
    ...extra,
  };
}

export function createDoc(input: DocInput): Doc {
  return commit(() => {
    const d = buildDoc(input);
    if (d.kind === "EXP" && d.payment) d.status = "ชำระเงินแล้ว";
    DOCS.push(d);
    return d;
  });
}

/** แก้เอกสารที่ยังไม่มีใบอื่นอ้างถึง — เลขที่และสถานะเดิม */
export function updateDoc(no: string, input: DocInput): Doc {
  const d = docOf(no);
  const deps = dependantsOf(no);
  if (deps.length) throw new Error(`แก้ไม่ได้: ${deps.join(", ")} อ้างถึงเอกสารนี้แล้ว`);
  if (d.status === "ยกเลิก") throw new Error("เอกสารยกเลิกแล้ว แก้ไม่ได้");
  const e = docErrors(input);
  if (Object.keys(e).length) throw new Error(Object.values(e)[0]);
  return commit(() => {
    const before = { ...d };
    const lines = input.lines.filter(isFilled).map(toLine);
    if ((d.kind === "IV" || d.kind === "CA") && !TRADE_SETTINGS.allowNegativeStock) {
      // the document's own stock is still counted out; free it before checking again
      d.status = "ยกเลิก";
      try {
        assertStock(lines, input.warehouse);
      } finally {
        d.status = before.status;
      }
    }
    Object.assign(d, {
      date: input.date,
      contact: input.contact,
      creditDays: input.creditDays,
      dueDate: addDays(input.date, input.creditDays),
      salesperson: input.salesperson,
      project: input.project,
      reference: input.reference,
      warehouse: input.warehouse,
      priceMode: input.priceMode,
      vat: input.vat,
      discount: { ...input.discount },
      whtRate: input.whtRate,
      lineMode: byLine(input.lineMode) ? { ...input.lineMode! } : undefined,
      lines,
      note: input.note,
      payment: input.payment ?? d.payment,
    });
    d.history.push({ at: TODAY, text: "แก้ไขเอกสาร" });
    return d;
  });
}

/** สร้างซ้ำ: ใบใหม่เนื้อหาเดิม วันที่วันนี้ เริ่มสถานะใหม่ */
export function duplicateDoc(no: string, date = TODAY): Doc {
  const d = docOf(no);
  if (["RE", "PAY", "TR", "ADJ"].includes(d.kind)) throw new Error(`${KIND_LABEL[d.kind]} สร้างซ้ำไม่ได้`);
  return createDoc({ ...inputOf(d), date, source: undefined, payment: d.kind === "CA" ? { ...d.payment!, date } : undefined });
}

/** ค่าฟอร์มของเอกสาร — ใช้เปิดแก้ไขหรือสร้างซ้ำ */
export function inputOf(d: Doc): DocInput {
  return {
    kind: d.kind,
    date: d.date,
    contact: d.contact,
    creditDays: d.creditDays,
    salesperson: d.salesperson,
    project: d.project,
    reference: d.reference,
    warehouse: d.warehouse,
    priceMode: d.priceMode,
    vat: d.vat,
    discount: { ...d.discount },
    whtRate: d.whtRate,
    lineMode: d.lineMode ? { ...d.lineMode } : undefined,
    lines: d.lines.map((l) => ({ ...l })),
    note: d.note,
    payment: d.payment,
    source: d.source,
  };
}

/* ------------------------------------------------- approval, conversion */

function setStatus(d: Doc, status: string, text: string, at = TODAY) {
  d.status = status;
  d.history.push({ at, text });
}

export function approve(no: string): Doc {
  const d = docOf(no);
  if (d.status !== "รออนุมัติ") throw new Error(`${no} ไม่ได้อยู่ในสถานะรออนุมัติ`);
  return commit(() => {
    setStatus(d, "อนุมัติแล้ว", "อนุมัติ");
    return d;
  });
}

export function reject(no: string, reason: string): Doc {
  const d = docOf(no);
  if (d.status !== "รออนุมัติ") throw new Error(`${no} ไม่ได้อยู่ในสถานะรออนุมัติ`);
  if (!reason.trim()) throw new Error("ใส่เหตุผลที่ไม่อนุมัติ");
  return commit(() => {
    d.reason = reason.trim();
    setStatus(d, "ไม่อนุมัติ", `ไม่อนุมัติ: ${reason.trim()}`);
    return d;
  });
}

/** เปิดใบนี้กลับเป็นรออนุมัติ (รีเซ็ต) เมื่อยังไม่มีเอกสารใดสร้างจากใบนี้ */
export function resetApproval(no: string): Doc {
  const d = docOf(no);
  if (dependantsOf(no).length) throw new Error(`รีเซ็ตไม่ได้: ${dependantsOf(no).join(", ")} สร้างจากใบนี้แล้ว`);
  return commit(() => {
    setStatus(d, "รออนุมัติ", "รีเซ็ตสถานะเป็นรออนุมัติ");
    return d;
  });
}

const parts = (no: string, kind: "instalment" | "deposit") =>
  DOCS.filter((d) => d.source === no && live(d) && d.part?.kind === kind);

/** ร้อยละของใบเสนอราคาที่แบ่งจ่ายออกไปแล้ว */
export const quotedBilledPct = (no: string) => round2(parts(no, "instalment").reduce((n, d) => n + (d.part?.pct ?? 0), 0));

const CONVERTS: Partial<Record<DocKind, DocKind[]>> = {
  QT: ["BL", "IV", "CA", "PO"],
  BL: ["IV"],
  PO: ["RI"],
};

/**
 * สร้างเอกสารถัดไปจากใบนี้ทั้งใบ: ใบเสนอราคา → ใบวางบิล ใบแจ้งหนี้ ขายเงินสด หรือใบสั่งซื้อ,
 * ใบวางบิล → ใบแจ้งหนี้, ใบสั่งซื้อ → ใบรับสินค้า เงินมัดจำที่รับไว้หักในใบสุดท้าย
 */
export function convert(no: string, kind: DocKind, opts: { date?: string; contact?: string; payment?: Payment; warehouse?: string } = {}): Doc {
  const src = docOf(no);
  if (!CONVERTS[src.kind]?.includes(kind)) throw new Error(`${KIND_LABEL[src.kind]} สร้าง${KIND_LABEL[kind]}ไม่ได้`);
  if ((src.kind === "QT" || src.kind === "PO") && src.status !== "อนุมัติแล้ว") throw new Error(`${no} ต้องอนุมัติก่อน`);
  if (src.kind === "BL" && (src.status === "ยกเลิก" || src.refs.length)) throw new Error(`${no} สร้างใบแจ้งหนี้ไม่ได้`);
  if (quotedBilledPct(no) > 0) throw new Error(`${no} แบ่งจ่ายไปแล้ว ${quotedBilledPct(no)}% ให้ใช้แบ่งจ่ายงวดถัดไป`);
  if (kind === "PO" && !opts.contact) throw new Error("เลือกผู้จำหน่ายของใบสั่งซื้อ");
  const date = opts.date ?? (src.date > TODAY ? src.date : TODAY);
  const deposits = parts(no, "deposit").map((d) => ({ product: "", name: `หักเงินมัดจำตาม${KIND_LABEL[d.kind]} ${d.no}`, qty: 1, unit: "", price: -(d.part?.amount ?? 0) }));
  return commit(() => {
    const d = buildDoc({
      ...inputOf(src),
      kind,
      date,
      contact: opts.contact ?? src.contact,
      warehouse: opts.warehouse ?? src.warehouse,
      lines: [...src.lines.map((l) => ({ ...l, key: undefined, ...(kind === "PO" || kind === "RI" ? { wht: 0 } : {}) })), ...deposits],
      whtRate: kind === "PO" || kind === "RI" ? 0 : src.whtRate,
      payment: kind === "CA" ? opts.payment ?? { date, method: "เงินสด", account: "เงินสด", fee: 0 } : undefined,
      source: no,
    });
    DOCS.push(d);
    setStatus(src, src.kind === "BL" ? "เปิดบิลแล้ว" : src.kind === "PO" ? "รับสินค้าแล้ว" : "ดำเนินการแล้ว", `สร้าง${KIND_LABEL[kind]} ${d.no}`, date);
    return d;
  });
}

/**
 * งวดและมัดจำเป็นบรรทัดเดียว จึงคิดภาษีได้ทั้งเอกสารเท่านั้น: ใบเสนอราคาที่ตั้งแยกรายการ
 * ใช้ได้เมื่อทุกรายการคิด VAT และหัก ณ ที่จ่ายเหมือนกัน แล้วงวดใช้ค่านั้นทั้งใบ
 */
function docLevelOf(src: Doc): { vat: boolean; whtRate: number; lineMode: undefined } {
  const m = src.lineMode ?? DOC_LEVEL;
  const vats = new Set(src.lines.map((l) => (m.vat ? (l.vat ?? true) : src.vat)));
  const rates = new Set(src.lines.map((l) => (m.wht ? (l.wht ?? 0) : src.whtRate)));
  if (vats.size > 1 || rates.size > 1) throw new Error("รายการในใบนี้คิดภาษีหรือหัก ณ ที่จ่ายต่างกัน แบ่งจ่ายหรือรับมัดจำไม่ได้ — สร้างเอกสารทั้งใบแทน");
  return { vat: [...vats][0] ?? src.vat, whtRate: [...rates][0] ?? src.whtRate, lineMode: undefined };
}

/** แบ่งจ่าย: เอกสารหนึ่งงวด ร้อยละของยอดหลังส่วนลดของใบเสนอราคา */
export function instalment(no: string, kind: "BL" | "IV" | "CA", pct: number, date?: string): Doc {
  const src = docOf(no);
  if (src.kind !== "QT" || src.status !== "อนุมัติแล้ว") throw new Error(`${no} ต้องเป็นใบเสนอราคาที่อนุมัติแล้ว`);
  const left = round2(100 - quotedBilledPct(no));
  if (!(pct > 0) || pct > left) throw new Error(`แบ่งจ่ายได้อีกไม่เกิน ${left}%`);
  const level = docLevelOf(src);
  const n = parts(no, "instalment").length + 1;
  const amount = round2((docTotals(src).afterDiscount * pct) / 100);
  const day = date ?? (src.date > TODAY ? src.date : TODAY);
  return commit(() => {
    const d = buildDoc(
      {
        ...inputOf(src),
        ...level,
        kind,
        date: day,
        discount: { type: "%", value: 0 },
        lines: [{ product: "", name: `งวดที่ ${n} (${pct}%) ตาม${KIND_LABEL.QT} ${no}`, qty: 1, unit: "งวด", price: amount }],
        payment: kind === "CA" ? { date: day, method: "เงินสด", account: "เงินสด", fee: 0 } : undefined,
        source: no,
      },
      { part: { kind: "instalment", pct, amount, n } },
    );
    DOCS.push(d);
    const done = round2(quotedBilledPct(no)) >= 100;
    src.history.push({ at: day, text: `แบ่งจ่ายงวดที่ ${n} (${pct}%) เป็น ${d.no}` });
    if (done) setStatus(src, "ดำเนินการแล้ว", "แบ่งจ่ายครบ 100%", day);
    return d;
  });
}

/** เงินมัดจำ: เอกสารรับมัดจำตามใบเสนอราคา ยอดก่อนภาษี — หักคืนในเอกสารใบสุดท้าย */
export function deposit(no: string, kind: "BL" | "IV" | "CA", amount: number, date?: string): Doc {
  const src = docOf(no);
  if (src.kind !== "QT" || src.status !== "อนุมัติแล้ว") throw new Error(`${no} ต้องเป็นใบเสนอราคาที่อนุมัติแล้ว`);
  const level = docLevelOf(src);
  const taken = parts(no, "deposit").reduce((n, d) => n + (d.part?.amount ?? 0), 0);
  if (!(amount > 0) || amount + taken >= docTotals(src).afterDiscount) throw new Error("มัดจำต้องมากกว่า 0 และน้อยกว่ายอดของใบเสนอราคา");
  const day = date ?? (src.date > TODAY ? src.date : TODAY);
  return commit(() => {
    const d = buildDoc(
      {
        ...inputOf(src),
        ...level,
        kind,
        date: day,
        discount: { type: "%", value: 0 },
        lines: [{ product: "", name: `เงินมัดจำตาม${KIND_LABEL.QT} ${no}`, qty: 1, unit: "", price: round2(amount) }],
        payment: kind === "CA" ? { date: day, method: "เงินสด", account: "เงินสด", fee: 0 } : undefined,
        source: no,
      },
      { part: { kind: "deposit", amount: round2(amount) } },
    );
    DOCS.push(d);
    src.history.push({ at: day, text: `รับมัดจำ ${money(amount)} บาท เป็น ${d.no}` });
    return d;
  });
}

/* ------------------------------------------------ receivables, payables */

const collected = (d: Doc) => (d.kind === "RE" && d.status === "เก็บเงินแล้ว") || (d.kind === "PAY" && d.status === "ชำระเงินแล้ว");
const pendingPay = (d: Doc) => (d.kind === "RE" && d.status === "รอดำเนินการ") || (d.kind === "PAY" && d.status === "รอดำเนินการ");

const allocated = (no: string, pick: (d: Doc) => boolean) =>
  round2(DOCS.filter((d) => pick(d)).reduce((n, d) => n + d.refs.filter((r) => r.doc === no).reduce((m, r) => m + r.amount, 0), 0));

const notes = (no: string, kind: "CN" | "DN") => DOCS.filter((d) => d.kind === kind && d.source === no && live(d));

/** ยอดตั้งหนี้ของเอกสาร รวมใบเพิ่มหนี้ หักใบลดหนี้ */
export function owedTotal(no: string): number {
  const d = docOf(no);
  if (!live(d)) return 0;
  if (d.kind === "IV") {
    const cn = notes(no, "CN").reduce((n, x) => n + docTotals(x).total, 0);
    const dn = notes(no, "DN").reduce((n, x) => n + docTotals(x).total, 0);
    return round2(docTotals(d).payable - cn + dn);
  }
  if (d.kind === "RI" || d.kind === "EXP") return d.payment ? 0 : docTotals(d).payable;
  return 0;
}

/** ยอดที่ยังค้าง — นับเฉพาะใบเสร็จ/ใบสำคัญจ่ายที่รับหรือจ่ายเงินแล้ว */
export function outstanding(no: string): number {
  return Math.max(0, round2(owedTotal(no) - allocated(no, collected)));
}

/** ยอดที่ยังตัดได้ — หักใบเสร็จ/ใบสำคัญจ่ายที่ออกแล้วแต่ยังรอดำเนินการด้วย */
export const available = (no: string) => Math.max(0, round2(outstanding(no) - allocated(no, pendingPay)));

export type PayState = "ค้างชำระ" | "ชำระบางส่วน" | "ชำระแล้ว" | "เกินกำหนด" | "ยกเลิก";

export function payState(no: string, asOf = TODAY): PayState {
  const d = docOf(no);
  if (!live(d)) return "ยกเลิก";
  const owed = owedTotal(no);
  const out = outstanding(no);
  if (out <= 0) return "ชำระแล้ว";
  if (d.dueDate < asOf) return "เกินกำหนด";
  return out < owed ? "ชำระบางส่วน" : "ค้างชำระ";
}

function checkAllocations(contact: string, allocations: Allocation[], kinds: DocKind[], word: string) {
  if (!allocations.length) throw new Error("เลือกเอกสารอย่างน้อยหนึ่งใบ");
  for (const a of allocations) {
    const d = findDoc(a.doc);
    if (!d || !kinds.includes(d.kind) || !live(d)) throw new Error(`${a.doc} ไม่ใช่เอกสารที่${word}ได้`);
    if (d.contact !== contact) throw new Error(`${a.doc} เป็นของ ${contactOf(d.contact)?.name ?? d.contact}`);
    if (!(a.amount > 0)) throw new Error(`ยอดของ ${a.doc} ต้องมากกว่า 0`);
    const left = available(a.doc);
    if (round2(a.amount) > left) throw new Error(`${a.doc} ค้างอยู่ ${money(left)} บาท ${word}เกินนี้ไม่ได้`);
  }
}

const refLines = (allocations: Allocation[]): LineInput[] =>
  allocations.map((a) => ({ product: "", name: `${KIND_LABEL[docOf(a.doc).kind]} ${a.doc}`, qty: 1, unit: "", price: round2(a.amount) }));

/** ใบเสร็จรับเงินจากใบแจ้งหนี้ — รอดำเนินการจนกว่าจะบันทึกเก็บเงิน */
export function createReceipt(input: { contact: string; date: string; allocations: Allocation[]; source?: string; note?: string }): Doc {
  checkAllocations(input.contact, input.allocations, ["IV"], "รับชำระ");
  return commit(() => {
    const d = buildDoc(
      {
        kind: "RE", date: input.date, contact: input.contact, creditDays: 0, salesperson: "", project: "", reference: input.source ?? "",
        warehouse: "", priceMode: "ไม่รวมภาษี", vat: false, discount: { type: "%", value: 0 }, whtRate: 0,
        lines: refLines(input.allocations), note: input.note ?? "", source: input.source,
      },
      { refs: input.allocations.map((a) => ({ ...a, amount: round2(a.amount) })) },
    );
    DOCS.push(d);
    return d;
  });
}

export function collect(no: string, payment: Payment): Doc {
  const d = docOf(no);
  if (d.kind !== "RE" || d.status !== "รอดำเนินการ") throw new Error(`${no} ไม่ได้รอเก็บเงิน`);
  if (!payment.date || !payment.account) throw new Error("ใส่วันที่รับเงินและบัญชีที่รับ");
  return commit(() => {
    d.payment = { ...payment };
    setStatus(d, "เก็บเงินแล้ว", `เก็บเงิน ${payment.method} เข้าบัญชี ${payment.account}`, payment.date);
    if (d.source && findDoc(d.source)?.kind === "BL") setStatus(docOf(d.source), "เปิดใบเสร็จแล้ว", `เก็บเงินตาม ${d.no}`, payment.date);
    return d;
  });
}

/** ใบวางบิลรวม: รวมใบแจ้งหนี้ที่ยังค้างของลูกค้ารายเดียว */
export function combinedBilling(contact: string, invoices: string[], date: string): Doc {
  const allocations = invoices.map((no) => ({ doc: no, amount: available(no) }));
  checkAllocations(contact, allocations, ["IV"], "วางบิล");
  const c = contactOf(contact)!;
  return commit(() => {
    const d = buildDoc(
      {
        kind: "BL", date, contact, creditDays: c.creditDays, salesperson: "", project: "", reference: "", warehouse: "",
        priceMode: "ไม่รวมภาษี", vat: false, discount: { type: "%", value: 0 }, whtRate: 0, lines: refLines(allocations), note: "",
      },
      { refs: allocations },
    );
    DOCS.push(d);
    return d;
  });
}

export function markBilled(no: string): Doc {
  const d = docOf(no);
  if (d.kind !== "BL" || d.status !== "รอวางบิล") throw new Error(`${no} ไม่ได้รอวางบิล`);
  return commit(() => {
    setStatus(d, "วางบิลแล้ว", "วางบิลแล้ว");
    return d;
  });
}

/** สร้างใบเสร็จรวมจากใบวางบิลรวม ตัดยอดที่ยังค้างของทุกใบ */
export function receiptFromBilling(no: string, date?: string): Doc {
  const bl = docOf(no);
  if (bl.kind !== "BL" || !bl.refs.length || !live(bl)) throw new Error(`${no} ไม่ใช่ใบวางบิลรวม`);
  const allocations = bl.refs.map((r) => ({ doc: r.doc, amount: available(r.doc) })).filter((a) => a.amount > 0);
  if (!allocations.length) throw new Error(`ใบแจ้งหนี้ใน ${no} ชำระครบแล้ว`);
  return createReceipt({ contact: bl.contact, date: date ?? (bl.date > TODAY ? bl.date : TODAY), allocations, source: no });
}

/** ใบสำคัญจ่าย: จ่ายใบรับสินค้าและค่าใช้จ่ายของผู้จำหน่ายรายเดียวในครั้งเดียว */
export function createPaymentVoucher(input: { contact: string; date: string; allocations: Allocation[]; note?: string }): Doc {
  checkAllocations(input.contact, input.allocations, ["RI", "EXP"], "จ่าย");
  return commit(() => {
    const d = buildDoc(
      {
        kind: "PAY", date: input.date, contact: input.contact, creditDays: 0, salesperson: "", project: "", reference: "",
        warehouse: "", priceMode: "ไม่รวมภาษี", vat: false, discount: { type: "%", value: 0 }, whtRate: 0,
        lines: refLines(input.allocations), note: input.note ?? "",
      },
      { refs: input.allocations.map((a) => ({ ...a, amount: round2(a.amount) })) },
    );
    DOCS.push(d);
    return d;
  });
}

export function pay(no: string, payment: Payment): Doc {
  const d = docOf(no);
  if (d.kind !== "PAY" || d.status !== "รอดำเนินการ") throw new Error(`${no} ไม่ได้รอจ่าย`);
  if (!payment.date || !payment.account) throw new Error("ใส่วันที่จ่ายและบัญชีที่จ่าย");
  return commit(() => {
    d.payment = { ...payment };
    setStatus(d, "ชำระเงินแล้ว", `จ่าย ${payment.method} จากบัญชี ${payment.account}`, payment.date);
    return d;
  });
}

/** จ่ายค่าใช้จ่ายใบเดียวทันที (ไม่ผ่านใบสำคัญจ่าย) */
export function payExpense(no: string, payment: Payment): Doc {
  const d = docOf(no);
  if (d.kind !== "EXP" || d.payment || !live(d)) throw new Error(`${no} ชำระไม่ได้`);
  if (allocated(no, (x) => live(x) && x.kind === "PAY")) throw new Error(`${no} อยู่ในใบสำคัญจ่ายแล้ว`);
  return commit(() => {
    d.payment = { ...payment };
    setStatus(d, "ชำระเงินแล้ว", `ชำระ ${payment.method}`, payment.date);
    return d;
  });
}

function noteFor(kind: "CN" | "DN", invoice: string, input: { reason: string; returnStock?: boolean; lines: LineInput[]; date?: string }): Doc {
  const iv = docOf(invoice);
  if (iv.kind !== "IV" || !live(iv)) throw new Error(`${invoice} ไม่ใช่ใบแจ้งหนี้ที่ใช้งานอยู่`);
  if (!input.reason.trim()) throw new Error("ใส่เหตุผลของการลดหนี้หรือเพิ่มหนี้");
  const date = input.date ?? (iv.date > TODAY ? iv.date : TODAY);
  const draft = { ...inputOf(iv), kind, date, discount: { type: "%" as const, value: 0 }, whtRate: 0, lines: input.lines.map((l) => ({ ...l, wht: 0 })), note: input.reason, source: invoice };
  if (kind === "CN" && docTotals(draft).total > owedTotal(invoice)) throw new Error(`ลดหนี้ได้ไม่เกิน ${money(owedTotal(invoice))} บาท`);
  return commit(() => {
    const d = buildDoc(draft, { reason: input.reason.trim(), returnStock: kind === "CN" ? Boolean(input.returnStock) : undefined });
    DOCS.push(d);
    iv.history.push({ at: date, text: `${KIND_LABEL[kind]} ${d.no}: ${input.reason.trim()}` });
    return d;
  });
}

export const creditNote = (invoice: string, input: { reason: string; returnStock: boolean; lines: LineInput[]; date?: string }) => noteFor("CN", invoice, input);
export const debitNote = (invoice: string, input: { reason: string; lines: LineInput[]; date?: string }) => noteFor("DN", invoice, input);

/** เอกสารที่ยังใช้งานอยู่ซึ่งสร้างจากหรืออ้างถึงใบนี้ */
export function dependantsOf(no: string): string[] {
  return DOCS.filter((d) => live(d) && d.no !== no && (d.source === no || d.refs.some((r) => r.doc === no))).map((d) => d.no);
}

/** ยกเลิกเอกสาร — ไม่ได้ถ้ามีใบอื่นที่ยังใช้งานอยู่อ้างถึง */
/** สินค้าที่เอกสารนี้นำเข้าคลังถูกขายหรือโอนต่อไปแล้ว — ยกเลิกแล้วคลังจะติดลบ */
function assertVoidKeepsStock(no: string) {
  const added = new Map<string, number>();
  for (const m of stockMoves().filter((x) => x.doc === no && x.qty > 0)) {
    const key = `${m.product}|${m.warehouse}`;
    added.set(key, (added.get(key) ?? 0) + m.qty);
  }
  for (const [key, qty] of added) {
    const [code, warehouse] = key.split("|");
    const after = round2(onHand(code, warehouse) - qty);
    if (after < 0) {
      const p = productOf(code)!;
      throw new Error(`ยกเลิกไม่ได้: ${p.name} ใน${warehouseOf(warehouse)?.name ?? warehouse} จะเหลือ ${after.toLocaleString("th-TH")} ${p.unit} ติดลบ เพราะของชุดนี้ถูกขายหรือโอนต่อไปแล้ว`);
    }
  }
}

export function voidDoc(no: string, reason: string): Doc {
  const d = docOf(no);
  if (!live(d)) throw new Error(`${no} ยกเลิกไปแล้ว`);
  if (!reason.trim()) throw new Error("ใส่เหตุผลที่ยกเลิก");
  const deps = dependantsOf(no);
  if (deps.length) throw new Error(`ยกเลิกไม่ได้: ${deps.join(", ")} อ้างถึง ${no} ให้ยกเลิกใบนั้นก่อน`);
  if (!TRADE_SETTINGS.allowNegativeStock) assertVoidKeepsStock(no);
  return commit(() => {
    d.reason = reason.trim();
    setStatus(d, "ยกเลิก", `ยกเลิก: ${reason.trim()}`);
    const src = d.source ? findDoc(d.source) : undefined;
    if (src && live(src)) {
      if (src.kind === "BL" && d.kind === "RE") setStatus(src, src.refs.length ? "วางบิลแล้ว" : src.status, `ยกเลิก ${no}`);
      else if (["QT", "PO", "BL"].includes(src.kind) && dependantsOf(src.no).length === 0 && !["รออนุมัติ", "ไม่อนุมัติ"].includes(src.status)) {
        setStatus(src, src.kind === "BL" ? "รอวางบิล" : "อนุมัติแล้ว", `ยกเลิก ${no} — กลับมาดำเนินการต่อได้`);
      } else if (src.kind === "QT" && src.status === "ดำเนินการแล้ว" && quotedBilledPct(src.no) < 100 && quotedBilledPct(src.no) > 0) {
        setStatus(src, "อนุมัติแล้ว", `ยกเลิกงวด ${no}`);
      }
    }
    return d;
  });
}

/* --------------------------------------------------------------- stock */

export type Move = { date: string; doc: string; kind: string; product: string; warehouse: string; qty: number; cost?: number };

/** ความเคลื่อนไหวสต๊อก (หน่วยหลัก): ยอดยกมา ขาย รับคืน รับเข้า โอน ปรับยอด */
export function stockMoves(product?: string): Move[] {
  const out: Move[] = [];
  for (const p of PRODUCTS) {
    if (product && p.code !== product) continue;
    if (p.type !== "นับสต็อก") continue;
    for (const o of p.opening) out.push({ date: "", doc: "ยอดยกมา", kind: "ยอดยกมา", product: p.code, warehouse: o.warehouse, qty: o.qty, cost: o.cost });
  }
  for (const d of DOCS) {
    if (!live(d)) continue;
    const sign = d.kind === "IV" || d.kind === "CA" ? -1 : d.kind === "RI" || (d.kind === "CN" && d.returnStock) || d.kind === "ADJ" ? 1 : 0;
    if (d.kind === "TR") {
      for (const l of d.lines) {
        if (product && l.product !== product) continue;
        out.push({ date: d.date, doc: d.no, kind: "โอนออก", product: l.product, warehouse: d.warehouse, qty: -l.qty });
        out.push({ date: d.date, doc: d.no, kind: "โอนเข้า", product: l.product, warehouse: d.toWarehouse!, qty: l.qty });
      }
      continue;
    }
    if (!sign) continue;
    const nets = d.kind === "RI" ? lineNets(d) : [];
    d.lines.forEach((l, i) => {
      if (!counted(l.product) || (product && l.product !== product)) return;
      const factor = unitFactor(l.product, l.unit);
      const qty = l.qty * factor;
      let cost: number | undefined;
      if (d.kind === "RI") cost = round2(nets[i] / l.qty / factor);
      const kind = d.kind === "ADJ" ? (l.qty >= 0 ? "ปรับเพิ่ม" : "ปรับลด") : d.kind === "RI" ? "รับเข้า" : d.kind === "CN" ? "รับคืน" : "ขายออก";
      out.push({ date: d.date, doc: d.no, kind, product: l.product, warehouse: d.warehouse, qty: sign * qty, cost });
    });
  }
  return out;
}

/** สินค้าคงเหลือ (หน่วยหลัก) ในคลังเดียว หรือทุกคลัง */
export function onHand(product: string, warehouse?: string): number {
  return round2(stockMoves(product).filter((m) => !warehouse || m.warehouse === warehouse).reduce((n, m) => n + m.qty, 0));
}

/** ต้นทุนเฉลี่ยต่อหน่วยหลัก จากยอดยกมาและใบรับสินค้า */
export function avgCost(product: string): number {
  const ins = stockMoves(product).filter((m) => m.cost !== undefined && m.qty > 0);
  const qty = ins.reduce((n, m) => n + m.qty, 0);
  if (!qty) return productOf(product)?.buyPrice ?? 0;
  return round2(ins.reduce((n, m) => n + m.qty * (m.cost ?? 0), 0) / qty);
}

/** สินค้าที่เหลือต่ำกว่าหรือเท่ากับจำนวนขั้นต่ำ — ว่างเมื่อปิดการแสดงไว้ในตั้งค่าสินค้า */
export function lowStock(): { product: Product; onHand: number }[] {
  if (!TRADE_SETTINGS.showLowStock) return [];
  return PRODUCTS.filter((p) => p.type === "นับสต็อก" && p.minQty > 0)
    .map((p) => ({ product: p, onHand: onHand(p.code) }))
    .filter((x) => x.onHand <= x.product.minQty);
}

type StockLine = { product: string; qty: number };

export function transferStock(input: { date: string; from: string; to: string; lines: StockLine[]; note: string }): Doc {
  if (!warehouseOf(input.from) || !warehouseOf(input.to)) throw new Error("เลือกคลังต้นทางและปลายทาง");
  if (input.from === input.to) throw new Error("คลังต้นทางและปลายทางต้องต่างกัน");
  const lines = input.lines.filter((l) => l.product && l.qty);
  if (!lines.length) throw new Error("ต้องมีสินค้าอย่างน้อยหนึ่งรายการ");
  for (const l of lines) {
    if (!counted(l.product)) throw new Error(`${productOf(l.product)?.name ?? l.product} ไม่ได้นับสต็อก โอนไม่ได้`);
    if (!(l.qty > 0)) throw new Error("จำนวนที่โอนต้องมากกว่า 0");
  }
  assertStock(lines.map((l) => ({ ...l, unit: productOf(l.product)!.unit })), input.from);
  return commit(() => {
    const d = buildDoc(
      {
        kind: "TR", date: input.date, contact: "", creditDays: 0, salesperson: "", project: "", reference: "", warehouse: input.from,
        priceMode: "ไม่รวมภาษี", vat: false, discount: { type: "%", value: 0 }, whtRate: 0,
        lines: lines.map((l) => ({ product: l.product, name: productOf(l.product)!.name, qty: l.qty, unit: productOf(l.product)!.unit, price: 0 })),
        note: input.note,
      },
      { toWarehouse: input.to },
    );
    DOCS.push(d);
    return d;
  });
}

export function adjustStock(input: { date: string; warehouse: string; reason: string; lines: StockLine[] }): Doc {
  if (!warehouseOf(input.warehouse)) throw new Error("เลือกคลังสินค้า");
  if (!input.reason.trim()) throw new Error("ใส่เหตุผลของการปรับยอด");
  const lines = input.lines.filter((l) => l.product && l.qty);
  if (!lines.length) throw new Error("ต้องมีสินค้าอย่างน้อยหนึ่งรายการ");
  for (const l of lines) {
    if (!counted(l.product)) throw new Error(`${productOf(l.product)?.name ?? l.product} ไม่ได้นับสต็อก`);
    const have = onHand(l.product, input.warehouse);
    if (have + l.qty < 0) throw new Error(`${productOf(l.product)!.name} มีอยู่ ${have} ${productOf(l.product)!.unit} ปรับลดเกินนี้ไม่ได้`);
  }
  return commit(() => {
    const d = buildDoc(
      {
        kind: "ADJ", date: input.date, contact: "", creditDays: 0, salesperson: "", project: "", reference: "", warehouse: input.warehouse,
        priceMode: "ไม่รวมภาษี", vat: false, discount: { type: "%", value: 0 }, whtRate: 0,
        lines: lines.map((l) => ({ product: l.product, name: productOf(l.product)!.name, qty: l.qty, unit: productOf(l.product)!.unit, price: 0 })),
        note: input.reason,
      },
      { reason: input.reason.trim() },
    );
    DOCS.push(d);
    return d;
  });
}

/* ---------------------------------------------------------- reporting */

const inRange = (d: Doc, from: string, to: string) => d.date >= from && d.date <= to;

/** เอกสารขายที่นับเป็นยอดขาย: ใบแจ้งหนี้และขายเงินสด หักใบลดหนี้ บวกใบเพิ่มหนี้ */
export function salesDocs(from: string, to: string): Doc[] {
  return DOCS.filter((d) => live(d) && ["IV", "CA", "CN", "DN"].includes(d.kind) && inRange(d, from, to));
}
export const signOf = (d: Doc) => (d.kind === "CN" ? -1 : 1);

/** ยอดขายก่อนภาษี แยกตามกุญแจที่เลือก */
export function salesBy(from: string, to: string, keyOf: (d: Doc, l: Line) => string): { key: string; qty: number; amount: number }[] {
  const m = new Map<string, { qty: number; amount: number }>();
  for (const d of salesDocs(from, to)) {
    const nets = lineNets(d);
    d.lines.forEach((l, i) => {
      const key = keyOf(d, l);
      const row = m.get(key) ?? { qty: 0, amount: 0 };
      row.qty += signOf(d) * l.qty;
      row.amount = round2(row.amount + signOf(d) * nets[i]);
      m.set(key, row);
    });
  }
  return [...m.entries()].map(([key, v]) => ({ key, ...v })).sort((a, b) => b.amount - a.amount);
}

export type AgingRow = { contact: string; current: number; d30: number; d60: number; d90: number; over: number; total: number };

/** ลูกหนี้หรือเจ้าหนี้ตามอายุหนี้ นับจากวันครบกำหนด */
export function aging(kinds: DocKind[], asOf = TODAY): AgingRow[] {
  const m = new Map<string, AgingRow>();
  for (const d of DOCS) {
    if (!kinds.includes(d.kind) || !live(d)) continue;
    const out = outstanding(d.no);
    if (out <= 0) continue;
    const late = Math.floor((Date.parse(asOf) - Date.parse(d.dueDate)) / 86400000);
    const row = m.get(d.contact) ?? { contact: d.contact, current: 0, d30: 0, d60: 0, d90: 0, over: 0, total: 0 };
    const bucket = late <= 0 ? "current" : late <= 30 ? "d30" : late <= 60 ? "d60" : late <= 90 ? "d90" : "over";
    row[bucket] = round2(row[bucket] + out);
    row.total = round2(row.total + out);
    m.set(d.contact, row);
  }
  return [...m.values()].sort((a, b) => b.total - a.total);
}

/** รายงานภาษีขายหรือภาษีซื้อของเดือน — ฐานภาษีและภาษีของเอกสารที่มีภาษี */
export function vatReport(kinds: DocKind[], from: string, to: string) {
  return DOCS.filter((d) => live(d) && kinds.includes(d.kind) && inRange(d, from, to) && docTotals(d).taxable !== 0).map((d) => {
    const t = docTotals(d);
    const s = d.kind === "CN" ? -1 : 1;
    return { doc: d, base: s * t.taxable, vat: s * t.vat };
  });
}

/** ยอดรับเงินจริงของใบเสร็จและขายเงินสดในช่วง */
export function collections(from: string, to: string) {
  return DOCS.filter((d) => live(d) && d.payment && ["RE", "CA"].includes(d.kind) && d.payment.date >= from && d.payment.date <= to).map((d) => ({
    doc: d,
    amount: d.kind === "RE" ? round2(d.refs.reduce((n, r) => n + r.amount, 0)) : docTotals(d).payable,
  }));
}

/* ------------------------------------------------------- sample records */

const tid = withCheckDigit;

function seed() {
  const contacts: Contact[] = [
    { code: "C-001", kind: "ลูกค้า", entity: "นิติบุคคล", name: "บจก. สยามดีไซน์สตูดิโอ", taxId: tid("010555812340"), branch: "สำนักงานใหญ่", address: "88 ซอยสุขุมวิท 21 แขวงคลองเตยเหนือ เขตวัฒนา กรุงเทพมหานคร 10110", contactName: "คุณปรียา", phone: "02-260-1188", email: "account@siamdesign.example", creditDays: 30 },
    { code: "C-002", kind: "ลูกค้า", entity: "นิติบุคคล", name: "บจก. เอเชียโลจิสติกส์", taxId: tid("010554900271"), branch: "สาขาที่ 00002", address: "199 หมู่ 6 ถนนบางนา-ตราด ตำบลบางพลีใหญ่ อำเภอบางพลี จังหวัดสมุทรปราการ 10540", contactName: "คุณธีระ", phone: "02-316-7700", email: "ap@asialog.example", creditDays: 45 },
    { code: "C-003", kind: "ลูกค้า", entity: "นิติบุคคล", name: "โรงเรียนอนุบาลบ้านรัก", taxId: tid("099400012845"), branch: "สำนักงานใหญ่", address: "45 ถนนงามวงศ์วาน ตำบลบางกระสอ อำเภอเมืองนนทบุรี จังหวัดนนทบุรี 11000", contactName: "คุณครูสุดา", phone: "02-580-3344", email: "", creditDays: 15 },
    { code: "C-004", kind: "ลูกค้า", entity: "นิติบุคคล", name: "บจก. คลินิกทันตกรรมยิ้มสวย", taxId: tid("010556301129"), branch: "สำนักงานใหญ่", address: "12/3 ถนนพระราม 9 แขวงห้วยขวาง เขตห้วยขวาง กรุงเทพมหานคร 10310", contactName: "คุณหมอกานต์", phone: "02-643-9911", email: "admin@smileclinic.example", creditDays: 30 },
    { code: "C-005", kind: "ลูกค้า", entity: "บุคคลธรรมดา", name: "คุณวรวุฒิ ใจดี", taxId: tid("310080012345"), branch: "สำนักงานใหญ่", address: "9/88 หมู่บ้านสวนหลวง แขวงสวนหลวง เขตสวนหลวง กรุงเทพมหานคร 10250", contactName: "คุณวรวุฒิ", phone: "081-234-5678", email: "", creditDays: 0 },
    { code: "C-006", kind: "ลูกค้า", entity: "นิติบุคคล", name: "บจก. กรีนฟาร์มฟู้ด", taxId: tid("010556004478"), branch: "สำนักงานใหญ่", address: "77 หมู่ 2 ถนนพหลโยธิน ตำบลคลองหนึ่ง อำเภอคลองหลวง จังหวัดปทุมธานี 12120", contactName: "คุณมาลี", phone: "02-529-6060", email: "finance@greenfarm.example", creditDays: 30 },
    { code: "V-001", kind: "ผู้จำหน่าย", entity: "นิติบุคคล", name: "บจก. ไอทีซัพพลาย", taxId: tid("010554812006"), branch: "สำนักงานใหญ่", address: "501 ถนนเพชรบุรี แขวงถนนพญาไท เขตราชเทวี กรุงเทพมหานคร 10400", contactName: "คุณเอก", phone: "02-656-2200", email: "sales@itsupply.example", creditDays: 30, bank: "กรุงเทพ 101-2-34567-8" },
    { code: "V-002", kind: "ผู้จำหน่าย", entity: "นิติบุคคล", name: "บจก. เปเปอร์แลนด์", taxId: tid("010555200913"), branch: "สำนักงานใหญ่", address: "33 ถนนพระราม 2 แขวงแสมดำ เขตบางขุนเทียน กรุงเทพมหานคร 10150", contactName: "คุณนุช", phone: "02-415-1010", email: "order@paperland.example", creditDays: 15, bank: "กสิกรไทย 222-3-45678-9" },
    { code: "V-003", kind: "ผู้จำหน่าย", entity: "นิติบุคคล", name: "หจก. ขนส่งด่วนพิเศษ", taxId: tid("010355800321"), branch: "สำนักงานใหญ่", address: "8 ถนนกาญจนาภิเษก แขวงบางแค เขตบางแค กรุงเทพมหานคร 10160", contactName: "คุณชัย", phone: "089-111-2233", email: "", creditDays: 7 },
    { code: "V-004", kind: "ผู้จำหน่าย", entity: "นิติบุคคล", name: "บจก. ออฟฟิศเฟอร์นิเจอร์ไทย", taxId: tid("010555700456"), branch: "สำนักงานใหญ่", address: "120 ถนนรามอินทรา แขวงคันนายาว เขตคันนายาว กรุงเทพมหานคร 10230", contactName: "คุณศักดิ์", phone: "02-943-5500", email: "", creditDays: 30 },
    { code: "V-005", kind: "ผู้จำหน่าย", entity: "นิติบุคคล", name: "การไฟฟ้านครหลวง", taxId: tid("099400016700"), branch: "สำนักงานใหญ่", address: "30 ซอยชิดลม ถนนเพลินจิต แขวงลุมพินี เขตปทุมวัน กรุงเทพมหานคร 10330", contactName: "", phone: "1130", email: "", creditDays: 0 },
    { code: "V-006", kind: "ผู้จำหน่าย", entity: "บุคคลธรรมดา", name: "ร้านอาหารครัวไทยบ้านสวน", taxId: tid("310120045678"), branch: "สำนักงานใหญ่", address: "22 ถนนรัชดาภิเษก แขวงดินแดง เขตดินแดง กรุงเทพมหานคร 10400", contactName: "คุณป้าแดง", phone: "02-277-4545", email: "", creditDays: 0 },
    { code: "V-007", kind: "ผู้จำหน่าย", entity: "บุคคลธรรมดา", name: "นายประเสริฐ ช่างไฟฟ้า", taxId: tid("310050078123"), branch: "สำนักงานใหญ่", address: "45/7 ซอยลาดพร้าว 101 แขวงคลองจั่น เขตบางกะปิ กรุงเทพมหานคร 10240", contactName: "", phone: "086-402-7788", email: "", creditDays: 7, bank: "ไทยพาณิชย์ 405-6-78901-2" },
  ];
  contacts.forEach(createContact);

  const P = (p: Omit<Product, "barcode" | "description"> & Partial<Product>) => createProduct({ barcode: "", description: "", ...p });
  P({ code: "P-1001", name: "เครื่องพิมพ์เลเซอร์ ขาวดำ", type: "นับสต็อก", category: "เครื่องพิมพ์", unit: "เครื่อง", units: [], salePrice: 6900, buyPrice: 5200, minQty: 5, opening: [{ warehouse: "WH-01", qty: 20, cost: 5200 }], barcode: "8850001010012" });
  P({ code: "P-1002", name: "ตลับหมึกเลเซอร์", type: "นับสต็อก", category: "วัสดุสิ้นเปลือง", unit: "ตลับ", units: [{ unit: "กล่อง", factor: 10 }], salePrice: 1290, buyPrice: 850, minQty: 30, opening: [{ warehouse: "WH-01", qty: 120, cost: 850 }, { warehouse: "WH-02", qty: 20, cost: 850 }], barcode: "8850001010029" });
  P({ code: "P-1003", name: "กระดาษ A4 80 แกรม", type: "นับสต็อก", category: "วัสดุสิ้นเปลือง", unit: "รีม", units: [{ unit: "ลัง", factor: 5 }], salePrice: 125, buyPrice: 98, minQty: 100, opening: [{ warehouse: "WH-01", qty: 600, cost: 98 }, { warehouse: "WH-02", qty: 80, cost: 98 }], barcode: "8850001010036" });
  P({ code: "P-1004", name: "โน้ตบุ๊ก 14 นิ้ว Core i5", type: "นับสต็อก", category: "คอมพิวเตอร์", unit: "เครื่อง", units: [], salePrice: 24900, buyPrice: 21000, minQty: 3, opening: [{ warehouse: "WH-01", qty: 8, cost: 21000 }] });
  P({ code: "P-1005", name: "จอมอนิเตอร์ 24 นิ้ว", type: "นับสต็อก", category: "คอมพิวเตอร์", unit: "เครื่อง", units: [], salePrice: 4590, buyPrice: 3600, minQty: 5, opening: [{ warehouse: "WH-01", qty: 15, cost: 3600 }] });
  P({ code: "P-1006", name: "เมาส์ไร้สาย", type: "นับสต็อก", category: "อุปกรณ์เสริม", unit: "ชิ้น", units: [{ unit: "กล่อง", factor: 20 }], salePrice: 390, buyPrice: 220, minQty: 40, opening: [{ warehouse: "WH-01", qty: 150, cost: 220 }, { warehouse: "WH-02", qty: 30, cost: 220 }] });
  P({ code: "P-1007", name: "คีย์บอร์ดไร้สาย", type: "นับสต็อก", category: "อุปกรณ์เสริม", unit: "ชิ้น", units: [], salePrice: 690, buyPrice: 450, minQty: 20, opening: [{ warehouse: "WH-01", qty: 60, cost: 450 }, { warehouse: "WH-02", qty: 10, cost: 450 }] });
  P({ code: "P-1008", name: "เก้าอี้สำนักงานพนักพิงสูง", type: "นับสต็อก", category: "เฟอร์นิเจอร์", unit: "ตัว", units: [], salePrice: 3900, buyPrice: 2800, minQty: 8, opening: [{ warehouse: "WH-01", qty: 6, cost: 2800 }] });
  P({ code: "N-3001", name: "แฟ้มเอกสารสันกว้าง", type: "ไม่นับสต็อก", category: "เครื่องเขียน", unit: "โหล", units: [], salePrice: 450, buyPrice: 300, minQty: 0, opening: [] });
  P({ code: "S-2001", name: "ค่าบริการติดตั้งและตั้งค่าระบบ", type: "บริการ", category: "บริการ", unit: "งาน", units: [], salePrice: 1500, buyPrice: 0, minQty: 0, opening: [] });
  P({ code: "S-2002", name: "สัญญาบำรุงรักษาอุปกรณ์รายปี", type: "บริการ", category: "บริการ", unit: "ปี", units: [], salePrice: 12000, buyPrice: 0, minQty: 0, opening: [] });
  P({ code: "S-2003", name: "ค่าขนส่งสินค้า", type: "บริการ", category: "บริการ", unit: "เที่ยว", units: [], salePrice: 300, buyPrice: 0, minQty: 0, opening: [] });

  const name = (code: string) => productOf(code)!.name;
  const unit = (code: string) => productOf(code)!.unit;
  const L = (code: string, qty: number, price?: number, u?: string): LineInput => ({ product: code, name: name(code), qty, unit: u ?? unit(code), price: price ?? productOf(code)!.salePrice });
  const base = (kind: DocKind, date: string, contact: string, lines: LineInput[], over: Partial<DocInput> = {}): DocInput => ({
    kind, date, contact, creditDays: contactOf(contact)?.creditDays ?? 0, salesperson: PURCHASE_KINDS.includes(kind) ? "" : SALESPEOPLE[0], project: "", reference: "", warehouse: "WH-01",
    priceMode: "ไม่รวมภาษี", vat: true, discount: { type: "%", value: 0 }, whtRate: 0, lines, note: "", ...over,
  });
  const cash = (date: string): Payment => ({ date, method: "เงินสด", account: "เงินสด", fee: 0 });
  const transfer = (date: string, account = ACCOUNTS[1]): Payment => ({ date, method: "โอนเงิน", account, fee: 0 });

  // ---- sales, July–September
  const ivOld = createDoc(base("IV", "2026-07-15", "C-002", [L("P-1006", 40), L("P-1007", 20)], { salesperson: SALESPEOPLE[1] }));
  collect(createReceipt({ contact: "C-002", date: "2026-08-20", allocations: [{ doc: ivOld.no, amount: 5000 }] }).no, transfer("2026-08-20"));

  const ivPaper = createDoc(base("IV", "2026-08-10", "C-006", [L("P-1003", 100), L("S-2003", 1)], { salesperson: SALESPEOPLE[2] }));
  const ivToner = createDoc(base("IV", "2026-08-18", "C-006", [L("P-1002", 6)], { salesperson: SALESPEOPLE[2] }));
  markBilled(combinedBilling("C-006", [ivPaper.no, ivToner.no], "2026-08-25").no);

  const qt1 = createDoc(base("QT", "2026-09-01", "C-001", [L("P-1001", 2), L("P-1002", 1, 12900, "กล่อง"), L("S-2001", 1)], { project: "ปรับปรุงห้องพิมพ์งาน" }));
  approve(qt1.no);
  const iv1 = convert(qt1.no, "IV", { date: "2026-09-02" });
  collect(createReceipt({ contact: "C-001", date: "2026-09-15", allocations: [{ doc: iv1.no, amount: outstanding(iv1.no) }] }).no, transfer("2026-09-15"));
  creditNote(iv1.no, { date: "2026-09-12", reason: "รับคืนตลับหมึกชำรุด 1 ตลับ", returnStock: true, lines: [{ product: "P-1002", name: name("P-1002"), qty: 1, unit: "ตลับ", price: 1290 }] });

  const qt2 = createDoc(base("QT", "2026-09-05", "C-002", [L("P-1004", 3), L("P-1005", 3)], { discount: { type: "%", value: 5 }, salesperson: SALESPEOPLE[1], project: "อุปกรณ์สำนักงานสาขาบางนา" }));
  approve(qt2.no);
  const inst1 = instalment(qt2.no, "IV", 50, "2026-09-06");
  collect(createReceipt({ contact: "C-002", date: "2026-09-20", allocations: [{ doc: inst1.no, amount: outstanding(inst1.no) }] }).no, { date: "2026-09-20", method: "เช็ค", account: ACCOUNTS[1], fee: 0, chequeNo: "0098712" });

  const iv3 = createDoc(base("IV", "2026-09-08", "C-004", [L("P-1005", 2), L("S-2001", 1)]));
  debitNote(iv3.no, { date: "2026-09-14", reason: "ค่าขนส่งนอกพื้นที่เพิ่มเติม", lines: [L("S-2003", 1)] });
  createReceipt({ contact: "C-004", date: "2026-09-21", allocations: [{ doc: iv3.no, amount: 5000 }] });

  createDoc(base("CA", "2026-09-10", "C-005", [L("P-1006", 2), L("P-1007", 1)], { warehouse: "WH-02", priceMode: "รวมภาษี", creditDays: 0, payment: cash("2026-09-10") }));
  createDoc(base("CA", "2026-09-19", "C-005", [L("P-1003", 10)], { warehouse: "WH-02", priceMode: "รวมภาษี", creditDays: 0, payment: { date: "2026-09-19", method: "บัตรเครดิต", account: ACCOUNTS[1], fee: 23.25 } }));

  createDoc(base("QT", "2026-09-10", "C-004", [L("P-1008", 4)], { salesperson: SALESPEOPLE[0] }));
  const qtRejected = createDoc(base("QT", "2026-09-12", "C-006", [L("S-2002", 1)]));
  reject(qtRejected.no, "ลูกค้าเลือกผู้ให้บริการรายอื่น");
  approve(createDoc(base("QT", "2026-09-18", "C-003", [L("P-1003", 50), L("P-1002", 5)], { salesperson: SALESPEOPLE[2] })).no);
  const qtDep = createDoc(base("QT", "2026-09-20", "C-001", [L("S-2002", 1)], { whtRate: 3, project: "บำรุงรักษาอุปกรณ์ปี 2570" }));
  approve(qtDep.no);
  deposit(qtDep.no, "IV", 3600, "2026-09-21");
  createDoc(base("BL", "2026-09-21", "C-003", [L("N-3001", 4)], { salesperson: SALESPEOPLE[2] }));

  // ---- purchasing and expenses
  const po1 = createDoc(base("PO", "2026-09-03", "V-001", [L("P-1001", 10, 5200), L("P-1005", 5, 3500)]));
  approve(po1.no);
  const ri1 = convert(po1.no, "RI", { date: "2026-09-07" });
  pay(createPaymentVoucher({ contact: "V-001", date: "2026-09-20", allocations: [{ doc: ri1.no, amount: outstanding(ri1.no) }] }).no, transfer("2026-09-20"));
  approve(createDoc(base("PO", "2026-09-15", "V-002", [L("P-1003", 200, 95)])).no);
  createDoc(base("PO", "2026-09-18", "V-004", [L("P-1008", 6, 2750)]));
  createDoc(base("RI", "2026-08-20", "V-002", [L("P-1003", 300, 97)]));

  createDoc(base("EXP", "2026-09-05", "V-003", [{ product: "", name: "ค่าขนส่งสินค้าไปลูกค้าต่างจังหวัด", qty: 1, unit: "เที่ยว", price: 1800, category: "ค่าขนส่งสินค้า/ลอจิสติกส์" }], { whtRate: 1, payment: transfer("2026-09-05") }));
  createDoc(base("EXP", "2026-09-10", "V-005", [{ product: "", name: "ค่าไฟฟ้าเดือนสิงหาคม", qty: 1, unit: "เดือน", price: 3250, category: "ค่าไฟ" }], { payment: transfer("2026-09-10") }));
  createDoc(base("EXP", "2026-09-16", "V-001", [{ product: "", name: "คอมพิวเตอร์ตั้งโต๊ะสำหรับฝ่ายบัญชี", qty: 1, unit: "เครื่อง", price: 25000, category: "คอมพิวเตอร์/อุปกรณ์ไอที" }]));
  createDoc(base("EXP", "2026-07-25", "V-003", [{ product: "", name: "ค่าขนส่งสินค้าไปภาคเหนือ", qty: 1, unit: "เที่ยว", price: 2400, category: "ค่าขนส่งสินค้า/ลอจิสติกส์" }], { whtRate: 1, payment: transfer("2026-07-25") }));
  createDoc(base("EXP", "2026-08-10", "V-005", [{ product: "", name: "ค่าไฟฟ้าเดือนกรกฎาคม", qty: 1, unit: "เดือน", price: 3480, category: "ค่าไฟ" }], { payment: transfer("2026-08-10") }));
  createDoc(base("EXP", "2026-08-15", "V-007", [{ product: "", name: "ล้างและเติมน้ำยาแอร์สำนักงาน", qty: 4, unit: "เครื่อง", price: 800, category: "ซ่อมแซมบำรุงรักษา" }], { vat: false, whtRate: 3, payment: transfer("2026-08-15") }));
  createDoc(base("EXP", "2026-09-12", "V-001", [{ product: "", name: "ค่าบริการดูแลระบบเครือข่ายรายเดือน", qty: 1, unit: "เดือน", price: 8000, category: "ค่าจ้าง/บริการ" }], { whtRate: 3, payment: transfer("2026-09-12") }));
  createDoc(base("EXP", "2026-09-19", "V-007", [{ product: "", name: "ซ่อมระบบไฟฟ้าหน้าร้าน", qty: 1, unit: "งาน", price: 5500, category: "ซ่อมแซมบำรุงรักษา" }], { vat: false, whtRate: 3 }));
  createDoc(base("EXP", "2026-09-20", "V-006", [{ product: "", name: "เลี้ยงรับรองลูกค้า", qty: 1, unit: "ครั้ง", price: 1200, category: "รับรอง/เลี้ยงลูกค้า" }], { vat: false, creditDays: 0 }));

  // ---- stock
  transferStock({ date: "2026-09-11", from: "WH-01", to: "WH-02", lines: [{ product: "P-1002", qty: 10 }, { product: "P-1003", qty: 50 }], note: "เติมของหน้าร้าน" });
  adjustStock({ date: "2026-09-17", warehouse: "WH-02", reason: "ตรวจนับประจำเดือน พบขาด", lines: [{ product: "P-1006", qty: -2 }] });
}

seed();
