import { commit } from "../kit";
import { CONTACTS, DOCS, TODAY, contactOf, docTotals, findDoc, isSupplier, taxIdProblem } from "../sl/data";
import type { DocInput } from "../sl/data";
import type { BillReading } from "./reader";

/**
 * ซื้อและค่าใช้จ่าย — ของที่งานซื้อเป็นเจ้าของเอง บนสมุดเอกสารเล่มเดียวของงานขาย:
 * หนังสือรับรองการหักภาษี ณ ที่จ่าย (50 ทวิ) และทะเบียนสินทรัพย์กับค่าเสื่อมราคา
 *
 * ใบสั่งซื้อ ใบรับสินค้า ค่าใช้จ่าย และใบสำคัญจ่ายอยู่ในสมุดเอกสาร (../sl/data)
 * เพราะใบรับสินค้าเพิ่มสต๊อกที่งานขายต้องตรวจก่อนขาย
 */

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/* ------------------------------------------------------ withholding tax */

export const INCOME_TYPES = ["ค่าจ้างทำของ", "ค่าบริการ", "ค่าขนส่ง", "ค่าเช่า", "ค่าโฆษณา", "ค่าวิชาชีพอิสระ", "ค่านายหน้า", "เงินได้อื่น"];

export type WhtForm = "ภ.ง.ด.3" | "ภ.ง.ด.53";

export type WhtCert = {
  no: string;
  date: string;
  contact: string;
  /** ภ.ง.ด.53 เมื่อผู้ถูกหักเป็นนิติบุคคล ภ.ง.ด.3 เมื่อเป็นบุคคลธรรมดา */
  form: WhtForm;
  /** เอกสารซื้อที่หักภาษีไว้ */
  source: string;
  income: string;
  rate: number;
  base: number;
  tax: number;
  status: "ออกแล้ว" | "ยกเลิก";
};

export const WHT_CERTS: WhtCert[] = [];

/** ทำไมเอกสารนี้ออกหนังสือรับรองไม่ได้ หรือ null เมื่อออกได้ */
export function whtCertErrors(source: string): string | null {
  const d = findDoc(source);
  if (!d || !["RI", "EXP"].includes(d.kind) || d.status === "ยกเลิก") return `${source} ไม่ใช่ใบรับสินค้าหรือค่าใช้จ่ายที่ใช้งานอยู่`;
  if (!d.whtRate) return `${source} ไม่ได้หัก ณ ที่จ่าย`;
  if (WHT_CERTS.some((c) => c.source === source && c.status !== "ยกเลิก")) return `หนังสือรับรองของ ${source} ออกแล้ว`;
  return null;
}

const certNo = (date: string) => {
  const head = "WT" + date.replaceAll("-", "");
  return head + String(WHT_CERTS.filter((c) => c.no.startsWith(head)).length + 1).padStart(4, "0");
};

export function issueWhtCert(input: { source: string; income: string; date: string }): WhtCert {
  const problem = whtCertErrors(input.source);
  if (problem) throw new Error(problem);
  if (!INCOME_TYPES.includes(input.income)) throw new Error("เลือกประเภทเงินได้");
  const d = findDoc(input.source)!;
  const t = docTotals(d);
  const c = contactOf(d.contact)!;
  return commit(() => {
    const cert: WhtCert = {
      no: certNo(input.date),
      date: input.date,
      contact: d.contact,
      form: c.entity === "นิติบุคคล" ? "ภ.ง.ด.53" : "ภ.ง.ด.3",
      source: d.no,
      income: input.income,
      rate: d.whtRate,
      base: t.vatBase,
      tax: t.wht,
      status: "ออกแล้ว",
    };
    WHT_CERTS.push(cert);
    return cert;
  });
}

export function voidWhtCert(no: string): WhtCert {
  const c = WHT_CERTS.find((x) => x.no === no);
  if (!c || c.status === "ยกเลิก") throw new Error(`${no} ยกเลิกไม่ได้`);
  return commit(() => {
    c.status = "ยกเลิก";
    return c;
  });
}

/** เอกสารซื้อที่หักภาษีไว้แต่ยังไม่ได้ออกหนังสือรับรอง */
export const pendingWht = () => DOCS.filter((d) => (d.kind === "RI" || d.kind === "EXP") && d.whtRate > 0 && d.status !== "ยกเลิก" && whtCertErrors(d.no) === null);

/** ยอดรวมของเดือนแยกตามแบบ — ตัวเลขที่ยื่น ภ.ง.ด.3 และ ภ.ง.ด.53 */
export function whtSummary(month: string): { form: WhtForm; count: number; base: number; tax: number }[] {
  const live = WHT_CERTS.filter((c) => c.status !== "ยกเลิก" && c.date.startsWith(month));
  return (["ภ.ง.ด.3", "ภ.ง.ด.53"] as WhtForm[]).map((form) => {
    const rows = live.filter((c) => c.form === form);
    return { form, count: rows.length, base: round2(rows.reduce((n, c) => n + c.base, 0)), tax: round2(rows.reduce((n, c) => n + c.tax, 0)) };
  });
}

/* -------------------------------------------------------------- assets */

/** หมวดหมู่สินทรัพย์ที่กิจการตั้งเอง: คิดค่าเสื่อมหรือไม่ อายุการใช้งาน และบัญชีสามบัญชี */
export type AssetCategory = {
  name: string;
  nameEn: string;
  /** ที่ดินไม่คิดค่าเสื่อม */
  depreciate: boolean;
  lifeYears: number;
  assetAccount: string;
  expenseAccount: string;
  accumulatedAccount: string;
};

const category = (name: string, nameEn: string, lifeYears: number, code: string, what: string): AssetCategory => ({
  name,
  nameEn,
  depreciate: true,
  lifeYears,
  assetAccount: `12${code} ${what}`,
  expenseAccount: `58${code} ค่าเสื่อมราคา${what}`,
  accumulatedAccount: `18${code} ค่าเสื่อมราคาสะสม${what}`,
});

export const ASSET_CATEGORIES: AssetCategory[] = [
  category("คอมพิวเตอร์และอุปกรณ์ไอที", "Computer & IT equipment", 3, "610", "คอมพิวเตอร์"),
  category("ซอฟต์แวร์คอมพิวเตอร์", "Computer software", 3, "710", "ซอฟต์แวร์"),
  category("เครื่องใช้สำนักงาน", "Office equipment", 5, "620", "เครื่องใช้สำนักงาน"),
  category("เฟอร์นิเจอร์และเครื่องตกแต่ง", "Furniture & fixtures", 5, "630", "เฟอร์นิเจอร์"),
  category("ยานพาหนะ", "Vehicles", 5, "640", "ยานพาหนะ"),
  category("อาคารและส่วนปรับปรุง", "Buildings & improvements", 20, "650", "อาคาร"),
];

export function assetCategoryErrors(c: AssetCategory, editing?: string): Record<string, string> {
  const e: Record<string, string> = {};
  if (!c.name.trim()) e.name = "ใส่ชื่อหมวดหมู่";
  else if (c.name.trim() !== editing && ASSET_CATEGORIES.some((x) => x.name === c.name.trim())) e.name = "มีหมวดหมู่ชื่อนี้แล้ว";
  if (c.depreciate && !(Number.isInteger(c.lifeYears) && c.lifeYears >= 1 && c.lifeYears <= 100)) e.lifeYears = "อายุการใช้งาน 1–100 ปี เป็นจำนวนเต็ม";
  return e;
}

/** เพิ่มหรือแก้หมวดหมู่ — สินทรัพย์ที่ขึ้นทะเบียนแล้วคงอายุการใช้งานเดิม เปลี่ยนชื่อแล้วสินทรัพย์ในหมวดตามชื่อใหม่ */
export function saveAssetCategory(c: AssetCategory, editing?: string): AssetCategory {
  const e = assetCategoryErrors(c, editing);
  if (Object.keys(e).length) throw new Error(Object.values(e)[0]);
  return commit(() => {
    const row = { ...c, name: c.name.trim(), lifeYears: c.depreciate ? c.lifeYears : 0 };
    const i = editing ? ASSET_CATEGORIES.findIndex((x) => x.name === editing) : -1;
    if (i >= 0) {
      ASSET_CATEGORIES[i] = row;
      for (const a of ASSETS) if (a.category === editing) a.category = row.name;
    } else ASSET_CATEGORIES.push(row);
    return row;
  });
}

export function deleteAssetCategory(name: string): void {
  if (ASSETS.some((a) => a.category === name)) throw new Error("หมวดหมู่นี้มีสินทรัพย์อยู่ ลบไม่ได้");
  commit(() => {
    const i = ASSET_CATEGORIES.findIndex((c) => c.name === name);
    if (i >= 0) ASSET_CATEGORIES.splice(i, 1);
  });
}

export type AssetStatus = "ใช้งานอยู่" | "พักการใช้งาน" | "เลิกใช้แล้ว";

export type Asset = {
  code: string;
  name: string;
  category: string;
  acquired: string;
  cost: number;
  /** มูลค่าซาก — คิดค่าเสื่อมจนเหลือเท่านี้ */
  salvage: number;
  /** เอกสารค่าใช้จ่ายที่ซื้อมา (ถ้ามี) */
  source: string;
  status: AssetStatus;
  /** ค่าเสื่อมราคาสะสมก่อนเริ่มใช้ระบบ */
  openingAccumulated: number;
  /** อายุการใช้งานและการคิดค่าเสื่อม ณ วันขึ้นทะเบียน — แก้หมวดภายหลังไม่ย้อนเปลี่ยน */
  lifeYears: number;
  depreciate: boolean;
  disposedAt?: string;
  disposeReason?: string;
};

export const ASSETS: Asset[] = [];

export type DepreciationRun = { month: string; postedAt: string; lines: { asset: string; amount: number }[] };
export const DEPRECIATION_RUNS: DepreciationRun[] = [];

const daysIn = (ym: string) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

const nextMonth = (ym: string) => {
  const [y, m] = ym.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
};

/** ทุกเดือนตั้งแต่ from ถึง to (รวมทั้งสองเดือน) */
const monthsBetween = (from: string, to: string) => {
  const out: string[] = [];
  for (let ym = from; ym <= to; ym = nextMonth(ym)) out.push(ym);
  return out;
};

const lastPosted = () => DEPRECIATION_RUNS.map((r) => r.month).sort().at(-1);

/** เดือนที่บันทึกค่าเสื่อมได้ถัดไป — ต่อจากเดือนล่าสุดที่บันทึก */
export const nextDepreciationMonth = () => {
  const last = lastPosted();
  return last ? nextMonth(last) : TODAY.slice(0, 7);
};

/** ค่าเสื่อมต่อเดือนแบบเส้นตรง */
export const monthlyDepreciation = (a: Asset) => (a.depreciate ? round2((a.cost - a.salvage) / (a.lifeYears * 12)) : 0);

/** ค่าเสื่อมของเดือนหนึ่ง: เดือนแรกและเดือนที่เลิกใช้คิดตามวันที่ใช้งานจริง ไม่เกินอายุการใช้งาน */
export function depreciationFor(a: Asset, ym: string): number {
  const start = a.acquired.slice(0, 7);
  if (!a.depreciate || ym < start) return 0;
  if (a.disposedAt && ym > a.disposedAt.slice(0, 7)) return 0;
  const [sy, sm] = start.split("-").map(Number);
  const [y, m] = ym.split("-").map(Number);
  if ((y - sy) * 12 + (m - sm) >= a.lifeYears * 12 + 1) return 0;
  const days = daysIn(ym);
  let used = days;
  if (ym === start) used = days - Number(a.acquired.slice(8, 10)) + 1;
  if (a.disposedAt && ym === a.disposedAt.slice(0, 7)) used = Math.min(used, Number(a.disposedAt.slice(8, 10)));
  return round2((monthlyDepreciation(a) * used) / days);
}

export const accumulated = (code: string) => {
  const a = ASSETS.find((x) => x.code === code);
  if (!a) return 0;
  return round2(a.openingAccumulated + DEPRECIATION_RUNS.reduce((n, r) => n + r.lines.filter((l) => l.asset === code).reduce((m, l) => m + l.amount, 0), 0));
};

export const bookValue = (code: string) => {
  const a = ASSETS.find((x) => x.code === code)!;
  return round2(a.cost - accumulated(code));
};

export function registerAsset(input: { name: string; category: string; acquired: string; cost: number; salvage: number; source: string; openingAccumulated?: number }): Asset {
  if (!input.name.trim()) throw new Error("ใส่ชื่อสินทรัพย์");
  const cat = ASSET_CATEGORIES.find((c) => c.name === input.category);
  if (!cat) throw new Error("เลือกหมวดหมู่สินทรัพย์");
  if (!(input.cost > 0)) throw new Error("ราคาทุนต้องมากกว่า 0");
  if (input.salvage < 0 || input.salvage >= input.cost) throw new Error("มูลค่าซากต้องไม่ติดลบและน้อยกว่าราคาทุน");
  if (!input.acquired) throw new Error("ใส่วันที่เริ่มใช้งาน");
  if (input.source && ASSETS.some((a) => a.source === input.source && a.name === input.name.trim())) throw new Error("ขึ้นทะเบียนรายการนี้แล้ว");
  const last = lastPosted();
  const probe: Asset = { ...input, code: "", name: input.name.trim(), status: "ใช้งานอยู่", openingAccumulated: 0, lifeYears: cat.lifeYears, depreciate: cat.depreciate };
  // เดือนที่ปิดไปแล้วก่อนขึ้นทะเบียน นับเป็นค่าเสื่อมสะสมยกมา จะได้ไม่ขาดหายไป
  const closed = last ? round2(monthsBetween(input.acquired.slice(0, 7), last).reduce((n, ym) => n + depreciationFor(probe, ym), 0)) : 0;
  return commit(() => {
    const a: Asset = {
      code: `AS-${String(ASSETS.length + 1).padStart(4, "0")}`,
      name: input.name.trim(),
      category: input.category,
      acquired: input.acquired,
      cost: round2(input.cost),
      salvage: round2(input.salvage),
      source: input.source,
      status: "ใช้งานอยู่",
      openingAccumulated: round2(input.openingAccumulated ?? closed),
      lifeYears: cat.lifeYears,
      depreciate: cat.depreciate,
    };
    ASSETS.push(a);
    return a;
  });
}

export function setAssetStatus(code: string, status: "ใช้งานอยู่" | "พักการใช้งาน"): Asset {
  const a = ASSETS.find((x) => x.code === code);
  if (!a || a.status === "เลิกใช้แล้ว") throw new Error("เปลี่ยนสถานะไม่ได้");
  return commit(() => {
    a.status = status;
    return a;
  });
}

export function disposeAsset(code: string, date: string, reason: string): Asset {
  const a = ASSETS.find((x) => x.code === code);
  if (!a || a.status === "เลิกใช้แล้ว") throw new Error("เลิกใช้ไม่ได้");
  if (!reason.trim()) throw new Error("ใส่เหตุผลที่เลิกใช้");
  if (date < a.acquired) throw new Error("วันที่เลิกใช้ต้องไม่ก่อนวันที่เริ่มใช้");
  return commit(() => {
    a.status = "เลิกใช้แล้ว";
    a.disposedAt = date;
    a.disposeReason = reason.trim();
    return a;
  });
}

/** บันทึกค่าเสื่อมราคาของเดือน — เดือนละครั้ง ทุกสินทรัพย์ที่ยังคิดค่าเสื่อม */
export function postDepreciation(ym: string): DepreciationRun {
  if (DEPRECIATION_RUNS.some((r) => r.month === ym)) throw new Error(`ค่าเสื่อมราคาเดือน ${ym} บันทึกแล้ว`);
  const last = lastPosted();
  if (last && ym !== nextMonth(last)) throw new Error(`บันทึกค่าเสื่อมราคาได้ทีละเดือนต่อจากเดือน ${last}`);
  const lines = ASSETS.filter((a) => a.status !== "พักการใช้งาน")
    .map((a) => ({ asset: a.code, amount: depreciationFor(a, ym) }))
    .filter((l) => l.amount > 0);
  if (!lines.length) throw new Error("ไม่มีสินทรัพย์ที่ต้องคิดค่าเสื่อมเดือนนี้");
  return commit(() => {
    const run = { month: ym, postedAt: TODAY, lines };
    DEPRECIATION_RUNS.push(run);
    return run;
  });
}

/* -------------------------------------------------------------- reports */

/** ค่าใช้จ่ายก่อนภาษีแยกหมวด จากเอกสารค่าใช้จ่ายที่ใช้งานอยู่ในช่วง */
export function expensesByCategory(from: string, to: string): { category: string; amount: number; count: number }[] {
  const m = new Map<string, { amount: number; count: number }>();
  for (const d of DOCS) {
    if (d.kind !== "EXP" || d.status === "ยกเลิก" || d.date < from || d.date > to) continue;
    const t = docTotals(d);
    const share = t.subtotal ? t.vatBase / t.subtotal : 0;
    for (const l of d.lines) {
      const key = l.category || "ไม่ระบุหมวด";
      const row = m.get(key) ?? { amount: 0, count: 0 };
      row.amount = round2(row.amount + l.qty * l.price * share);
      row.count += 1;
      m.set(key, row);
    }
  }
  return [...m.entries()].map(([category, v]) => ({ category, ...v })).sort((a, b) => b.amount - a.amount);
}

/* ------------------------------------------------ bills read from a picture */

/** เลขประจำตัวผู้เสียภาษีของร้านที่อ่านได้จากใบเสร็จ (ผ่านหลักตรวจสอบ) */
const taxIdOf = (r: BillReading) => r.extra.map((x) => x.value.replace(/\D/g, "")).find((v) => v.length === 13 && !taxIdProblem(v)) ?? "";

/** ผู้จำหน่ายของใบเสร็จ: ตรงเลขผู้เสียภาษีก่อน แล้วตรงชื่อ ไม่พบให้ code ว่างพร้อมชื่อและเลขสำหรับสร้างใหม่ */
export function supplierFromReading(r: BillReading): { code: string; name: string; taxId: string } {
  const taxId = taxIdOf(r);
  const suppliers = CONTACTS.filter(isSupplier);
  const name = r.merchant.trim();
  const byTax = taxId ? suppliers.find((c) => c.taxId === taxId) : undefined;
  const byName = name ? suppliers.find((c) => c.name.includes(name) || name.includes(c.name)) : undefined;
  return { code: (byTax ?? byName)?.code ?? "", name, taxId };
}

/**
 * บันทึกค่าใช้จ่ายจากใบเสร็จที่อ่านได้ — ราคารวมภาษีจึงได้ยอดรวมตรงกับที่พิมพ์บนใบเสร็จ
 * รายการรวมไม่ตรงยอดใบเสร็จ ใช้บรรทัดเดียวตามยอดใบเสร็จ ให้คนแก้ต่อ
 */
export function expenseFromReading(r: BillReading, opts: { contact: string; category: string }): DocInput {
  const itemsTotal = r.items.reduce((n, i) => n + i.amountSatang, 0);
  const lines =
    r.items.length > 0 && itemsTotal === r.totalSatang
      ? r.items.map((i) => ({ product: "", name: i.name, qty: i.qty, unit: "", price: i.unitSatang / 100, category: opts.category }))
      : [{ product: "", name: `ตามใบเสร็จ ${r.merchant}${r.receiptNo ? ` เลขที่ ${r.receiptNo}` : ""}`, qty: 1, unit: "", price: r.totalSatang / 100, category: opts.category }];
  return {
    kind: "EXP",
    date: r.date || TODAY,
    contact: opts.contact,
    creditDays: 0,
    salesperson: "",
    project: "",
    reference: r.receiptNo,
    warehouse: "",
    priceMode: "รวมภาษี",
    vat: true,
    discount: { type: "%", value: 0 },
    whtRate: 0,
    lines,
    note: `อ่านจากใบเสร็จ${r.origin === "AI" ? "ด้วย AI" : "ตัวอย่าง"} — ตรวจรายการและยอดก่อนบันทึก`,
  };
}

/* ------------------------------------------------------- sample records */

function seed() {
  /** ค่าเสื่อมสะสมก่อนใช้ระบบ: ทุกเดือนตั้งแต่เริ่มใช้ถึงมิถุนายน 2569 */
  const opening = (input: Omit<Asset, "code" | "status" | "openingAccumulated" | "lifeYears" | "depreciate">) => {
    const cat = ASSET_CATEGORIES.find((c) => c.name === input.category)!;
    const probe = { ...input, code: "", status: "ใช้งานอยู่" as const, openingAccumulated: 0, lifeYears: cat.lifeYears, depreciate: cat.depreciate };
    return round2(monthsBetween(input.acquired.slice(0, 7), "2026-06").reduce((n, ym) => n + depreciationFor(probe, ym), 0));
  };
  const old = [
    { name: "เครื่องถ่ายเอกสารมัลติฟังก์ชัน", category: "เครื่องใช้สำนักงาน", acquired: "2025-06-01", cost: 85000, salvage: 1, source: "" },
    { name: "รถกระบะส่งสินค้า", category: "ยานพาหนะ", acquired: "2024-03-01", cost: 650000, salvage: 1, source: "" },
    { name: "ชุดโต๊ะประชุม 10 ที่นั่ง", category: "เฟอร์นิเจอร์และเครื่องตกแต่ง", acquired: "2025-01-10", cost: 32000, salvage: 1, source: "" },
  ];
  for (const a of old) registerAsset({ ...a, openingAccumulated: opening(a) });
  const pc = DOCS.find((d) => d.kind === "EXP" && d.lines[0]?.category === "คอมพิวเตอร์/อุปกรณ์ไอที");
  if (pc) registerAsset({ name: pc.lines[0].name, category: "คอมพิวเตอร์และอุปกรณ์ไอที", acquired: pc.date, cost: docTotals(pc).vatBase, salvage: 1, source: pc.no });
  postDepreciation("2026-07");
  postDepreciation("2026-08");

  // หนังสือรับรองของค่าใช้จ่ายที่จ่ายแล้ว ใบที่ยังไม่จ่ายรอออกตอนจ่าย
  const incomeOf = (category = "") => (category.startsWith("ค่าขนส่ง") ? "ค่าขนส่ง" : category === "ซ่อมแซมบำรุงรักษา" ? "ค่าจ้างทำของ" : "ค่าบริการ");
  for (const d of DOCS.filter((x) => x.kind === "EXP" && x.whtRate > 0 && x.payment)) issueWhtCert({ source: d.no, income: incomeOf(d.lines[0]?.category), date: d.payment!.date });
}

seed();
