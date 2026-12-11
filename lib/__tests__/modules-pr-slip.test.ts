import { describe, expect, it } from "vitest";
import { hireEmployee } from "../../demo/modules/pe/data";
import { SETTINGS, SLIP_SETTINGS, approveRun, createRun, maskAccount, updateSettings, updateSlipSettings, ytdOf } from "../../demo/modules/pr/data";

/**
 * The payslip as the source product lets a business set it up — paper size,
 * language, logo, which employee details show, how much of the bank account
 * shows, the payer's signature — and the year-to-date column it prints:
 * income, tax and social security from January up to this run.
 */

const card = (d12: string) => d12 + ((11 - ([...d12].reduce((n, c, i) => n + Number(c) * (13 - i), 0) % 11)) % 10);
const P = hireEmployee({
  prefix: "นาย", firstName: "สลิป", lastName: "ทดสอบ", firstNameEn: "", lastNameEn: "", nickname: "",
  idCard: card("190900012345"), birthDate: "1990-01-01", phone: "", email: "", address: "",
  department: "D-03", position: "ทดสอบ", startDate: "2026-01-01", probationDays: 0, employmentType: "พนักงานประจำ",
  payType: "รายเดือน", salary: 30000, dayRate: 0, sso: true, pvdRate: 0, taxCondition: "หัก ณ ที่จ่าย",
  spouse: false, children: 0, otherAllowance: 0, bankName: "กสิกรไทย", bankAccount: "123-4-56789-0",
});

describe("the bank account on the slip", () => {
  it("shows in full, only its last four digits, or not at all", () => {
    expect(maskAccount("123-4-56789-0", "แสดงเต็ม")).toBe("123-4-56789-0");
    expect(maskAccount("123-4-56789-0", "แสดงบางส่วน")).toBe("xxx-x-xx789-0");
    expect(maskAccount("123-4-56789-0", "ไม่แสดง")).toBe("");
  });
});

describe("the year-to-date column", () => {
  it("adds this run to the approved runs of the same year, and starts again in January", () => {
    const oct = createRun({ kind: "รายเดือน", month: "2026-10", payDate: "2026-10-25" });
    approveRun(oct.id);
    const nov = createRun({ kind: "รายเดือน", month: "2026-11", payDate: "2026-11-25" });
    // two months of 30,000: tax 164.58 and SSO 875 a month
    expect(ytdOf(nov.id, P.code)).toMatchObject({ income: 60000, tax: 329.16, sso: 1750 });
    const jan = createRun({ kind: "รายเดือน", month: "2027-01", payDate: "2027-01-25" });
    expect(ytdOf(jan.id, P.code)).toMatchObject({ income: 30000, sso: 875 });
  });
});

describe("slip settings", () => {
  it("need the payer's name when the slip carries a signature", () => {
    expect(() => updateSlipSettings({ signature: true, signerName: " " })).toThrow("ใส่ชื่อผู้จ่ายเงินที่ลงนาม");
    updateSlipSettings({ size: "A5", language: "อังกฤษ", bankAccount: "แสดงบางส่วน" });
    expect(SLIP_SETTINGS).toMatchObject({ size: "A5", language: "อังกฤษ", bankAccount: "แสดงบางส่วน" });
  });
});

describe("the workmen's compensation fund", () => {
  it("keeps its office, business code and a rate between 0.1% and 3%", () => {
    expect(() => updateSettings({ wcRate: 5 })).toThrow("อัตราเงินสมทบกองทุนเงินทดแทน 0.1–3%");
    updateSettings({ wcRate: 0.2, wcCode: "1000123456" });
    expect(SETTINGS).toMatchObject({ wcRate: 0.2, wcCode: "1000123456" });
  });
});
