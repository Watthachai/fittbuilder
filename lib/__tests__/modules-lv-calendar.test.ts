import { describe, expect, it } from "vitest";
import { approveLeave, balanceOf, leaveYearOf, requestLeave, updateWorkCalendar, workingDays } from "../../demo/modules/lv/data";

/**
 * The source product's "ตั้งค่าปฏิทินการทำงาน": the day the leave year starts
 * and the company's working days. Leave balances count within the leave year,
 * and only the working days set here count as days of leave.
 */

describe("the leave year", () => {
  it("runs January to December until another start is set", () => {
    expect(leaveYearOf("2026-09-22")).toEqual({ from: "2026-01-01", to: "2026-12-31" });
  });

  it("can start on any day — 1 April makes 31 March the last day of the year before", () => {
    updateWorkCalendar({ yearStartDay: 1, yearStartMonth: 4 });
    expect(leaveYearOf("2026-03-31")).toEqual({ from: "2025-04-01", to: "2026-03-31" });
    expect(leaveYearOf("2026-04-01")).toEqual({ from: "2026-04-01", to: "2027-03-31" });
  });

  it("is what a balance counts in: leave taken in March belongs to the year before April", () => {
    // EMP-0006 started in 2021: 6 days' annual leave a year
    const march = requestLeave({ employee: "EMP-0006", type: "L03", from: "2027-03-01", to: "2027-03-02", half: false, reason: "ธุระ" });
    approveLeave(march.no);
    expect(balanceOf("EMP-0006", "L03", "2027-03-15")).toMatchObject({ used: 2, left: 4 });
    expect(balanceOf("EMP-0006", "L03", "2027-04-15")).toMatchObject({ used: 0, left: 6 });
    updateWorkCalendar({ yearStartDay: 1, yearStartMonth: 1 });
  });

  it("refuses a start day the month does not have", () => {
    expect(() => updateWorkCalendar({ yearStartDay: 30, yearStartMonth: 2 })).toThrow("เดือนนั้นไม่มีวันที่ 30");
  });
});

describe("the company's working days", () => {
  it("decide which days count — a six-day week counts Saturday", () => {
    // 5–10 Oct 2026 is Monday to Saturday, no holiday
    expect(workingDays("2026-10-05", "2026-10-10")).toBe(5);
    updateWorkCalendar({ workdays: [1, 2, 3, 4, 5, 6] });
    expect(workingDays("2026-10-05", "2026-10-10")).toBe(6);
    updateWorkCalendar({ workdays: [1, 2, 3, 4, 5] });
  });

  it("must include at least one day", () => {
    expect(() => updateWorkCalendar({ workdays: [] })).toThrow("เลือกวันทำงานอย่างน้อยหนึ่งวัน");
  });
});
