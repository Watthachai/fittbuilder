import { commit } from "../kit";
import { TODAY, addDays, employeeOf, fullName } from "../pe/data";

/**
 * การลาและวันหยุด — ประเภทการลาพร้อมสิทธิ์ต่อปี ใบลา (รออนุมัติ อนุมัติ ไม่อนุมัติ ยกเลิก)
 * วันลาคงเหลือ และปฏิทินวันหยุดของบริษัท
 *
 * วันลานับเฉพาะวันทำงานของบริษัท (ตั้งได้ในปฏิทินการทำงาน ไม่รวมวันหยุด) และขอลาเกินสิทธิ์ที่เหลือไม่ได้
 * โดยนับใบลาที่ยังรออนุมัติด้วย
 */

export { TODAY };

export type LeaveType = {
  code: string;
  name: string;
  /** สิทธิ์ต่อปี (0 = ไม่จำกัด) */
  daysPerYear: number;
  paid: boolean;
  /** ต้องทำงานครบกี่เดือนจึงใช้ได้ */
  minServiceMonths: number;
  halfDay: boolean;
  active: boolean;
  note: string;
};

export const LEAVE_TYPES: LeaveType[] = [
  { code: "L01", name: "ลาป่วย", daysPerYear: 30, paid: true, minServiceMonths: 0, halfDay: true, active: true, note: "ลาป่วยตั้งแต่ 3 วันทำงานขึ้นไปแนบใบรับรองแพทย์" },
  { code: "L02", name: "ลากิจธุระอันจำเป็น", daysPerYear: 3, paid: true, minServiceMonths: 0, halfDay: true, active: true, note: "" },
  { code: "L03", name: "ลาพักร้อน", daysPerYear: 6, paid: true, minServiceMonths: 12, halfDay: true, active: true, note: "ใช้ได้เมื่อทำงานครบ 1 ปี" },
  { code: "L04", name: "ลาคลอดบุตร", daysPerYear: 98, paid: true, minServiceMonths: 0, halfDay: false, active: true, note: "นายจ้างจ่ายค่าจ้าง 45 วัน ส่วนที่เหลือเบิกประกันสังคม" },
  { code: "L05", name: "ลาบวช", daysPerYear: 15, paid: false, minServiceMonths: 12, halfDay: false, active: true, note: "" },
  { code: "L06", name: "ลาเพื่อรับราชการทหาร", daysPerYear: 60, paid: true, minServiceMonths: 0, halfDay: false, active: true, note: "" },
  { code: "L07", name: "ลาเพื่อทำหมัน", daysPerYear: 0, paid: true, minServiceMonths: 0, halfDay: false, active: true, note: "ตามที่แพทย์กำหนดและออกใบรับรอง" },
  { code: "L08", name: "ลาไม่รับค่าจ้าง", daysPerYear: 0, paid: false, minServiceMonths: 0, halfDay: true, active: true, note: "หักค่าจ้างตามวันที่ลา" },
];

export const typeOf = (code: string) => LEAVE_TYPES.find((t) => t.code === code);

export function saveLeaveType(t: Omit<LeaveType, "code"> & { code?: string }): LeaveType {
  if (!t.name.trim()) throw new Error("ใส่ชื่อประเภทการลา");
  if (t.daysPerYear < 0) throw new Error("สิทธิ์ต่อปีต้องไม่ติดลบ");
  if (t.minServiceMonths < 0) throw new Error("อายุงานขั้นต่ำต้องไม่ติดลบ");
  if (LEAVE_TYPES.some((x) => x.code !== t.code && x.name === t.name.trim())) throw new Error(`ประเภท ${t.name.trim()} มีอยู่แล้ว`);
  return commit(() => {
    const was = t.code ? typeOf(t.code) : undefined;
    if (was) return Object.assign(was, { ...t, code: was.code, name: t.name.trim() });
    const row: LeaveType = { ...t, code: `L${String(LEAVE_TYPES.length + 1).padStart(2, "0")}`, name: t.name.trim() };
    LEAVE_TYPES.push(row);
    return row;
  });
}

/* ------------------------------------------------------------- holidays */

export type Holiday = { date: string; name: string };

export const HOLIDAYS: Holiday[] = [
  { date: "2026-01-01", name: "วันขึ้นปีใหม่" },
  { date: "2026-03-03", name: "วันมาฆบูชา" },
  { date: "2026-04-06", name: "วันจักรี" },
  { date: "2026-04-13", name: "วันสงกรานต์" },
  { date: "2026-04-14", name: "วันสงกรานต์" },
  { date: "2026-04-15", name: "วันสงกรานต์" },
  { date: "2026-05-01", name: "วันแรงงานแห่งชาติ" },
  { date: "2026-05-04", name: "วันฉัตรมงคล" },
  { date: "2026-06-01", name: "ชดเชยวันวิสาขบูชา" },
  { date: "2026-06-03", name: "วันเฉลิมพระชนมพรรษาสมเด็จพระราชินี" },
  { date: "2026-07-28", name: "วันเฉลิมพระชนมพรรษาพระบาทสมเด็จพระเจ้าอยู่หัว" },
  { date: "2026-07-29", name: "วันอาสาฬหบูชา" },
  { date: "2026-08-12", name: "วันแม่แห่งชาติ" },
  { date: "2026-10-13", name: "วันนวมินทรมหาราช" },
  { date: "2026-10-23", name: "วันปิยมหาราช" },
  { date: "2026-12-07", name: "ชดเชยวันพ่อแห่งชาติ" },
  { date: "2026-12-10", name: "วันรัฐธรรมนูญ" },
  { date: "2026-12-31", name: "วันสิ้นปี" },
  { date: "2027-01-01", name: "วันขึ้นปีใหม่" },
];

export const holidayOn = (date: string) => HOLIDAYS.find((h) => h.date === date);

export function addHoliday(h: Holiday): Holiday {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(h.date)) throw new Error("เลือกวันที่");
  if (!h.name.trim()) throw new Error("ใส่ชื่อวันหยุด");
  if (holidayOn(h.date)) throw new Error(`วันที่นี้เป็น${holidayOn(h.date)!.name}อยู่แล้ว`);
  return commit(() => {
    const row = { date: h.date, name: h.name.trim() };
    HOLIDAYS.push(row);
    HOLIDAYS.sort((a, b) => a.date.localeCompare(b.date));
    return row;
  });
}

export function removeHoliday(date: string): void {
  const i = HOLIDAYS.findIndex((h) => h.date === date);
  if (i < 0) throw new Error("ไม่พบวันหยุดนี้");
  commit(() => {
    HOLIDAYS.splice(i, 1);
  });
}

/* ------------------------------------------------------- work calendar */

/** ตั้งค่าปฏิทินการทำงาน: วันเริ่มรอบการลา และวันทำงานของบริษัท (0 = อาทิตย์ … 6 = เสาร์) */
export const WORK_CALENDAR = { yearStartDay: 1, yearStartMonth: 1, workdays: [1, 2, 3, 4, 5] };
const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export function updateWorkCalendar(next: Partial<typeof WORK_CALENDAR>): typeof WORK_CALENDAR {
  const c = { ...WORK_CALENDAR, ...next };
  if (c.workdays.length === 0) throw new Error("เลือกวันทำงานอย่างน้อยหนึ่งวัน");
  // 29 ก.พ. ไม่มีทุกปี รอบการลาจึงเริ่มได้ถึงวันที่ 28
  const last = c.yearStartMonth === 2 ? 28 : MONTH_DAYS[c.yearStartMonth - 1];
  if (!(c.yearStartDay >= 1 && c.yearStartDay <= last)) throw new Error(`เดือนนั้นไม่มีวันที่ ${c.yearStartDay}`);
  return commit(() => Object.assign(WORK_CALENDAR, { ...c, workdays: [...c.workdays].sort() }));
}

/** รอบการลาที่วันนั้นอยู่ */
export function leaveYearOf(date: string): { from: string; to: string } {
  const mmdd = `${String(WORK_CALENDAR.yearStartMonth).padStart(2, "0")}-${String(WORK_CALENDAR.yearStartDay).padStart(2, "0")}`;
  const y = Number(date.slice(0, 4));
  const startYear = date.slice(5) >= mmdd ? y : y - 1;
  const from = `${startYear}-${mmdd}`;
  return { from, to: addDays(`${startYear + 1}-${mmdd}`, -1) };
}

const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
export const isWorkday = (date: string) => WORK_CALENDAR.workdays.includes(weekday(date)) && !holidayOn(date);

/** วันทำงานในช่วง (วันทำงานของบริษัท ไม่รวมวันหยุดบริษัท) */
export function workingDays(from: string, to: string): number {
  let n = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) if (isWorkday(d)) n++;
  return n;
}

/* -------------------------------------------------------------- requests */

export type LeaveStatus = "รออนุมัติ" | "อนุมัติ" | "ไม่อนุมัติ" | "ยกเลิก";
export type LeaveRequest = {
  no: string;
  employee: string;
  type: string;
  from: string;
  to: string;
  half: boolean;
  days: number;
  reason: string;
  status: LeaveStatus;
  createdAt: string;
  decidedAt?: string;
  decisionNote?: string;
};

export const REQUESTS: LeaveRequest[] = [];
export const requestOf = (no: string) => REQUESTS.find((r) => r.no === no);

const counts = (r: LeaveRequest) => r.status === "รออนุมัติ" || r.status === "อนุมัติ";
const monthsBetween = (from: string, to: string) => {
  const [y1, m1, d1] = from.split("-").map(Number);
  const [y2, m2, d2] = to.split("-").map(Number);
  return (y2 - y1) * 12 + (m2 - m1) - (d2 < d1 ? 1 : 0);
};

export type Balance = { entitled: number | null; used: number; pending: number; left: number | null };

/** สิทธิ์ ใช้ไป รออนุมัติ และคงเหลือของปีที่วันนั้นอยู่ (null = ไม่จำกัด) */
export function balanceOf(employee: string, type: string, on: string = TODAY): Balance {
  const t = typeOf(type);
  const e = employeeOf(employee);
  if (!t || !e) throw new Error("ไม่พบพนักงานหรือประเภทการลา");
  const year = leaveYearOf(on);
  const mine = REQUESTS.filter((r) => r.employee === employee && r.type === type && r.from >= year.from && r.from <= year.to);
  const used = mine.filter((r) => r.status === "อนุมัติ").reduce((n, r) => n + r.days, 0);
  const pending = mine.filter((r) => r.status === "รออนุมัติ").reduce((n, r) => n + r.days, 0);
  if (!t.daysPerYear) return { entitled: null, used, pending, left: null };
  const entitled = monthsBetween(e.startDate, on) >= t.minServiceMonths ? t.daysPerYear : 0;
  return { entitled, used, pending, left: Math.max(0, entitled - used - pending) };
}

export function requestLeave(input: { employee: string; type: string; from: string; to: string; half: boolean; reason: string }): LeaveRequest {
  const e = employeeOf(input.employee);
  if (!e || e.status === "ลาออก") throw new Error("เลือกพนักงานที่ยังทำงานอยู่");
  const t = typeOf(input.type);
  if (!t || !t.active) throw new Error("เลือกประเภทการลา");
  if (!input.from || !input.to || input.from > input.to) throw new Error("วันที่เริ่มต้องไม่หลังวันที่สิ้นสุด");
  if (input.from < e.startDate) throw new Error("ลาก่อนวันเริ่มงานไม่ได้");
  if (input.half && (input.from !== input.to || !t.halfDay)) throw new Error(t.halfDay ? "ลาครึ่งวันได้เฉพาะวันเดียว" : `${t.name}ลาครึ่งวันไม่ได้`);
  if (t.minServiceMonths && monthsBetween(e.startDate, input.from) < t.minServiceMonths) throw new Error(`ทำงานยังไม่ครบ ${t.minServiceMonths} เดือน ใช้${t.name}ไม่ได้`);
  const clash = REQUESTS.find((r) => r.employee === e.code && counts(r) && r.from <= input.to && input.from <= r.to);
  if (clash) throw new Error(`ซ้อนกับใบลา ${clash.no} (${typeOf(clash.type)?.name})`);
  const days = input.half ? 0.5 : workingDays(input.from, input.to);
  if (!days) throw new Error("ช่วงที่เลือกไม่มีวันทำงาน");
  const b = balanceOf(e.code, t.code, input.from);
  if (b.left !== null && days > b.left) throw new Error(`เกินวันลาคงเหลือ: ${t.name}เหลือ ${b.left} วัน (ขอ ${days} วัน)`);
  return commit(() => {
    const r: LeaveRequest = {
      no: `LV-${String(REQUESTS.length + 1).padStart(4, "0")}`,
      employee: e.code,
      type: t.code,
      from: input.from,
      to: input.to,
      half: input.half,
      days,
      reason: input.reason.trim(),
      status: "รออนุมัติ",
      createdAt: TODAY,
    };
    REQUESTS.push(r);
    return r;
  });
}

const decide = (no: string, status: LeaveStatus, note: string, allowed: LeaveStatus[]) => {
  const r = requestOf(no);
  if (!r) throw new Error(`ไม่พบใบลา ${no}`);
  if (!allowed.includes(r.status)) throw new Error(`ใบลา ${no} ${r.status}แล้ว`);
  return commit(() => {
    r.status = status;
    r.decidedAt = TODAY;
    r.decisionNote = note.trim();
    return r;
  });
};

export const approveLeave = (no: string) => decide(no, "อนุมัติ", "", ["รออนุมัติ"]);

export function rejectLeave(no: string, note: string): LeaveRequest {
  if (!note.trim()) throw new Error("ใส่เหตุผลที่ไม่อนุมัติ");
  return decide(no, "ไม่อนุมัติ", note, ["รออนุมัติ"]);
}

export function cancelLeave(no: string, note: string): LeaveRequest {
  if (!note.trim()) throw new Error("ใส่เหตุผลที่ยกเลิก");
  return decide(no, "ยกเลิก", note, ["รออนุมัติ", "อนุมัติ"]);
}

/** ใบลาของพนักงานคนหนึ่งหรือทั้งหมด เรียงใหม่ก่อน */
export const requestsOf = (employee?: string) => REQUESTS.filter((r) => !employee || r.employee === employee).sort((a, b) => b.from.localeCompare(a.from));

export const requestText = (r: LeaveRequest) => `${fullName(employeeOf(r.employee)!)} · ${typeOf(r.type)?.name} ${r.days} วัน`;

/* ------------------------------------------------------- sample records */

function seed() {
  const take = (employee: string, type: string, from: string, to: string, status: LeaveStatus, reason: string, half = false) => {
    const r = requestLeave({ employee, type, from, to, half, reason });
    if (status === "อนุมัติ") approveLeave(r.no);
    if (status === "ไม่อนุมัติ") rejectLeave(r.no, "ช่วงนี้งานเร่ง ขอเลื่อนเป็นสัปดาห์ถัดไป");
  };
  take("EMP-0007", "L03", "2026-07-20", "2026-07-24", "อนุมัติ", "เที่ยวกับครอบครัว");
  take("EMP-0004", "L01", "2026-08-17", "2026-08-17", "อนุมัติ", "ไข้หวัด");
  take("EMP-0005", "L02", "2026-09-08", "2026-09-08", "อนุมัติ", "ติดต่อราชการ");
  take("EMP-0011", "L01", "2026-09-03", "2026-09-03", "อนุมัติ", "ไปหาหมอฟัน", true);
  take("EMP-0009", "L01", "2026-09-14", "2026-09-14", "อนุมัติ", "ปวดหลัง");
  take("EMP-0013", "L08", "2026-09-11", "2026-09-11", "อนุมัติ", "กลับบ้านต่างจังหวัด");
  take("EMP-0008", "L03", "2026-09-07", "2026-09-07", "ไม่อนุมัติ", "พาลูกไปสอบ");
  take("EMP-0003", "L03", "2026-09-28", "2026-09-30", "รออนุมัติ", "พักผ่อน");
  take("EMP-0002", "L03", "2026-10-26", "2026-10-30", "รออนุมัติ", "เดินทางต่างประเทศ");
  take("EMP-0010", "L02", "2026-09-24", "2026-09-24", "รออนุมัติ", "ทำใบขับขี่");
}

seed();
