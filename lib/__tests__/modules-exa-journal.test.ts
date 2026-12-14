import { describe, expect, it } from "vitest";
import { approveClaim } from "../../demo/modules/ex/data";
import { journalBook } from "../../demo/modules/exa/data";

/**
 * The journal on accounting's side: every approved claim's entry, debit and
 * credit, where accounting looks — not only on the claimant's own claim.
 * A customer project had to add it by hand ("ใน template ไม่แสดงรายการ
 * debit/credit"). Seeded approvals: EXP-2609-0001 on 2026-09-16 10:05,
 * EXP-2609-0004 on 2026-09-08 14:20, EXP-2608-0012 on 2026-08-28 09:12.
 */

describe("the journal accounting reads", () => {
  it("has an entry for each approved claim, the newest approval first", () => {
    expect(journalBook().map((e) => e.voucherNo)).toEqual(["JV-2609-0001", "JV-2609-0004", "JV-2608-0012"]);
  });

  it("shows each entry's debit and credit lines", () => {
    expect(journalBook()[0].lines).toEqual([
      { code: "5312", name: "ค่ารับรอง", party: "", debitSatang: 245000, creditSatang: 0 },
      { code: "2130", name: "ค่าใช้จ่ายค้างจ่าย", party: "สมชาย รักดี", debitSatang: 0, creditSatang: 245000 },
    ]);
  });

  it("takes in a claim as soon as it is approved, at the top", () => {
    approveClaim("EXP-2609-0002");
    expect(journalBook().map((e) => e.voucherNo)).toEqual(["JV-2609-0002", "JV-2609-0001", "JV-2609-0004", "JV-2608-0012"]);
  });
});
