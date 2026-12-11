import { describe, expect, it } from "vitest";
import {
  LINE_RECEIVED_REPLY, RECEIPTS, SAMPLES, approveClaim, claimOf, draftFromReceipt, journalOf, lineChat, receiptOf, suggestCategory,
} from "../../demo/modules/ex/data";
import type { Reading } from "../../demo/modules/ex/data";

/**
 * Three things the first customer project asked for and the module now does
 * for everyone: the expense category chosen from what the receipt says, the
 * journal entry an approved claim books, and the company LINE answering a
 * receipt photo with one line.
 */

describe("the category a receipt suggests", () => {
  it.each([
    ["RC-0001", "ค่าอาหารและรับรอง"], // ร้านอาหาร · อาหารรับรองลูกค้า
    ["RC-0002", "ค่าเดินทาง"], // น้ำมันเบนซิน
    ["RC-0003", "ค่าอุปกรณ์สำนักงาน"], // เทปกาว · คัตเตอร์
    ["RC-0004", "ค่าบริการและซอฟต์แวร์"], // ค่าบริการระบบติดตามรถ — "รถ" alone is not travel
    ["RC-0005", "ค่าอาหารและรับรอง"], // กาแฟเย็น
    ["RC-0006", "ค่าอุปกรณ์สำนักงาน"], // ถ่ายเอกสาร · เข้าเล่ม
    ["RC-0007", "ค่าบริการและซอฟต์แวร์"], // ค่าส่งเอกสารด่วน
    ["RC-0008", "ค่าเดินทาง"], // ค่าทางด่วนและที่จอดรถ
  ])("%s is %s", (no, category) => {
    expect(suggestCategory(receiptOf(no).reading)).toBe(category);
  });

  it("reads the sample receipts, the faded one from its item alone", () => {
    expect(suggestCategory(SAMPLES["tax-invoice"].reading)).toBe("ค่าอุปกรณ์สำนักงาน");
    expect(suggestCategory(SAMPLES.rounding.reading)).toBe("ค่าอุปกรณ์สำนักงาน");
    expect(suggestCategory(SAMPLES.faded.reading)).toBe("ค่าเดินทาง");
  });

  it("leaves the choice to the person when the receipt says nothing it knows", () => {
    const unknown: Reading = {
      origin: "AI", merchant: "บริษัท เอบีซี จำกัด", receiptNo: "1", date: "2026-09-20", totalSatang: 10000,
      items: [{ name: "สินค้าตามใบสั่ง", qty: 1, unitSatang: 10000, amountSatang: 10000 }], extra: [], needsReview: [],
    };
    expect(suggestCategory(unknown)).toBe("");
    expect(suggestCategory(undefined)).toBe("");
  });

  it("fills the draft made from the receipt", () => {
    expect(draftFromReceipt(receiptOf("RC-0005"), 1).category).toBe("ค่าอาหารและรับรอง");
  });
});

describe("the journal entry of an approved claim", () => {
  it("debits the category's expense account and credits what the company owes the claimant", () => {
    // EXP-2609-0001: สมชาย รักดี, ค่าอาหารและรับรอง 2,450.00, approved 2026-09-16 10:05
    expect(journalOf(claimOf("EXP-2609-0001"))).toEqual({
      voucherNo: "JV-2609-0001",
      date: "2026-09-16",
      memo: "เบิกค่าใช้จ่าย EXP-2609-0001 · สมชาย รักดี · เลี้ยงรับรองลูกค้าหลังประชุมเสนอราคา",
      lines: [
        { code: "5312", name: "ค่ารับรอง", party: "", debitSatang: 245000, creditSatang: 0 },
        { code: "2130", name: "ค่าใช้จ่ายค้างจ่าย", party: "สมชาย รักดี", debitSatang: 0, creditSatang: 245000 },
      ],
    });
  });

  it("books each category to its own account", () => {
    expect(journalOf(claimOf("EXP-2609-0004")).lines[0]).toMatchObject({ code: "5314", name: "ค่าบริการและค่าซอฟต์แวร์" });
    expect(journalOf(claimOf("EXP-2608-0012")).lines[0]).toMatchObject({ code: "5311", name: "ค่าพาหนะและเดินทาง" });
  });

  it("balances", () => {
    for (const no of ["EXP-2609-0001", "EXP-2609-0004", "EXP-2608-0012"]) {
      const { lines } = journalOf(claimOf(no));
      const debit = lines.reduce((s, l) => s + l.debitSatang, 0);
      const credit = lines.reduce((s, l) => s + l.creditSatang, 0);
      expect(debit).toBe(credit);
      expect(debit).toBe(claimOf(no).totalSatang);
    }
  });

  it("exists only once the claim is approved", () => {
    expect(() => journalOf(claimOf("EXP-2609-0002"))).toThrow("ลงบัญชีได้เฉพาะใบเบิกที่อนุมัติแล้ว");
    approveClaim("EXP-2609-0002");
    expect(journalOf(claimOf("EXP-2609-0002")).lines[0]).toMatchObject({ code: "5311", debitSatang: 120000 });
  });
});

describe("a receipt photo sent to the company LINE", () => {
  it("is answered with one line once it is in the employee's inbox", () => {
    const before = RECEIPTS.length;
    const chat = lineChat(1, "rounding");
    expect(LINE_RECEIVED_REPLY).toBe("ได้รับข้อมูลใบเสร็จแล้ว");
    expect(chat.reply).toBe(LINE_RECEIVED_REPLY);
    expect(chat.receipt).toMatchObject({ channel: "LINE", ownerId: 1, status: "รอสร้างใบเบิก" });
    expect(RECEIPTS.length).toBe(before + 1);
  });

  it("from an account not linked yet, is answered with what to do and kept nowhere", () => {
    const before = RECEIPTS.length;
    const chat = lineChat(3, "rounding");
    expect(chat.receipt).toBeUndefined();
    expect(chat.reply).toBe("ณัฐพล ทองดี ยังไม่ได้เชื่อมบัญชี LINE — เชื่อมบัญชี LINE ก่อนแล้วส่งใบเสร็จใหม่");
    expect(RECEIPTS.length).toBe(before);
  });
});
