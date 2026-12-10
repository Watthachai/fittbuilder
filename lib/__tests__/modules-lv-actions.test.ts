import { describe, expect, it } from "vitest";
import { addHoliday, approveLeave, balanceOf, cancelLeave, rejectLeave, removeHoliday, requestLeave, workingDays } from "../../demo/modules/lv/data";

/**
 * Leave counts working days only — Monday to Friday, minus the company's
 * holidays — and a request may not take more than is left of the year,
 * counting requests still waiting for approval.
 */

// EMP-0006 started in 2021: entitled to 6 days' annual leave. EMP-0011 started 3 Aug 2026.
const ask = (over: Partial<Parameters<typeof requestLeave>[0]>) =>
  requestLeave({ employee: "EMP-0006", type: "L03", from: "2026-10-19", to: "2026-10-19", half: false, reason: "ธุระส่วนตัว", ...over });

describe("working days", () => {
  it("skip weekends and the company's holidays", () => {
    // 12–16 Oct 2026, Monday to Friday; 13 Oct is a holiday
    expect(workingDays("2026-10-12", "2026-10-16")).toBe(4);
    // Friday to Monday
    expect(workingDays("2026-10-16", "2026-10-19")).toBe(2);
  });

  it("change when a holiday is added or removed", () => {
    addHoliday({ date: "2026-11-02", name: "วันหยุดพิเศษของบริษัท" });
    expect(workingDays("2026-11-02", "2026-11-06")).toBe(4);
    removeHoliday("2026-11-02");
    expect(workingDays("2026-11-02", "2026-11-06")).toBe(5);
  });
});

describe("a leave request", () => {
  it("is refused beyond what is left of the year, counting requests still waiting", () => {
    const a = ask({ from: "2026-10-12", to: "2026-10-16" }); // 4 days
    approveLeave(a.no);
    expect(balanceOf("EMP-0006", "L03", "2026-10-12")).toMatchObject({ entitled: 6, used: 4, pending: 0, left: 2 });
    expect(() => ask({ from: "2026-10-19", to: "2026-10-21" })).toThrow(/เหลือ 2 วัน/);
    const b = ask({ from: "2026-10-19", to: "2026-10-20" }); // 2 days, waiting
    expect(() => ask({ from: "2026-10-22", to: "2026-10-22" })).toThrow(/เหลือ 0 วัน/);
    rejectLeave(b.no, "ช่วงปิดงบ");
    expect(balanceOf("EMP-0006", "L03", "2026-10-12").left).toBe(2);
  });

  it("is refused for annual leave before twelve months of service", () => {
    expect(() => requestLeave({ employee: "EMP-0011", type: "L03", from: "2026-10-05", to: "2026-10-05", half: false, reason: "" })).toThrow(/ไม่ครบ 12 เดือน/);
  });

  it("may be half a day on a single day only", () => {
    const h = requestLeave({ employee: "EMP-0006", type: "L01", from: "2026-11-09", to: "2026-11-09", half: true, reason: "ไปหาหมอ" });
    expect(h.days).toBe(0.5);
    expect(() => requestLeave({ employee: "EMP-0006", type: "L01", from: "2026-11-10", to: "2026-11-11", half: true, reason: "" })).toThrow(/ครึ่งวัน/);
  });

  it("may not overlap another request, or fall on days off only", () => {
    expect(() => ask({ from: "2026-10-14", to: "2026-10-14", type: "L01" })).toThrow(/ซ้อน/);
    expect(() => ask({ from: "2026-10-17", to: "2026-10-18", type: "L01" })).toThrow(/ไม่มีวันทำงาน/);
  });

  it("gives the days back when an approved request is cancelled", () => {
    const a = ask({ from: "2026-12-01", to: "2026-12-02" });
    approveLeave(a.no);
    expect(balanceOf("EMP-0006", "L03", "2026-12-01").left).toBe(0);
    cancelLeave(a.no, "เลื่อนไปปีหน้า");
    expect(balanceOf("EMP-0006", "L03", "2026-12-01").left).toBe(2);
  });

  it("without pay has no yearly limit", () => {
    const u = requestLeave({ employee: "EMP-0006", type: "L08", from: "2026-11-16", to: "2026-11-27", half: false, reason: "ดูแลครอบครัว" });
    expect(u.days).toBe(10);
    expect(balanceOf("EMP-0006", "L08", "2026-11-16").left).toBeNull();
  });
});
