import { commit } from "../kit";
import { DOCS, TODAY, contactOf, docTotals, findDoc } from "../sl/data";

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

export const ASSET_CATEGORIES: { name: string; lifeYears: number }[] = [
  { name: "คอมพิวเตอร์และอุปกรณ์ไอที", lifeYears: 3 },
  { name: "ซอฟต์แวร์คอมพิวเตอร์", lifeYears: 3 },
  { name: "เครื่องใช้สำนักงาน", lifeYears: 5 },
  { name: "เฟอร์นิเจอร์และเครื่องตกแต่ง", lifeYears: 5 },
  { name: "ยานพาหนะ", lifeYears: 5 },
  { name: "อาคารและส่วนปรับปรุง", lifeYears: 20 },
];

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
  disposedAt?: string;
  disposeReason?: string;
};

export const ASSETS: Asset[] = [];

export type DepreciationRun = { month: string; postedAt: string; lines: { asset: string; amount: number }[] };
export const DEPRECIATION_RUNS: DepreciationRun[] = [];

const lifeOf = (a: Asset) => ASSET_CATEGORIES.find((c) => c.name === a.category)?.lifeYears ?? 5;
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
export const monthlyDepreciation = (a: Asset) => round2((a.cost - a.salvage) / (lifeOf(a) * 12));

/** ค่าเสื่อมของเดือนหนึ่ง: เดือนแรกและเดือนที่เลิกใช้คิดตามวันที่ใช้งานจริง ไม่เกินอายุการใช้งาน */
export function depreciationFor(a: Asset, ym: string): number {
  const start = a.acquired.slice(0, 7);
  if (ym < start) return 0;
  if (a.disposedAt && ym > a.disposedAt.slice(0, 7)) return 0;
  const [sy, sm] = start.split("-").map(Number);
  const [y, m] = ym.split("-").map(Number);
  if ((y - sy) * 12 + (m - sm) >= lifeOf(a) * 12 + 1) return 0;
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
  if (!ASSET_CATEGORIES.some((c) => c.name === input.category)) throw new Error("เลือกหมวดหมู่สินทรัพย์");
  if (!(input.cost > 0)) throw new Error("ราคาทุนต้องมากกว่า 0");
  if (input.salvage < 0 || input.salvage >= input.cost) throw new Error("มูลค่าซากต้องไม่ติดลบและน้อยกว่าราคาทุน");
  if (!input.acquired) throw new Error("ใส่วันที่เริ่มใช้งาน");
  if (input.source && ASSETS.some((a) => a.source === input.source && a.name === input.name.trim())) throw new Error("ขึ้นทะเบียนรายการนี้แล้ว");
  const last = lastPosted();
  const probe: Asset = { ...input, code: "", name: input.name.trim(), status: "ใช้งานอยู่", openingAccumulated: 0 };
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

/* ------------------------------------------------------- sample records */

function seed() {
  /** ค่าเสื่อมสะสมก่อนใช้ระบบ: ทุกเดือนตั้งแต่เริ่มใช้ถึงมิถุนายน 2569 */
  const opening = (input: Omit<Asset, "code" | "status" | "openingAccumulated">) => {
    const probe = { ...input, code: "", status: "ใช้งานอยู่" as const, openingAccumulated: 0 };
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
