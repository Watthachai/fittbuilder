import { describe, expect, it } from "vitest";
import {
  DEPARTMENTS, EMPLOYEES, MOVEMENTS, adjustSalary, changePosition, createDepartment, employeeOf, hireEmployee, idCardProblem, importEmployees,
  passProbation, previewImport, resign, serviceText,
} from "../../demo/modules/pe/data";
import type { EmployeeInput } from "../../demo/modules/pe/data";

/**
 * The payroll system's own employee register: hiring, probation, salary changes,
 * moves and leaving each leave a movement behind, and a bulk import checks every
 * row before anything is added.
 */

const input = (over: Partial<EmployeeInput> = {}): EmployeeInput => ({
  prefix: "นางสาว", firstName: "ทดสอบ", lastName: "ระบบเงินเดือน", firstNameEn: "Test", lastNameEn: "Payroll", nickname: "เทส",
  idCard: "1100800123457", birthDate: "1995-04-01", phone: "081-000-0000", email: "", address: "",
  department: "D-02", position: "เจ้าหน้าที่ขาย", startDate: "2026-09-01", probationDays: 119, employmentType: "พนักงานประจำ",
  payType: "รายเดือน", salary: 25000, dayRate: 0, sso: true, pvdRate: 0, taxCondition: "หัก ณ ที่จ่าย",
  spouse: false, children: 0, otherAllowance: 0, bankName: "กสิกรไทย", bankAccount: "123-4-56789-0",
  ...over,
});

describe("the ID card number", () => {
  it("is checked by its last digit", () => {
    // 1-1008-00123-45-7: Σ digit × (13…2) = 147 → (11 − 147 mod 11) mod 10 = 7
    expect(idCardProblem("1100800123457")).toBeNull();
    expect(idCardProblem("1100800123459")).toMatch(/ไม่ถูกต้อง/);
    expect(idCardProblem("12345")).toMatch(/13 หลัก/);
  });
});

describe("hiring", () => {
  it("gives the next code, ends probation after the set days and records the movement", () => {
    const e = hireEmployee(input());
    expect(e.code).toBe(`EMP-${String(EMPLOYEES.length).padStart(4, "0")}`);
    // 1 Sep + 119 days = 29 Dec
    expect(e.probationEnd).toBe("2026-12-29");
    expect(MOVEMENTS.at(-1)).toMatchObject({ employee: e.code, kind: "รับเข้าทำงาน", to: "เจ้าหน้าที่ขาย · 25,000.00" });
  });

  it("refuses a duplicate ID card, a missing name or a pay of zero", () => {
    expect(() => hireEmployee(input())).toThrow(/มีอยู่แล้ว/);
    expect(() => hireEmployee(input({ idCard: "3100500078126", firstName: " " }))).toThrow(/ชื่อ/);
    expect(() => hireEmployee(input({ idCard: "3100500078126", salary: 0 }))).toThrow(/เงินเดือน/);
    expect(() => hireEmployee(input({ idCard: "3100500078126", payType: "รายวัน", dayRate: 0 }))).toThrow(/ค่าจ้างรายวัน/);
  });
});

describe("changes to an employee", () => {
  it("each leave a movement with what it was and what it became", () => {
    const e = EMPLOYEES.find((x) => x.idCard === "1100800123457")!;
    passProbation(e.code, "2026-12-29");
    adjustSalary(e.code, "2027-01-01", 27000, "ปรับประจำปี");
    changePosition(e.code, "2027-01-01", "D-02", "หัวหน้าทีมขาย", "เลื่อนตำแหน่ง");
    const mine = MOVEMENTS.filter((m) => m.employee === e.code).map((m) => [m.kind, m.from, m.to]);
    expect(mine.slice(1)).toEqual([
      ["ผ่านทดลองงาน", "ทดลองงาน", "พนักงานประจำ"],
      ["ปรับเงินเดือน", "25,000.00", "27,000.00"],
      ["เปลี่ยนตำแหน่ง", "ฝ่ายขาย · เจ้าหน้าที่ขาย", "ฝ่ายขาย · หัวหน้าทีมขาย"],
    ]);
    expect(employeeOf(e.code)).toMatchObject({ salary: 27000, position: "หัวหน้าทีมขาย", probationPassed: true });
  });

  it("a resignation ends employment on the date with a reason, once", () => {
    const e = EMPLOYEES.find((x) => x.idCard === "1100800123457")!;
    expect(() => resign(e.code, "2027-02-28", " ")).toThrow(/เหตุผล/);
    resign(e.code, "2027-02-28", "ย้ายไปต่างจังหวัด");
    expect(employeeOf(e.code)).toMatchObject({ status: "ลาออก", endDate: "2027-02-28" });
    expect(() => resign(e.code, "2027-03-01", "ซ้ำ")).toThrow(/ลาออกแล้ว/);
  });
});

describe("service length", () => {
  it("reads in years, months and days", () => {
    expect(serviceText("2024-03-15", "2026-09-22")).toBe("2 ปี 6 เดือน 7 วัน");
  });
});

describe("departments", () => {
  it("refuse a duplicate name", () => {
    expect(() => createDepartment({ name: DEPARTMENTS[0].name, parent: "", head: "" })).toThrow(/มีอยู่แล้ว/);
  });
});

describe("importing employees", () => {
  const csv = [
    "คำนำหน้า,ชื่อ,นามสกุล,เลขบัตรประชาชน,แผนก,ตำแหน่ง,วันเริ่มงาน,ประเภทค่าจ้าง,เงินเดือนหรือค่าจ้างรายวัน,ธนาคาร,เลขที่บัญชี",
    "นาย,นำเข้า,หนึ่ง,1103700012346,ฝ่ายคลังสินค้าและจัดส่ง,พนักงานคลัง,2026-10-01,รายวัน,420,กรุงเทพ,111-1-11111-1",
    "นาง,นำเข้า,สอง,1103700012341,ฝ่ายคลังสินค้าและจัดส่ง,พนักงานคลัง,2026-10-01,รายวัน,420,กรุงเทพ,111-1-11111-2",
    "นาย,นำเข้า,สาม,3101200045673,ไม่มีแผนกนี้,พนักงาน,2026-10-01,รายเดือน,18000,กรุงเทพ,111-1-11111-3",
  ].join("\n");

  it("checks every row and says what is wrong with each one", () => {
    const p = previewImport(csv);
    expect(p.rows).toHaveLength(1);
    expect(p.errors).toEqual([
      { row: 3, message: "เลขบัตรประชาชน 1103700012341 ไม่ถูกต้อง" },
      { row: 4, message: "ไม่พบแผนก ไม่มีแผนกนี้" },
    ]);
  });

  it("adds only the rows that passed", () => {
    const before = EMPLOYEES.length;
    const added = importEmployees(previewImport(csv).rows);
    expect(added).toHaveLength(1);
    expect(EMPLOYEES.length).toBe(before + 1);
    expect(added[0]).toMatchObject({ firstName: "นำเข้า", payType: "รายวัน", dayRate: 420, department: "D-04" });
  });
});
