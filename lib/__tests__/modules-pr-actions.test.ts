import { describe, expect, it } from "vitest";
import { adjustSalary, hireEmployee } from "../../demo/modules/pe/data";
import type { EmployeeInput } from "../../demo/modules/pe/data";
import {
  ITEMS, RUNS, annualTax, approveRun, bankFile, cert50, createRun, deleteRun, payRun, pnd1, runOf, setDays, setItem, slipOf, slipsOf, sso110, ssoOf, unapproveRun,
} from "../../demo/modules/pr/data";

/**
 * Payroll calculates Thai social security and withholding tax for real. Every
 * figure below is worked by hand from the 2026 rules:
 * - SSO 5% of the wage held between 1,650 and 17,500 (875 at most), whole baht;
 * - withholding by annualising: expenses 50% up to 100,000, personal 60,000,
 *   SSO paid, then 0/5/10/15/20/25/30/35% bands at 150k/300k/500k/750k/1M/2M/5M;
 * - a bonus is taxed as the difference it makes to the year's tax, all in its month.
 */

const card = (d12: string) => d12 + ((11 - ([...d12].reduce((n, c, i) => n + Number(c) * (13 - i), 0) % 11)) % 10);

const person = (n: number, over: Partial<EmployeeInput>) =>
  hireEmployee({
    prefix: "นาย", firstName: `ทดสอบ${n}`, lastName: "เงินเดือน", firstNameEn: "", lastNameEn: "", nickname: "",
    idCard: card(`19${String(n).padStart(2, "0")}00012345`.slice(0, 12)), birthDate: "1990-01-01", phone: "", email: "", address: "",
    department: "D-03", position: "ทดสอบ", startDate: "2026-01-01", probationDays: 0, employmentType: "พนักงานประจำ",
    payType: "รายเดือน", salary: 30000, dayRate: 0, sso: true, pvdRate: 0, taxCondition: "หัก ณ ที่จ่าย",
    spouse: false, children: 0, otherAllowance: 0, bankName: "กสิกรไทย", bankAccount: `900-0-0000${n}-0`,
    ...over,
  });

const A = person(1, { salary: 30000 });
const B = person(2, { salary: 50000 });
const BONUS = person(3, { salary: 50000 });
const GROSSUP = person(4, { salary: 30000, taxCondition: "ออกให้ตลอดไป" });
const ABSENT = person(5, { salary: 30000 });
const DAILY = person(6, { payType: "รายวัน", salary: 0, dayRate: 420 });
const JOINER = person(7, { salary: 31000, startDate: "2026-10-16" });

describe("social security", () => {
  it("is 5% of the wage held between 1,650 and 17,500, rounded to the baht", () => {
    expect(ssoOf(30000)).toBe(875);
    expect(ssoOf(17500)).toBe(875);
    expect(ssoOf(16999)).toBe(850); // 849.95
    expect(ssoOf(10000)).toBe(500);
    expect(ssoOf(1000)).toBe(83); // floor 1,650 × 5% = 82.50
  });
});

describe("the tax bands", () => {
  it("apply 0% to 150,000 then 5, 10, 15 … on each slice", () => {
    expect(annualTax(150000)).toBe(0);
    expect(annualTax(189500)).toBe(1975);
    expect(annualTax(429500)).toBe(20450);
    expect(annualTax(529500)).toBe(31925);
  });
});

const run = createRun({ kind: "รายเดือน", month: "2026-10", payDate: "2026-10-25" });

describe("a monthly run", () => {
  it("withholds by annualising the month", () => {
    // 360,000 − 100,000 − 60,000 − 10,500 = 189,500 → 1,975 a year → 164.58
    expect(slipOf(run.id, A.code)).toMatchObject({ base: 30000, gross: 30000, sso: 875, ssoEmployer: 875, tax: 164.58, net: 28960.42 });
    // 600,000 − 100,000 − 60,000 − 10,500 = 429,500 → 20,450 → 1,704.17
    expect(slipOf(run.id, B.code)).toMatchObject({ tax: 1704.17, net: 47420.83 });
  });

  it("taxes a bonus by the difference it makes to the year", () => {
    setItem(run.id, BONUS.code, "A017", 100000);
    // 429,500 + 100,000 = 529,500 → 31,925; 31,925 − 20,450 = 11,475 → 1,704.17 + 11,475
    expect(slipOf(run.id, BONUS.code)).toMatchObject({ gross: 150000, sso: 875, tax: 13179.17 });
  });

  it("grosses up the tax the company pays for the employee, without taking it from pay", () => {
    // T = tax of (30,000 + T): 1,975 ÷ 12 ÷ 0.95 = 173.25 — income on the 50 ทวิ is 30,173.25
    expect(slipOf(run.id, GROSSUP.code)).toMatchObject({ tax: 173.25, taxByEmployer: true, taxable: 30173.25, net: 29125 });
  });

  it("lets an absence lower both the taxable pay and the pay", () => {
    setItem(run.id, ABSENT.code, "D001", 1000);
    // 348,000 − 100,000 − 60,000 − 10,500 = 177,500 → 1,375 → 114.58
    expect(slipOf(run.id, ABSENT.code)).toMatchObject({ gross: 29000, sso: 875, tax: 114.58, net: 28010.42 });
  });

  it("pays a joiner for the days employed", () => {
    // started 16 Oct: 16 of 31 days × 31,000 = 16,000; SSO 800
    expect(slipOf(run.id, JOINER.code)).toMatchObject({ days: 16, base: 16000, sso: 800 });
  });

  it("is one per month and pay type", () => {
    expect(() => createRun({ kind: "รายเดือน", month: "2026-10", payDate: "2026-10-25" })).toThrow(/มีแล้ว/);
  });
});

describe("a daily run", () => {
  it("pays the day rate for the days worked", () => {
    const d = createRun({ kind: "รายวัน", month: "2026-10", payDate: "2026-10-31" });
    // October 2026 has 27 days Monday to Saturday
    expect(slipOf(d.id, DAILY.code)).toMatchObject({ days: 27, base: 11340 });
    setDays(d.id, DAILY.code, 22);
    // 420 × 22 = 9,240; SSO 462; under the tax threshold
    expect(slipOf(d.id, DAILY.code)).toMatchObject({ base: 9240, sso: 462, tax: 0, net: 8778 });
    deleteRun(d.id);
    expect(runOf(d.id)).toBeUndefined();
  });
});

describe("a daily-paid person who did not work in the month", () => {
  it("pays no SSO and no tax, can be approved, and is left off the slips, the bank file and the forms", () => {
    const d = createRun({ kind: "รายวัน", month: "2026-11", payDate: "2026-11-30" });
    setDays(d.id, DAILY.code, 0);
    expect(slipOf(d.id, DAILY.code)).toMatchObject({ base: 0, sso: 0, ssoEmployer: 0, tax: 0, net: 0 });
    approveRun(d.id);
    expect(slipsOf(d.id).some((s) => s.employee === DAILY.code)).toBe(false);
    expect(bankFile(d.id).some((b) => b.employee === DAILY.code)).toBe(false);
    expect(sso110("2026-11").some((r) => r.employee === DAILY.code)).toBe(false);
    expect(pnd1("2026-11").some((r) => r.employee === DAILY.code)).toBe(false);
  });
});

describe("approving and paying a run", () => {
  it("locks its figures, and a paid run cannot be reopened", () => {
    approveRun(run.id);
    expect(() => setItem(run.id, A.code, "A006", 500)).toThrow(/อนุมัติแล้ว/);
    unapproveRun(run.id);
    setItem(run.id, A.code, "A006", 500);
    approveRun(run.id);
    payRun(run.id, "2026-10-25");
    expect(runOf(run.id)?.status).toBe("ชำระเงินแล้ว");
    expect(() => unapproveRun(run.id)).toThrow(/ชำระเงินแล้ว/);
    expect(() => deleteRun(run.id)).toThrow();
  });

  it("keeps the paid slip as it was when the salary later changes", () => {
    adjustSalary(A.code, "2026-11-01", 33000, "ปรับเงินเดือน");
    expect(slipOf(run.id, A.code)).toMatchObject({ base: 30000, gross: 30500 });
  });
});

describe("the next month's run", () => {
  it("carries the recurring items forward and leaves the one-off ones behind", () => {
    // ค่าตำแหน่ง and กยศ. repeat every month; เบี้ยขยัน is earned month by month, so it starts again empty
    const oct = createRun({ kind: "รายเดือน", month: "2026-12", payDate: "2026-12-25" });
    setItem(oct.id, A.code, "A007", 3000);
    setItem(oct.id, A.code, "A006", 500);
    setItem(oct.id, A.code, "D006", 1200);
    const next = createRun({ kind: "รายเดือน", month: "2027-01", payDate: "2027-01-25" });
    expect(runOf(next.id)!.lines.find((l) => l.employee === A.code)!.items).toEqual([
      { code: "A007", amount: 3000 },
      { code: "D006", amount: 1200 },
    ]);
  });

  it("says plainly that the month already has a run", () => {
    expect(() => createRun({ kind: "รายเดือน", month: "2026-12", payDate: "2026-12-25" })).toThrow("รอบเงินเดือน ธันวาคม 2569 มีแล้ว");
  });
});

describe("the monthly and yearly forms", () => {
  it("ภ.ง.ด.1 lists the month's income and tax per person", () => {
    const rows = pnd1("2026-10");
    expect(rows.find((r) => r.employee === GROSSUP.code)).toMatchObject({ income: 30173.25, tax: 173.25 });
    expect(rows.find((r) => r.employee === A.code)).toMatchObject({ income: 30500 });
  });

  it("สปส.1-10 reports the wage used and both contributions", () => {
    expect(sso110("2026-10").find((r) => r.employee === A.code)).toMatchObject({ wage: 17500, employee: A.code, contribution: 875, employer: 875 });
  });

  it("50 ทวิ adds up the year for one person", () => {
    expect(cert50("2026", A.code)).toMatchObject({ income: 30500, sso: 875 });
  });

  it("the item master holds 26 additions and 13 deductions", () => {
    expect(ITEMS.filter((i) => i.kind === "เงินได้")).toHaveLength(26);
    expect(ITEMS.filter((i) => i.kind === "รายการหัก")).toHaveLength(13);
    expect(RUNS.length).toBeGreaterThan(0);
  });
});
