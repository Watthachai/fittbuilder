import { commit } from "../kit";
import { COMPANY, EMPLOYEES, TODAY, employedOn, employeeOf, fullName } from "../pe/data";
import type { Employee } from "../pe/data";

/**
 * เงินเดือนและค่าจ้าง — รอบเงินเดือนรายเดือนและรายวัน คำนวณประกันสังคมและภาษีหัก ณ ที่จ่ายจริง
 *
 * กติกาปี 2569:
 * - ประกันสังคม 5% ของค่าจ้างที่อยู่ระหว่าง 1,650–17,500 บาท (สูงสุด 875) ปัดเป็นบาท นายจ้างสมทบเท่ากัน
 * - ภาษีหัก ณ ที่จ่ายแบบคำนวณทั้งปี: ค่าใช้จ่าย 50% ไม่เกิน 100,000 ลดหย่อนส่วนตัว 60,000
 *   คู่สมรส 60,000 บุตรคนละ 30,000 ประกันสังคม กองทุนสำรองเลี้ยงชีพ และลดหย่อนอื่น แล้วคิดอัตราก้าวหน้า
 * - เงินได้ไม่ประจำ (เช่น โบนัส) คิดภาษีส่วนที่ทำให้ภาษีทั้งปีเพิ่มขึ้น หักทั้งหมดในเดือนที่จ่าย
 * - รอบที่อนุมัติแล้วเก็บตัวเลขไว้ตามวันอนุมัติ เงินเดือนที่ปรับภายหลังไม่ย้อนไปเปลี่ยนสลิปที่จ่ายแล้ว
 */

export { COMPANY, TODAY };

const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/* -------------------------------------------------------------- settings */

export const SETTINGS = {
  ssoRate: 5,
  ssoMinWage: 1650,
  ssoMaxWage: 17500,
  /** เลขที่บัญชีนายจ้างประกันสังคม และลำดับสาขา */
  ssoAccount: "10-1234567-8",
  ssoBranch: "000000",
  /** กองทุนสงเคราะห์ลูกจ้าง — นายจ้างและลูกจ้างจ่ายเท่ากัน เริ่ม 1 ม.ค. 2570 สำหรับพนักงานที่ไม่ได้เป็นสมาชิกกองทุนสำรองเลี้ยงชีพ */
  welfareStart: "2027-01-01",
  welfareRate: 0.25,
  /** บัญชีที่จ่ายเงินเดือน */
  payAccount: "กสิกรไทย 123-1-23456-7",
  /** วันจ่ายเงินเดือนประจำเดือน */
  payDay: 25,
  /** กองทุนเงินทดแทน — สำนักงานที่ขึ้นทะเบียน รหัสกิจการ และอัตราเงินสมทบตามประเภทกิจการ */
  wcOffice: "สำนักงานประกันสังคมกรุงเทพมหานครพื้นที่ 4",
  wcPhone: "02-000-0000",
  wcCode: "",
  wcRate: 0.2,
};

export function updateSettings(next: Partial<typeof SETTINGS>): typeof SETTINGS {
  if (next.ssoRate !== undefined && (next.ssoRate < 0 || next.ssoRate > 10)) throw new Error("อัตราประกันสังคม 0–10%");
  if (next.payDay !== undefined && (next.payDay < 1 || next.payDay > 31)) throw new Error("วันจ่ายเงินเดือน 1–31");
  if (next.welfareRate !== undefined && (next.welfareRate < 0 || next.welfareRate > 5)) throw new Error("อัตรากองทุนสงเคราะห์ลูกจ้าง 0–5%");
  if (next.wcRate !== undefined && !(next.wcRate >= 0.1 && next.wcRate <= 3)) throw new Error("อัตราเงินสมทบกองทุนเงินทดแทน 0.1–3%");
  return commit(() => Object.assign(SETTINGS, next));
}

/* ------------------------------------------------------------ the items */

export type ItemKind = "เงินได้" | "รายการหัก";
export type PayItem = {
  code: string;
  name: string;
  kind: ItemKind;
  /** เงินได้ตามมาตรา 40(1) ต้องคิดภาษี หรือไม่คิดภาษี */
  tax: "40(1)" | "ไม่คิดภาษี";
  /** นับเป็นค่าจ้างที่คิดประกันสังคม */
  sso: boolean;
  /** เงินได้ประจำ — ไม่ประจำ (เช่น โบนัส) คิดภาษีแบบส่วนเพิ่มของทั้งปี */
  regular: boolean;
  /** รายการหักที่ลดค่าจ้าง (ขาด สาย ลาไม่รับค่าจ้าง) — ลดทั้งเงินได้ที่คิดภาษีและประกันสังคม */
  reducesPay: boolean;
  /** ยกยอดไปรอบถัดไปเอง เช่น ค่าตำแหน่ง กยศ. — รายการที่เปลี่ยนทุกเดือน (โอที คอมมิชชั่น ขาดงาน) เริ่มใหม่ว่าง ๆ */
  recurring: boolean;
  active: boolean;
};

/** รายการที่ยกยอดทุกเดือน */
const RECURRING = new Set(["A007", "A008", "A009", "A010", "A012", "A013", "A014", "A015", "A016", "D004", "D006", "D007", "D010", "D011"]);
const add = (code: string, name: string, tax: PayItem["tax"], sso: boolean, regular = true): PayItem => ({ code, name, kind: "เงินได้", tax, sso, regular, reducesPay: false, recurring: RECURRING.has(code), active: true });
const ded = (code: string, name: string, reducesPay = false): PayItem => ({ code, name, kind: "รายการหัก", tax: "40(1)", sso: reducesPay, regular: true, reducesPay, recurring: RECURRING.has(code), active: true });

export const ITEMS: PayItem[] = [
  add("A001", "ค่าล่วงเวลา 1.5 เท่า", "40(1)", true),
  add("A002", "ค่าล่วงเวลา 2 เท่า", "40(1)", true),
  add("A003", "ค่าล่วงเวลา 3 เท่า", "40(1)", true),
  add("A004", "ค่าทำงานในวันหยุด", "40(1)", true),
  add("A005", "ค่าคอมมิชชั่น", "40(1)", true),
  add("A006", "เบี้ยขยัน", "40(1)", true),
  add("A007", "ค่าตำแหน่ง", "40(1)", true),
  add("A008", "ค่าครองชีพ", "40(1)", true),
  add("A009", "ค่าวิชาชีพ", "40(1)", true),
  add("A010", "ค่าภาษา", "40(1)", true),
  add("A011", "ค่ากะ", "40(1)", true),
  add("A012", "ค่าเดินทาง", "40(1)", false),
  add("A013", "ค่าน้ำมันรถ", "40(1)", false),
  add("A014", "ค่าโทรศัพท์", "40(1)", false),
  add("A015", "ค่าอาหาร", "40(1)", false),
  add("A016", "ค่าที่พัก", "40(1)", false),
  add("A017", "โบนัส", "40(1)", false, false),
  add("A018", "เงินรางวัล", "40(1)", false, false),
  add("A019", "เงินช่วยเหลือ", "40(1)", false, false),
  add("A020", "เบี้ยเลี้ยงเดินทาง (จ่ายตามจริง)", "ไม่คิดภาษี", false),
  add("A021", "ค่ารักษาพยาบาล", "ไม่คิดภาษี", false),
  add("A022", "ค่าชดเชยตามกฎหมาย", "40(1)", false, false),
  add("A023", "ค่าจ้างตกเบิก", "40(1)", true, false),
  add("A024", "ค่าตอบแทนพิเศษ", "40(1)", false, false),
  add("A025", "เงินได้อื่นที่คิดภาษี", "40(1)", false),
  add("A026", "เงินได้อื่นที่ไม่คิดภาษี", "ไม่คิดภาษี", false),
  ded("D001", "หักขาดงาน", true),
  ded("D002", "หักมาสาย", true),
  ded("D003", "หักลาไม่รับค่าจ้าง", true),
  ded("D004", "ผ่อนชำระเงินกู้บริษัท"),
  ded("D005", "หักเงินเบิกล่วงหน้า"),
  ded("D006", "กยศ."),
  ded("D007", "อายัดเงินเดือน (กรมบังคับคดี)"),
  ded("D008", "ค่าเสียหาย"),
  ded("D009", "ค่าเครื่องแบบ"),
  ded("D010", "เงินประกันการทำงาน"),
  ded("D011", "สหกรณ์ออมทรัพย์"),
  ded("D012", "หักคืนเงินจ่ายเกิน"),
  ded("D013", "รายการหักอื่น"),
];

export const itemOf = (code: string) => ITEMS.find((i) => i.code === code);

export function updateItem(code: string, patch: Partial<Pick<PayItem, "name" | "tax" | "sso" | "regular" | "recurring" | "active">>): PayItem {
  const it = itemOf(code);
  if (!it) throw new Error(`ไม่พบรายการ ${code}`);
  if (patch.name !== undefined && !patch.name.trim()) throw new Error("ใส่ชื่อรายการ");
  return commit(() => Object.assign(it, patch, patch.name ? { name: patch.name.trim() } : {}));
}

/* ----------------------------------------------------- the calculations */

/** เงินสมทบประกันสังคมฝ่ายลูกจ้าง (ฝ่ายนายจ้างเท่ากัน) — ปัดเศษ 50 สตางค์ขึ้น */
export function ssoOf(wage: number): number {
  const held = Math.min(Math.max(wage, SETTINGS.ssoMinWage), SETTINGS.ssoMaxWage);
  return Math.round((held * SETTINGS.ssoRate) / 100 + 1e-9);
}

export const TAX_BANDS: { upTo: number; rate: number }[] = [
  { upTo: 150000, rate: 0 },
  { upTo: 300000, rate: 5 },
  { upTo: 500000, rate: 10 },
  { upTo: 750000, rate: 15 },
  { upTo: 1000000, rate: 20 },
  { upTo: 2000000, rate: 25 },
  { upTo: 5000000, rate: 30 },
  { upTo: Infinity, rate: 35 },
];

/** ภาษีทั้งปีจากเงินได้สุทธิ ตามอัตราก้าวหน้า */
export function annualTax(net: number): number {
  let tax = 0;
  let from = 0;
  for (const b of TAX_BANDS) {
    if (net <= from) break;
    tax += ((Math.min(net, b.upTo) - from) * b.rate) / 100;
    from = b.upTo;
  }
  return round2(tax);
}

type Allowance = { ssoMonth: number; pvdMonth: number; spouse: boolean; children: number; other: number };

/** เงินได้สุทธิทั้งปีหลังหักค่าใช้จ่ายและลดหย่อน */
function annualNet(income: number, regularYear: number, a: Allowance): number {
  const expenses = Math.min(income * 0.5, 100000);
  const pvd = Math.min(a.pvdMonth * 12, regularYear * 0.15, 500000);
  return Math.max(0, income - expenses - 60000 - (a.spouse ? 60000 : 0) - a.children * 30000 - a.ssoMonth * 12 - pvd - a.other);
}

/** ภาษีของเดือน (ยังไม่ปัด): เงินได้ประจำคูณ 12 หาร 12 บวกส่วนเพิ่มทั้งปีของเงินได้ไม่ประจำ */
function monthTaxRaw(regular: number, irregular: number, a: Allowance): number {
  const year = regular * 12;
  const base = annualTax(annualNet(year, year, a));
  const withExtra = annualTax(annualNet(year + irregular, year, a));
  return base / 12 + (withExtra - base);
}

/* ------------------------------------------------------------- the runs */

export type RunKind = "รายเดือน" | "รายวัน";
export type RunStatus = "ร่าง" | "อนุมัติแล้ว" | "ชำระเงินแล้ว";
export type RunLine = { employee: string; days: number; items: { code: string; amount: number }[] };

export type Slip = {
  employee: string;
  days: number;
  base: number;
  additions: { code: string; name: string; amount: number }[];
  deductions: { code: string; name: string; amount: number }[];
  /** เงินได้รวม = ค่าจ้าง + เงินได้ − รายการหักที่ลดค่าจ้าง */
  gross: number;
  /** เงินได้ตามมาตรา 40(1) ของเดือน (รวมภาษีที่บริษัทออกให้) */
  taxable: number;
  ssoWage: number;
  sso: number;
  ssoEmployer: number;
  pvd: number;
  pvdEmployer: number;
  welfare: number;
  welfareEmployer: number;
  tax: number;
  /** บริษัทออกภาษีให้ (ไม่หักจากเงินเดือน) */
  taxByEmployer: boolean;
  /** รายการหักหลังภาษี เช่น เงินกู้ กยศ. */
  otherDeductions: number;
  net: number;
  employerCost: number;
};

export type Run = {
  id: string;
  kind: RunKind;
  month: string;
  from: string;
  to: string;
  payDate: string;
  status: RunStatus;
  lines: RunLine[];
  /** ตัวเลขที่ล็อกไว้ตอนอนุมัติ */
  slips?: Slip[];
  approvedAt?: string;
  paidAt?: string;
  history: { date: string; text: string }[];
};

export const RUNS: Run[] = [];
export const runOf = (id: string) => RUNS.find((r) => r.id === id);

const lastDay = (ym: string) => {
  const [y, m] = ym.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};
const dateOf = (ym: string, d: number) => `${ym}-${String(d).padStart(2, "0")}`;
const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

/** วันในเดือนที่ยังเป็นพนักงาน (รายเดือนนับทุกวัน รายวันนับจันทร์–เสาร์) */
function daysEmployed(e: Employee, ym: string): number {
  let n = 0;
  for (let d = 1; d <= lastDay(ym); d++) {
    const date = dateOf(ym, d);
    if (!employedOn(e, date)) continue;
    if (e.payType === "รายวัน" && weekday(date) === 0) continue;
    n++;
  }
  return n;
}

const fits = (e: Employee, kind: RunKind, ym: string) => e.payType === kind && daysEmployed(e, ym) > 0;

/** คำนวณสลิปจากข้อมูลพนักงานปัจจุบัน */
function compute(run: Pick<Run, "kind" | "month">, line: RunLine): Slip {
  const e = employeeOf(line.employee)!;
  const base = run.kind === "รายเดือน" ? round2((e.salary * line.days) / lastDay(run.month)) : round2(e.dayRate * line.days);
  const pick = (kind: ItemKind) =>
    line.items
      .map((i) => ({ ...i, item: itemOf(i.code)! }))
      .filter((i) => i.item.kind === kind && i.amount)
      .map((i) => ({ code: i.code, name: i.item.name, amount: round2(i.amount), item: i.item }));
  const adds = pick("เงินได้");
  const deds = pick("รายการหัก");
  const sum = (xs: { amount: number }[]) => round2(xs.reduce((n, x) => n + x.amount, 0));
  const lowers = sum(deds.filter((d) => d.item.reducesPay));
  const gross = round2(base + sum(adds) - lowers);
  const regular = round2(base + sum(adds.filter((a) => a.item.tax === "40(1)" && a.item.regular)) - lowers);
  const irregular = sum(adds.filter((a) => a.item.tax === "40(1)" && !a.item.regular));
  const ssoWage = round2(base + sum(adds.filter((a) => a.item.sso)) - lowers);
  // ไม่มีค่าจ้างก็ไม่มีเงินสมทบ — ขั้นต่ำ 1,650 ใช้กับค่าจ้างที่จ่ายจริงเท่านั้น
  const sso = e.sso && ssoWage > 0 ? ssoOf(ssoWage) : 0;
  const pvd = e.pvdRate ? round2((base * e.pvdRate) / 100) : 0;
  const welfareOn = !e.pvdRate && dateOf(run.month, 1) >= SETTINGS.welfareStart;
  const welfare = welfareOn ? round2((ssoWage * SETTINGS.welfareRate) / 100) : 0;
  const allowance: Allowance = { ssoMonth: sso, pvdMonth: pvd, spouse: e.spouse, children: e.children, other: e.otherAllowance };

  let tax = monthTaxRaw(regular, irregular, allowance);
  let taxable = round2(regular + irregular);
  if (e.taxCondition === "ออกให้ตลอดไป") {
    // ภาษีที่บริษัทออกให้เป็นเงินได้ด้วย: หา T ที่ T = ภาษีของ (เงินได้ + T)
    let t = tax;
    for (let i = 0; i < 100; i++) {
      const next = monthTaxRaw(regular + t, irregular, allowance);
      if (Math.abs(next - t) < 1e-9) break;
      t = next;
    }
    tax = t;
    taxable = round2(regular + irregular + round2(t));
  }
  tax = round2(Math.max(0, tax));
  const taxByEmployer = e.taxCondition !== "หัก ณ ที่จ่าย";
  const otherDeductions = sum(deds.filter((d) => !d.item.reducesPay));
  const net = round2(gross - sso - pvd - welfare - (taxByEmployer ? 0 : tax) - otherDeductions);
  const strip = (xs: { code: string; name: string; amount: number }[]) => xs.map(({ code, name, amount }) => ({ code, name, amount }));
  return {
    employee: e.code,
    days: line.days,
    base,
    additions: strip(adds),
    deductions: strip(deds),
    gross,
    taxable,
    ssoWage,
    sso,
    ssoEmployer: sso,
    pvd,
    pvdEmployer: pvd,
    welfare,
    welfareEmployer: welfare,
    tax,
    taxByEmployer,
    otherDeductions,
    net,
    employerCost: round2(gross + sso + pvd + welfare + (taxByEmployer ? tax : 0)),
  };
}

/** สลิปของทุกคนในรอบ — รอบที่อนุมัติแล้วใช้ตัวเลขที่ล็อกไว้ */
export function slipsOf(id: string): Slip[] {
  const run = runOf(id);
  if (!run) throw new Error(`ไม่พบรอบ ${id}`);
  return run.slips ?? run.lines.map((l) => compute(run, l));
}

export function slipOf(id: string, employee: string): Slip {
  const s = slipsOf(id).find((x) => x.employee === employee);
  if (!s) throw new Error(`${employee} ไม่อยู่ในรอบ ${id}`);
  return s;
}

export type RunTotals = { people: number; gross: number; sso: number; ssoEmployer: number; pvd: number; welfare: number; tax: number; otherDeductions: number; net: number; employerCost: number };

export function runTotals(id: string): RunTotals {
  const s = slipsOf(id);
  const sum = (f: (x: Slip) => number) => round2(s.reduce((n, x) => n + f(x), 0));
  return {
    people: s.length,
    gross: sum((x) => x.gross),
    sso: sum((x) => x.sso),
    ssoEmployer: sum((x) => x.ssoEmployer),
    pvd: sum((x) => x.pvd),
    welfare: sum((x) => x.welfare),
    tax: sum((x) => x.tax),
    otherDeductions: sum((x) => x.otherDeductions),
    net: sum((x) => x.net),
    employerCost: sum((x) => x.employerCost),
  };
}

export const runName = (r: Pick<Run, "kind" | "month">) => {
  const months = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];
  return `${r.kind === "รายเดือน" ? "เงินเดือน" : "ค่าจ้างรายวัน"} ${months[Number(r.month.slice(5, 7)) - 1]} ${Number(r.month.slice(0, 4)) + 543}`;
};

export function createRun(input: { kind: RunKind; month: string; payDate: string }): Run {
  if (!/^\d{4}-\d{2}$/.test(input.month)) throw new Error("เลือกเดือน");
  if (!input.payDate) throw new Error("ใส่วันจ่าย");
  const id = `PR-${input.month}-${input.kind === "รายเดือน" ? "M" : "D"}`;
  if (runOf(id)) throw new Error(`รอบ${runName(input)} มีแล้ว`);
  const people = EMPLOYEES.filter((e) => fits(e, input.kind, input.month));
  if (!people.length) throw new Error(`ไม่มีพนักงาน${input.kind}ในเดือนนี้`);
  // รอบก่อนหน้าของประเภทเดียวกัน — ยกยอดรายการประจำของแต่ละคนมาเป็นค่าเริ่มต้น
  const prev = RUNS.filter((r) => r.kind === input.kind && r.month < input.month).sort((a, b) => b.month.localeCompare(a.month))[0];
  const carried = (employee: string) =>
    (prev?.lines.find((l) => l.employee === employee)?.items ?? []).filter((i) => itemOf(i.code)?.recurring && itemOf(i.code)?.active).map((i) => ({ ...i }));
  return commit(() => {
    const run: Run = {
      id,
      kind: input.kind,
      month: input.month,
      from: dateOf(input.month, 1),
      to: dateOf(input.month, lastDay(input.month)),
      payDate: input.payDate,
      status: "ร่าง",
      lines: people.map((e) => ({ employee: e.code, days: daysEmployed(e, input.month), items: carried(e.code) })),
      history: [{ date: TODAY, text: `สร้างรอบ ${people.length} คน${prev ? ` · ยกยอดรายการประจำจาก${runName(prev)}` : ""}` }],
    };
    RUNS.push(run);
    return run;
  });
}

const draft = (id: string) => {
  const run = runOf(id);
  if (!run) throw new Error(`ไม่พบรอบ ${id}`);
  if (run.status !== "ร่าง") throw new Error(`รอบ${runName(run)}${run.status} แก้ไขไม่ได้ — ยกเลิกอนุมัติก่อน`);
  return run;
};

const lineOf = (run: Run, employee: string) => {
  const l = run.lines.find((x) => x.employee === employee);
  if (!l) throw new Error(`${employee} ไม่อยู่ในรอบนี้`);
  return l;
};

/** ใส่หรือแก้ยอดเงินได้/รายการหักของพนักงานในรอบ (0 = เอาออก) */
export function setItem(id: string, employee: string, code: string, amount: number): Run {
  const run = draft(id);
  const l = lineOf(run, employee);
  const it = itemOf(code);
  if (!it) throw new Error(`ไม่พบรายการ ${code}`);
  if (amount < 0) throw new Error("จำนวนเงินต้องไม่ติดลบ");
  return commit(() => {
    l.items = l.items.filter((i) => i.code !== code);
    if (amount > 0) l.items.push({ code, amount: round2(amount) });
    return run;
  });
}

/** วันทำงานของพนักงานรายวันในรอบ */
export function setDays(id: string, employee: string, days: number): Run {
  const run = draft(id);
  if (run.kind !== "รายวัน") throw new Error("แก้วันทำงานได้เฉพาะรอบค่าจ้างรายวัน");
  if (days < 0 || days > 31) throw new Error("วันทำงาน 0–31 วัน");
  const l = lineOf(run, employee);
  return commit(() => {
    l.days = days;
    return run;
  });
}

/** เพิ่มพนักงานที่เข้าเงื่อนไขแต่ยังไม่อยู่ในรอบ (เช่น รับเข้าหลังสร้างรอบ) */
export function syncRun(id: string): number {
  const run = draft(id);
  const missing = EMPLOYEES.filter((e) => fits(e, run.kind, run.month) && !run.lines.some((l) => l.employee === e.code));
  if (!missing.length) return 0;
  commit(() => {
    for (const e of missing) run.lines.push({ employee: e.code, days: daysEmployed(e, run.month), items: [] });
    run.history.push({ date: TODAY, text: `เพิ่มพนักงาน ${missing.length} คน` });
  });
  return missing.length;
}

export function approveRun(id: string): Run {
  const run = draft(id);
  const slips = slipsOf(id);
  const bad = slips.find((s) => s.net < 0);
  if (bad) throw new Error(`${fullName(employeeOf(bad.employee)!)} ได้รับสุทธิติดลบ ${bad.net.toLocaleString("th-TH")} บาท — ลดรายการหักก่อนอนุมัติ`);
  return commit(() => {
    // คนที่ไม่ได้รับเงินเลยในรอบ (เช่น รายวันที่ไม่มีวันทำงาน) ไม่ออกสลิป ไม่โอนเงิน ไม่อยู่ในแบบยื่น
    run.slips = slips.filter((s) => s.gross !== 0 || s.net !== 0);
    run.status = "อนุมัติแล้ว";
    run.approvedAt = TODAY;
    run.history.push({ date: TODAY, text: "อนุมัติรอบ" });
    return run;
  });
}

export function unapproveRun(id: string): Run {
  const run = runOf(id);
  if (!run) throw new Error(`ไม่พบรอบ ${id}`);
  if (run.status === "ชำระเงินแล้ว") throw new Error("รอบนี้ชำระเงินแล้ว ยกเลิกอนุมัติไม่ได้");
  if (run.status !== "อนุมัติแล้ว") throw new Error("รอบนี้ยังไม่ได้อนุมัติ");
  return commit(() => {
    run.slips = undefined;
    run.status = "ร่าง";
    run.approvedAt = undefined;
    run.history.push({ date: TODAY, text: "ยกเลิกอนุมัติ กลับเป็นร่าง" });
    return run;
  });
}

export function payRun(id: string, date: string): Run {
  const run = runOf(id);
  if (!run) throw new Error(`ไม่พบรอบ ${id}`);
  if (run.status !== "อนุมัติแล้ว") throw new Error("อนุมัติรอบก่อนบันทึกจ่ายเงิน");
  return commit(() => {
    run.status = "ชำระเงินแล้ว";
    run.paidAt = date;
    run.history.push({ date, text: `จ่ายเงินเดือนจากบัญชี ${SETTINGS.payAccount}` });
    return run;
  });
}

export function deleteRun(id: string): void {
  const run = draft(id);
  commit(() => {
    RUNS.splice(RUNS.indexOf(run), 1);
  });
}

/* ------------------------------------------------------------ the forms */

const closed = (r: Run) => r.status !== "ร่าง";

/** ยอดสะสมตั้งแต่ต้นปีถึงรอบนี้: รอบที่อนุมัติแล้วของปีเดียวกันที่เดือนไม่เกินรอบนี้ รวมกับรอบนี้ */
export function ytdOf(id: string, employee: string): { income: number; tax: number; sso: number; welfare: number } {
  const run = runOf(id);
  if (!run) throw new Error(`ไม่พบรอบ ${id}`);
  const year = run.month.slice(0, 4);
  const runs = RUNS.filter((r) => r.id === id || (closed(r) && r.month.startsWith(year) && r.month <= run.month));
  const slips = runs.flatMap((r) => slipsOf(r.id).filter((s) => s.employee === employee));
  const total = (f: (s: Slip) => number) => round2(slips.reduce((n, s) => n + f(s), 0));
  return { income: total((s) => s.gross), tax: total((s) => s.tax), sso: total((s) => s.sso), welfare: total((s) => s.welfare) };
}

/* ------------------------------------------------------------ slip setup */

export type AccountShown = "แสดงเต็ม" | "แสดงบางส่วน" | "ไม่แสดง";

/** ตั้งค่าสลิปเงินเดือน — ขนาด ภาษา โลโก้ ข้อมูลพนักงานที่แสดง เลขบัญชี และลายเซ็นผู้จ่าย */
export const SLIP_SETTINGS = {
  size: "A4" as "A4" | "A5",
  language: "ไทย" as "ไทย" | "อังกฤษ",
  /** โลโก้บนหัวสลิป (data URL) — ว่าง = ไม่แสดง */
  logo: "",
  logoPosition: "ชิดซ้าย" as "ชิดซ้าย" | "ตรงกลาง",
  logoSize: "ใหญ่" as "ใหญ่" | "กลาง" | "เล็ก",
  showDepartment: true,
  showPosition: true,
  showCode: true,
  bankAccount: "แสดงเต็ม" as AccountShown,
  signature: true,
  signerName: "นางสาวสมใจ บัญชีดี",
  signerTitle: "ผู้จัดการฝ่ายบัญชี",
};

export function updateSlipSettings(next: Partial<typeof SLIP_SETTINGS>): typeof SLIP_SETTINGS {
  const merged = { ...SLIP_SETTINGS, ...next };
  if (merged.signature && !merged.signerName.trim()) throw new Error("ใส่ชื่อผู้จ่ายเงินที่ลงนาม");
  return commit(() => Object.assign(SLIP_SETTINGS, next));
}

/** เลขบัญชีบนสลิป: เต็ม เหลือเลขสี่หลักท้าย หรือไม่แสดง */
export function maskAccount(account: string, shown: AccountShown): string {
  if (shown === "ไม่แสดง") return "";
  if (shown === "แสดงเต็ม") return account;
  const digits = account.replace(/\D/g, "").length;
  let seen = 0;
  return account.replace(/\d/g, (d) => (++seen > digits - 4 ? d : "x"));
}

/** ภ.ง.ด.1 — เงินได้ 40(1) และภาษีที่หักของเดือน ต่อคน จากรอบที่อนุมัติแล้ว */
export function pnd1(month: string): { employee: string; idCard: string; name: string; payDate: string; income: number; tax: number; condition: string }[] {
  const rows = new Map<string, { employee: string; idCard: string; name: string; payDate: string; income: number; tax: number; condition: string }>();
  for (const r of RUNS.filter((x) => x.month === month && closed(x))) {
    for (const s of slipsOf(r.id)) {
      const e = employeeOf(s.employee)!;
      const row = rows.get(s.employee) ?? { employee: s.employee, idCard: e.idCard, name: fullName(e), payDate: r.payDate, income: 0, tax: 0, condition: e.taxCondition };
      row.income = round2(row.income + s.taxable);
      row.tax = round2(row.tax + s.tax);
      rows.set(s.employee, row);
    }
  }
  return [...rows.values()];
}

/** สปส.1-10 — ค่าจ้างที่ใช้คำนวณ (ภายในเพดาน) และเงินสมทบทั้งสองฝ่าย */
export function sso110(month: string): { employee: string; idCard: string; name: string; wage: number; contribution: number; employer: number }[] {
  const rows = new Map<string, { employee: string; idCard: string; name: string; wage: number; contribution: number; employer: number }>();
  for (const r of RUNS.filter((x) => x.month === month && closed(x))) {
    for (const s of slipsOf(r.id).filter((x) => x.sso > 0)) {
      const e = employeeOf(s.employee)!;
      const row = rows.get(s.employee) ?? { employee: s.employee, idCard: e.idCard, name: fullName(e), wage: 0, contribution: 0, employer: 0 };
      row.wage = Math.min(Math.max(round2(row.wage + s.ssoWage), SETTINGS.ssoMinWage), SETTINGS.ssoMaxWage);
      row.contribution += s.sso;
      row.employer += s.ssoEmployer;
      rows.set(s.employee, row);
    }
  }
  return [...rows.values()];
}

/** หนังสือรับรอง 50 ทวิ ของพนักงานหนึ่งคนทั้งปี */
export function cert50(year: string, employee: string): { income: number; tax: number; sso: number; pvd: number; months: number; condition: string } {
  const e = employeeOf(employee);
  if (!e) throw new Error(`ไม่พบพนักงาน ${employee}`);
  let income = 0;
  let tax = 0;
  let sso = 0;
  let pvd = 0;
  const months = new Set<string>();
  for (const r of RUNS.filter((x) => x.month.startsWith(year) && closed(x))) {
    const s = slipsOf(r.id).find((x) => x.employee === employee);
    if (!s) continue;
    income += s.taxable;
    tax += s.tax;
    sso += s.sso;
    pvd += s.pvd;
    months.add(r.month);
  }
  return { income: round2(income), tax: round2(tax), sso: round2(sso), pvd: round2(pvd), months: months.size, condition: e.taxCondition };
}

/** กท.20ก — ค่าจ้างที่จ่ายทั้งปีแยกเดือน (เพดานต่อคน 240,000 บาทต่อปี) */
export function kt20k(year: string): { month: string; wages: number; people: number }[] {
  const perPerson = new Map<string, number>();
  const out: { month: string; wages: number; people: number }[] = [];
  for (let m = 1; m <= 12; m++) {
    const ym = `${year}-${String(m).padStart(2, "0")}`;
    let wages = 0;
    const people = new Set<string>();
    for (const r of RUNS.filter((x) => x.month === ym && closed(x))) {
      for (const s of slipsOf(r.id)) {
        const used = perPerson.get(s.employee) ?? 0;
        const counted = Math.max(0, Math.min(s.gross, 240000 - used));
        perPerson.set(s.employee, used + counted);
        wages += counted;
        people.add(s.employee);
      }
    }
    out.push({ month: ym, wages: round2(wages), people: people.size });
  }
  return out;
}

/** รายการโอนเงินเข้าบัญชีพนักงาน */
export function bankFile(id: string): { employee: string; name: string; bank: string; account: string; amount: number }[] {
  return slipsOf(id)
    .filter((s) => s.net > 0)
    .map((s) => {
      const e = employeeOf(s.employee)!;
      return { employee: s.employee, name: fullName(e), bank: e.bankName, account: e.bankAccount, amount: s.net };
    });
}

/* ------------------------------------------------------- sample records */

function seed() {
  const monthly = (ym: string, items: Record<string, Record<string, number>>, pay: boolean) => {
    const r = createRun({ kind: "รายเดือน", month: ym, payDate: `${ym}-25` });
    for (const [emp, xs] of Object.entries(items)) for (const [code, amount] of Object.entries(xs)) if (r.lines.some((l) => l.employee === emp)) setItem(r.id, emp, code, amount);
    if (pay) {
      approveRun(r.id);
      payRun(r.id, `${ym}-25`);
    }
  };
  const daily = (ym: string, days: Record<string, number>, items: Record<string, Record<string, number>>, pay: boolean) => {
    const r = createRun({ kind: "รายวัน", month: ym, payDate: `${ym}-${String(lastDay(ym)).padStart(2, "0")}` });
    for (const [emp, d] of Object.entries(days)) if (r.lines.some((l) => l.employee === emp)) setDays(r.id, emp, d);
    for (const [emp, xs] of Object.entries(items)) for (const [code, amount] of Object.entries(xs)) if (r.lines.some((l) => l.employee === emp)) setItem(r.id, emp, code, amount);
    if (pay) {
      approveRun(r.id);
      payRun(r.id, r.payDate);
    }
  };
  const fixed = { "EMP-0002": { A007: 5000 }, "EMP-0003": { A007: 5000 }, "EMP-0008": { A007: 3000 }, "EMP-0006": { D006: 1250 } };
  monthly("2026-07", { ...fixed, "EMP-0004": { A005: 3500 }, "EMP-0005": { A005: 2800 }, "EMP-0012": { A005: 3000 } }, true);
  monthly("2026-08", { ...fixed, "EMP-0004": { A005: 4200 }, "EMP-0005": { A005: 3100, D005: 2000 } }, true);
  monthly("2026-09", { ...fixed, "EMP-0004": { A005: 3900 }, "EMP-0005": { A005: 2500 }, "EMP-0013": { D001: 766.67 }, "EMP-0007": { A006: 500 } }, false);
  daily("2026-07", { "EMP-0009": 26, "EMP-0010": 27 }, { "EMP-0009": { A001: 1260 }, "EMP-0010": { A020: 600 } }, true);
  daily("2026-08", { "EMP-0009": 25, "EMP-0010": 26 }, { "EMP-0009": { A001: 945 }, "EMP-0010": { A020: 600 } }, true);
  daily("2026-09", { "EMP-0009": 25, "EMP-0010": 26 }, { "EMP-0009": { A001: 1575 }, "EMP-0010": { A020: 600 } }, false);
}

seed();
