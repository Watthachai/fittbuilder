import { commit, money } from "../kit";
import { COMPANY, TODAY } from "../company";

/**
 * งาน Payroll — ทะเบียนพนักงานของระบบเงินเดือน
 *
 * พนักงาน แผนก และความเคลื่อนไหว (รับเข้า ผ่านทดลองงาน ปรับเงินเดือน เปลี่ยนตำแหน่ง ลาออก)
 * อยู่ที่นี่ที่เดียว รอบเงินเดือนและการลาอ่านจากรายการนี้ ไม่เก็บสำเนาของตัวเอง
 * ทุกการเปลี่ยนแปลงผ่านฟังก์ชันในไฟล์นี้ใน commit() เท่านั้น
 */

export { COMPANY, TODAY };

/** "2026-09-22" + 30 → "2026-10-22" */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** "2026-09-22" → "22/09/2569" */
export function thaiDate(date: string): string {
  if (!date) return "";
  const [y, m, d] = date.split("-");
  return `${d}/${m}/${Number(y) + 543}`;
}

const MONTHS = ["มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน", "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"];

/** "2026-09" → "กันยายน 2569" */
export const thaiMonth = (ym: string) => `${MONTHS[Number(ym.slice(5, 7)) - 1]} ${Number(ym.slice(0, 4)) + 543}`;

/* ---------------------------------------------------------------- types */

export type PayType = "รายเดือน" | "รายวัน";
export type EmploymentType = "พนักงานประจำ" | "พนักงานสัญญาจ้าง" | "พนักงานชั่วคราว";
export const EMPLOYMENT_TYPES: EmploymentType[] = ["พนักงานประจำ", "พนักงานสัญญาจ้าง", "พนักงานชั่วคราว"];
/** เงื่อนไขการหักภาษีตามหนังสือรับรอง 50 ทวิ: (1) หัก ณ ที่จ่าย (2) ออกให้ตลอดไป (3) ออกให้ครั้งเดียว */
export type TaxCondition = "หัก ณ ที่จ่าย" | "ออกให้ตลอดไป" | "ออกให้ครั้งเดียว";
export const TAX_CONDITIONS: TaxCondition[] = ["หัก ณ ที่จ่าย", "ออกให้ตลอดไป", "ออกให้ครั้งเดียว"];
export const PREFIXES = ["นาย", "นาง", "นางสาว"];
export const BANKS = ["กสิกรไทย", "กรุงเทพ", "ไทยพาณิชย์", "กรุงไทย", "กรุงศรีอยุธยา", "ทหารไทยธนชาต", "ออมสิน"];

export type EmployeeInput = {
  prefix: string;
  firstName: string;
  lastName: string;
  firstNameEn: string;
  lastNameEn: string;
  nickname: string;
  idCard: string;
  birthDate: string;
  phone: string;
  email: string;
  address: string;
  department: string;
  position: string;
  startDate: string;
  /** วันทดลองงาน นับจากวันเริ่มงาน (119 วันตามที่นิยมใช้) */
  probationDays: number;
  employmentType: EmploymentType;
  payType: PayType;
  /** เงินเดือน (รายเดือน) */
  salary: number;
  /** ค่าจ้างต่อวัน (รายวัน) */
  dayRate: number;
  /** อยู่ในระบบประกันสังคม */
  sso: boolean;
  /** อัตราสะสมกองทุนสำรองเลี้ยงชีพ % ของเงินเดือน (0 = ไม่เป็นสมาชิก) */
  pvdRate: number;
  taxCondition: TaxCondition;
  /** ลดหย่อนคู่สมรส (คู่สมรสไม่มีเงินได้) */
  spouse: boolean;
  /** จำนวนบุตรที่ลดหย่อนได้ */
  children: number;
  /** ลดหย่อนอื่นต่อปี เช่น เบี้ยประกันชีวิต (บาท) */
  otherAllowance: number;
  bankName: string;
  bankAccount: string;
};

export type Employee = EmployeeInput & {
  code: string;
  probationEnd: string;
  probationPassed: boolean;
  status: "ทำงานอยู่" | "ลาออก";
  endDate?: string;
  endReason?: string;
};

export type Department = { code: string; name: string; parent: string; head: string };

export type MovementKind = "รับเข้าทำงาน" | "ผ่านทดลองงาน" | "ปรับเงินเดือน" | "เปลี่ยนตำแหน่ง" | "ลาออก";
export type Movement = { date: string; employee: string; kind: MovementKind; from: string; to: string; note: string };

export const EMPLOYEES: Employee[] = [];
export const DEPARTMENTS: Department[] = [];
export const MOVEMENTS: Movement[] = [];

export const employeeOf = (code: string) => EMPLOYEES.find((e) => e.code === code);
export const departmentOf = (code: string) => DEPARTMENTS.find((d) => d.code === code);
export const fullName = (e: Pick<Employee, "prefix" | "firstName" | "lastName">) => `${e.prefix}${e.firstName} ${e.lastName}`;
/** ค่าจ้างที่แสดง: เงินเดือนหรือค่าจ้างต่อวัน */
export const payText = (e: Pick<Employee, "payType" | "salary" | "dayRate">) => (e.payType === "รายเดือน" ? `${money(e.salary)}` : `${money(e.dayRate)}/วัน`);
const where = (department: string, position: string) => `${departmentOf(department)?.name ?? department} · ${position}`;

/** พนักงานที่ยังทำงานอยู่ในวันนั้น (เริ่มงานแล้วและยังไม่พ้นวันลาออก) */
export const employedOn = (e: Employee, date: string) => e.startDate <= date && (!e.endDate || e.endDate >= date);

/* ------------------------------------------------------------- checks */

/** ทำไมเลขบัตรประชาชนนี้ใช้ไม่ได้ หรือ null — หลักสุดท้ายตรวจด้วยน้ำหนัก 13…2 */
export function idCardProblem(id: string): string | null {
  const digits = id.replace(/\D/g, "");
  if (digits.length !== 13) return "เลขบัตรประชาชนต้องมี 13 หลัก";
  const sum = [...digits.slice(0, 12)].reduce((n, c, i) => n + Number(c) * (13 - i), 0);
  if ((11 - (sum % 11)) % 10 !== Number(digits[12])) return `เลขบัตรประชาชน ${digits} ไม่ถูกต้อง`;
  return null;
}

export function employeeErrors(e: EmployeeInput, editing?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!e.firstName.trim() || !e.lastName.trim()) out.firstName = "ใส่ชื่อและนามสกุล";
  const id = idCardProblem(e.idCard);
  if (id) out.idCard = id;
  else {
    const same = EMPLOYEES.find((x) => x.idCard === e.idCard.replace(/\D/g, "") && x.code !== editing);
    if (same) out.idCard = `เลขบัตรประชาชนนี้มีอยู่แล้ว (${same.code} ${fullName(same)})`;
  }
  if (!departmentOf(e.department)) out.department = "เลือกแผนก";
  if (!e.position.trim()) out.position = "ใส่ตำแหน่ง";
  if (!e.startDate) out.startDate = "ใส่วันเริ่มงาน";
  if (e.payType === "รายเดือน" && !(e.salary > 0)) out.salary = "เงินเดือนต้องมากกว่า 0";
  if (e.payType === "รายวัน" && !(e.dayRate > 0)) out.salary = "ค่าจ้างรายวันต้องมากกว่า 0";
  if (e.pvdRate < 0 || e.pvdRate > 15) out.pvdRate = "อัตราสะสมกองทุนสำรองเลี้ยงชีพ 0–15%";
  if (e.children < 0 || !Number.isInteger(e.children)) out.children = "จำนวนบุตรต้องเป็นจำนวนเต็ม";
  if (!e.bankAccount.trim()) out.bankAccount = "ใส่เลขที่บัญชีสำหรับโอนเงินเดือน";
  return out;
}

const firstError = (e: Record<string, string>) => {
  const v = Object.values(e);
  if (v.length) throw new Error(v[0]);
};

/* ------------------------------------------------------------ actions */

const nextCode = () => `EMP-${String(EMPLOYEES.length + 1).padStart(4, "0")}`;
const move = (m: Movement) => MOVEMENTS.push(m);

export function hireEmployee(input: EmployeeInput): Employee {
  firstError(employeeErrors(input));
  return commit(() => {
    const e: Employee = {
      ...input,
      idCard: input.idCard.replace(/\D/g, ""),
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      position: input.position.trim(),
      code: nextCode(),
      probationEnd: addDays(input.startDate, input.probationDays),
      probationPassed: input.probationDays === 0,
      status: "ทำงานอยู่",
    };
    EMPLOYEES.push(e);
    move({ date: e.startDate, employee: e.code, kind: "รับเข้าทำงาน", from: "", to: `${e.position} · ${payText(e)}`, note: departmentOf(e.department)!.name });
    return e;
  });
}

/** แก้ข้อมูลส่วนตัว ภาษี และบัญชีธนาคาร — เงินเดือน ตำแหน่ง แผนก และวันเริ่มงานเปลี่ยนผ่านความเคลื่อนไหวเท่านั้น */
export function updateEmployee(code: string, input: EmployeeInput): Employee {
  const was = employeeOf(code);
  if (!was) throw new Error(`ไม่พบพนักงาน ${code}`);
  const kept = { department: was.department, position: was.position, startDate: was.startDate, salary: was.salary, dayRate: was.dayRate, payType: was.payType };
  firstError(employeeErrors({ ...input, ...kept }, code));
  return commit(() => {
    Object.assign(was, { ...input, ...kept, idCard: input.idCard.replace(/\D/g, ""), firstName: input.firstName.trim(), lastName: input.lastName.trim() });
    return was;
  });
}

const active = (code: string) => {
  const e = employeeOf(code);
  if (!e) throw new Error(`ไม่พบพนักงาน ${code}`);
  if (e.status === "ลาออก") throw new Error(`${fullName(e)} ลาออกแล้ว`);
  return e;
};

export function passProbation(code: string, date: string): Employee {
  const e = active(code);
  if (e.probationPassed) throw new Error(`${fullName(e)} ผ่านทดลองงานแล้ว`);
  return commit(() => {
    e.probationPassed = true;
    move({ date, employee: code, kind: "ผ่านทดลองงาน", from: "ทดลองงาน", to: e.employmentType, note: "" });
    return e;
  });
}

export function adjustSalary(code: string, date: string, amount: number, note: string): Employee {
  const e = active(code);
  if (!(amount > 0)) throw new Error("ค่าจ้างใหม่ต้องมากกว่า 0");
  const was = e.payType === "รายเดือน" ? e.salary : e.dayRate;
  if (amount === was) throw new Error("ค่าจ้างใหม่เท่ากับค่าจ้างเดิม");
  return commit(() => {
    if (e.payType === "รายเดือน") e.salary = amount;
    else e.dayRate = amount;
    move({ date, employee: code, kind: "ปรับเงินเดือน", from: money(was), to: money(amount), note: note.trim() });
    return e;
  });
}

export function changePosition(code: string, date: string, department: string, position: string, note: string): Employee {
  const e = active(code);
  if (!departmentOf(department)) throw new Error("เลือกแผนก");
  if (!position.trim()) throw new Error("ใส่ตำแหน่ง");
  if (department === e.department && position.trim() === e.position) throw new Error("แผนกและตำแหน่งเหมือนเดิม");
  return commit(() => {
    const from = where(e.department, e.position);
    e.department = department;
    e.position = position.trim();
    move({ date, employee: code, kind: "เปลี่ยนตำแหน่ง", from, to: where(department, e.position), note: note.trim() });
    return e;
  });
}

export function resign(code: string, date: string, reason: string): Employee {
  const e = active(code);
  if (!reason.trim()) throw new Error("ใส่เหตุผลที่ลาออก");
  if (date < e.startDate) throw new Error("วันลาออกต้องไม่ก่อนวันเริ่มงาน");
  return commit(() => {
    e.status = "ลาออก";
    e.endDate = date;
    e.endReason = reason.trim();
    move({ date, employee: code, kind: "ลาออก", from: e.position, to: "พ้นสภาพพนักงาน", note: reason.trim() });
    return e;
  });
}

export function createDepartment(d: Omit<Department, "code">): Department {
  if (!d.name.trim()) throw new Error("ใส่ชื่อแผนก");
  if (DEPARTMENTS.some((x) => x.name === d.name.trim())) throw new Error(`แผนก ${d.name.trim()} มีอยู่แล้ว`);
  if (d.parent && !departmentOf(d.parent)) throw new Error("ไม่พบแผนกที่สังกัด");
  return commit(() => {
    const row = { code: `D-${String(DEPARTMENTS.length + 1).padStart(2, "0")}`, name: d.name.trim(), parent: d.parent, head: d.head };
    DEPARTMENTS.push(row);
    return row;
  });
}

export function updateDepartment(code: string, d: Omit<Department, "code">): Department {
  const row = departmentOf(code);
  if (!row) throw new Error(`ไม่พบแผนก ${code}`);
  if (!d.name.trim()) throw new Error("ใส่ชื่อแผนก");
  if (DEPARTMENTS.some((x) => x.code !== code && x.name === d.name.trim())) throw new Error(`แผนก ${d.name.trim()} มีอยู่แล้ว`);
  if (d.parent === code) throw new Error("แผนกสังกัดตัวเองไม่ได้");
  return commit(() => {
    Object.assign(row, { name: d.name.trim(), parent: d.parent, head: d.head });
    return row;
  });
}

/** ตำแหน่งที่มีคนอยู่ในแผนก */
export const positionsOf = (department: string) => [...new Set(EMPLOYEES.filter((e) => e.department === department && e.status === "ทำงานอยู่").map((e) => e.position))];

/** "2024-03-15" ถึง "2026-09-22" → "2 ปี 6 เดือน 7 วัน" */
export function serviceText(from: string, to: string = TODAY): string {
  const [y1, m1, d1] = from.split("-").map(Number);
  const [y2, m2, d2] = to.split("-").map(Number);
  let years = y2 - y1;
  let months = m2 - m1;
  let days = d2 - d1;
  if (days < 0) {
    months -= 1;
    days += new Date(Date.UTC(y2, m2 - 1, 0)).getUTCDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return [years && `${years} ปี`, months && `${months} เดือน`, `${days} วัน`].filter(Boolean).join(" ");
}

/* ------------------------------------------------------------- import */

export const IMPORT_HEADER = ["คำนำหน้า", "ชื่อ", "นามสกุล", "เลขบัตรประชาชน", "แผนก", "ตำแหน่ง", "วันเริ่มงาน", "ประเภทค่าจ้าง", "เงินเดือนหรือค่าจ้างรายวัน", "ธนาคาร", "เลขที่บัญชี"];

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((x) => x.trim()));
}

/** อ่านไฟล์นำเข้า ตรวจทุกแถว — แถวที่ผ่านพร้อมนำเข้า แถวที่ไม่ผ่านบอกเหตุผล (แถวที่ 1 คือหัวตาราง) */
export function previewImport(text: string): { rows: EmployeeInput[]; errors: { row: number; message: string }[] } {
  const [head, ...body] = parseCsv(text.replace(/^﻿/, ""));
  if (!head) return { rows: [], errors: [{ row: 1, message: "ไฟล์ว่าง" }] };
  const col = (name: string) => head.findIndex((h) => h.trim() === name);
  const missing = IMPORT_HEADER.filter((h) => col(h) < 0);
  if (missing.length) return { rows: [], errors: [{ row: 1, message: `ไม่พบคอลัมน์ ${missing.join(", ")}` }] };
  const rows: EmployeeInput[] = [];
  const errors: { row: number; message: string }[] = [];
  const seen = new Set<string>();
  body.forEach((r, i) => {
    const get = (name: string) => (r[col(name)] ?? "").trim();
    const dept = DEPARTMENTS.find((d) => d.name === get("แผนก"));
    const payType = get("ประเภทค่าจ้าง") as PayType;
    const pay = Number(get("เงินเดือนหรือค่าจ้างรายวัน").replace(/,/g, ""));
    const input: EmployeeInput = {
      prefix: get("คำนำหน้า"), firstName: get("ชื่อ"), lastName: get("นามสกุล"), firstNameEn: "", lastNameEn: "", nickname: "",
      idCard: get("เลขบัตรประชาชน").replace(/\D/g, ""), birthDate: "", phone: "", email: "", address: "",
      department: dept?.code ?? "", position: get("ตำแหน่ง"), startDate: get("วันเริ่มงาน"), probationDays: 119, employmentType: "พนักงานประจำ",
      payType, salary: payType === "รายเดือน" ? pay : 0, dayRate: payType === "รายวัน" ? pay : 0,
      sso: true, pvdRate: 0, taxCondition: "หัก ณ ที่จ่าย", spouse: false, children: 0, otherAllowance: 0,
      bankName: get("ธนาคาร"), bankAccount: get("เลขที่บัญชี"),
    };
    let message: string | undefined;
    if (!dept) message = `ไม่พบแผนก ${get("แผนก")}`;
    else if (payType !== "รายเดือน" && payType !== "รายวัน") message = "ประเภทค่าจ้างต้องเป็น รายเดือน หรือ รายวัน";
    else if (!/^\d{4}-\d{2}-\d{2}$/.test(input.startDate)) message = "วันเริ่มงานต้องเป็น ปปปป-ดด-วว (ค.ศ.)";
    else if (seen.has(input.idCard)) message = `เลขบัตรประชาชน ${input.idCard} ซ้ำกับแถวก่อนหน้าในไฟล์`;
    const idProblem = idCardProblem(input.idCard);
    if (idProblem) message = idProblem;
    message ??= Object.values(employeeErrors(input))[0];
    if (message) errors.push({ row: i + 2, message });
    else {
      seen.add(input.idCard);
      rows.push(input);
    }
  });
  return { rows, errors };
}

export function importEmployees(rows: EmployeeInput[]): Employee[] {
  return rows.map((r) => hireEmployee(r));
}

/* ------------------------------------------------------- sample records */

/** เลขบัตรที่ถูกต้องจาก 12 หลักแรก */
const card = (d12: string) => {
  const sum = [...d12].reduce((n, c, i) => n + Number(c) * (13 - i), 0);
  return d12 + ((11 - (sum % 11)) % 10);
};

function seed() {
  for (const name of ["ผู้บริหาร", "ฝ่ายขาย", "ฝ่ายบัญชีและการเงิน", "ฝ่ายคลังสินค้าและจัดส่ง", "ฝ่ายบุคคลและธุรการ"]) createDepartment({ name, parent: "", head: "" });
  const base: Omit<EmployeeInput, "prefix" | "firstName" | "lastName" | "firstNameEn" | "lastNameEn" | "nickname" | "idCard" | "birthDate" | "department" | "position" | "startDate" | "salary"> = {
    phone: "", email: "", address: "", probationDays: 119, employmentType: "พนักงานประจำ", payType: "รายเดือน", dayRate: 0,
    sso: true, pvdRate: 0, taxCondition: "หัก ณ ที่จ่าย", spouse: false, children: 0, otherAllowance: 0, bankName: "กสิกรไทย", bankAccount: "",
  };
  type Seed = Partial<EmployeeInput> & Pick<EmployeeInput, "prefix" | "firstName" | "lastName" | "firstNameEn" | "lastNameEn" | "nickname" | "birthDate" | "department" | "position" | "startDate" | "salary">;
  const people: (Seed & { id12: string; raise?: [string, number]; left?: [string, string] })[] = [
    { prefix: "นาย", firstName: "วีระ", lastName: "ศักดิ์ดี", firstNameEn: "Weera", lastNameEn: "Sakdee", nickname: "วี", id12: "310150012345", birthDate: "1975-02-11", department: "D-01", position: "กรรมการผู้จัดการ", startDate: "2018-04-02", salary: 85000, spouse: true, children: 2, pvdRate: 5, otherAllowance: 100000 },
    { prefix: "นางสาว", firstName: "พรทิพย์", lastName: "ใจงาม", firstNameEn: "Pornthip", lastNameEn: "Jaingam", nickname: "พร", id12: "110150023456", birthDate: "1986-06-20", department: "D-03", position: "ผู้จัดการฝ่ายบัญชี", startDate: "2019-07-01", salary: 50000, pvdRate: 3, raise: ["2026-01-01", 52000] },
    { prefix: "นาย", firstName: "ธนากร", lastName: "มีทรัพย์", firstNameEn: "Thanakorn", lastNameEn: "Meesap", nickname: "ต้น", id12: "110150034567", birthDate: "1984-09-03", department: "D-02", position: "ผู้จัดการฝ่ายขาย", startDate: "2020-01-06", salary: 48000, spouse: true, children: 1 },
    { prefix: "นางสาว", firstName: "กนกวรรณ", lastName: "สุขใจ", firstNameEn: "Kanokwan", lastNameEn: "Sukjai", nickname: "แพร", id12: "110370045678", birthDate: "1996-12-14", department: "D-02", position: "พนักงานขาย", startDate: "2022-05-02", salary: 21000, raise: ["2026-01-01", 22000] },
    { prefix: "นาย", firstName: "ภาคิน", lastName: "ทองดี", firstNameEn: "Pakin", lastNameEn: "Thongdee", nickname: "บอส", id12: "110370056789", birthDate: "1998-03-27", department: "D-02", position: "พนักงานขาย", startDate: "2023-02-01", salary: 20000 },
    { prefix: "นางสาว", firstName: "ชลธิชา", lastName: "ศรีสวัสดิ์", firstNameEn: "Chonthicha", lastNameEn: "Srisawat", nickname: "ฝน", id12: "110370067890", birthDate: "1993-08-08", department: "D-03", position: "พนักงานบัญชี", startDate: "2021-09-01", salary: 26000 },
    { prefix: "นาง", firstName: "สุนันทา", lastName: "วงศ์ใหญ่", firstNameEn: "Sunanta", lastNameEn: "Wongyai", nickname: "นันท์", id12: "310120078901", birthDate: "1988-01-19", department: "D-05", position: "เจ้าหน้าที่บุคคล", startDate: "2020-11-02", salary: 30000, children: 1 },
    { prefix: "นาย", firstName: "สมพงษ์", lastName: "แก้วกล้า", firstNameEn: "Sompong", lastNameEn: "Kaewkla", nickname: "พงษ์", id12: "350010089012", birthDate: "1982-05-30", department: "D-04", position: "หัวหน้าคลังสินค้า", startDate: "2019-03-01", salary: 28000, spouse: true },
    { prefix: "นาย", firstName: "อนุชา", lastName: "บุญมา", firstNameEn: "Anucha", lastNameEn: "Boonma", nickname: "ชา", id12: "140990090123", birthDate: "2000-10-10", department: "D-04", position: "พนักงานคลัง", startDate: "2024-03-15", salary: 0, payType: "รายวัน", dayRate: 420, bankName: "กรุงไทย" },
    { prefix: "นาย", firstName: "ปิยะ", lastName: "ดวงแก้ว", firstNameEn: "Piya", lastNameEn: "Duangkaew", nickname: "ปิ", id12: "140990001234", birthDate: "1994-07-07", department: "D-04", position: "พนักงานขับรถส่งของ", startDate: "2023-08-01", salary: 0, payType: "รายวัน", dayRate: 450, bankName: "กรุงไทย" },
    { prefix: "นางสาว", firstName: "มณีรัตน์", lastName: "จันทร์เพ็ญ", firstNameEn: "Maneerat", lastNameEn: "Janpen", nickname: "มณี", id12: "110370012340", birthDate: "2002-02-02", department: "D-05", position: "เจ้าหน้าที่ธุรการ", startDate: "2026-08-03", salary: 17000 },
    { prefix: "นาย", firstName: "กิตติพงษ์", lastName: "ประเสริฐ", firstNameEn: "Kittipong", lastNameEn: "Prasert", nickname: "กิต", id12: "110370023451", birthDate: "1995-11-11", department: "D-02", position: "พนักงานขาย", startDate: "2021-01-04", salary: 21000, left: ["2026-07-31", "ได้งานใหม่"] },
    { prefix: "นางสาว", firstName: "อรุณี", lastName: "พรหมมา", firstNameEn: "Arunee", lastNameEn: "Prommma", nickname: "อร", id12: "110370034562", birthDate: "1999-04-04", department: "D-03", position: "เจ้าหน้าที่การเงิน", startDate: "2025-06-02", salary: 23000 },
    { prefix: "นาย", firstName: "ณัฐวุฒิ", lastName: "ใจซื่อ", firstNameEn: "Nattawut", lastNameEn: "Jaisue", nickname: "ณัฐ", id12: "140990012343", birthDate: "2003-06-15", department: "D-04", position: "พนักงานคลัง", startDate: "2026-09-16", salary: 0, payType: "รายวัน", dayRate: 400, bankName: "กรุงไทย" },
  ];
  people.forEach((p, i) => {
    const { id12, raise, left, ...rest } = p;
    const e = hireEmployee({ ...base, ...rest, idCard: card(id12), phone: `08${(i + 1) % 10}-${String(2000 + i * 37).slice(0, 3)}-${String(4100 + i * 53).slice(0, 4)}`, bankAccount: `${String(100 + i)}-${(i % 9) + 1}-${String(10000 + i * 731).slice(0, 5)}-${i % 10}` });
    if (e.probationEnd < TODAY) passProbation(e.code, e.probationEnd);
    if (raise) adjustSalary(e.code, raise[0], raise[1], "ปรับเงินเดือนประจำปี");
    if (left) resign(e.code, left[0], left[1]);
  });
  const heads = ["EMP-0001", "EMP-0003", "EMP-0002", "EMP-0008", "EMP-0007"];
  DEPARTMENTS.forEach((d, i) => updateDepartment(d.code, { name: d.name, parent: i === 0 ? "" : "D-01", head: heads[i] }));
}

seed();
