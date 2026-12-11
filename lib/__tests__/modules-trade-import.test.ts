import { describe, expect, it } from "vitest";
import { CONTACT_FIELDS, contactOf, guessMapping, importContacts, onHand, parseCsv, previewContacts, productOf } from "../../demo/modules/sl/data";
import { PRODUCT_FIELDS, importProducts, previewProducts } from "../../demo/modules/iv/data";

/**
 * Bringing contacts and products in from a spreadsheet, the way the source
 * product does it: upload a file, match its columns to the fields, check every
 * row, import the rows that pass. Rows are numbered as the spreadsheet numbers
 * them — the header is row 1 — so a person can find the row that failed.
 */

describe("reading a CSV saved from Excel", () => {
  it("keeps quoted commas and line breaks, and drops the byte-order mark and blank lines", () => {
    expect(parseCsv('﻿ชื่อ,ที่อยู่\r\n"บจก. เอ, บี","1 ถนนหนึ่ง\nแขวงสอง"\r\n\r\nร้านซี,""')).toEqual([
      ["ชื่อ", "ที่อยู่"],
      ["บจก. เอ, บี", "1 ถนนหนึ่ง\nแขวงสอง"],
      ["ร้านซี", ""],
    ]);
  });
});

describe("matching the file's columns to the fields", () => {
  it("finds each field by its name, ignoring spaces and case, and leaves the rest unmatched", () => {
    const map = guessMapping(["ชื่อ", " ประเภทผู้ติดต่อ ", "Tax ID", "อื่นๆ"], CONTACT_FIELDS);
    expect(map.name).toBe(0);
    expect(map.kind).toBe(1);
    expect(map.taxId).toBe(2);
    expect(map.phone).toBe(-1);
  });
});

const HEAD = ["ประเภทผู้ติดต่อ", "นิติบุคคลหรือบุคคลธรรมดา", "ชื่อ", "เลขประจำตัวผู้เสียภาษี", "สำนักงานใหญ่หรือสาขา", "ที่อยู่", "เครดิต (วัน)"];

describe("importing contacts", () => {
  const rows = [
    HEAD,
    ["ลูกค้า", "นิติบุคคล", "บจก. นำเข้าหนึ่ง", "0105561012346", "สำนักงานใหญ่", "1 ถนนนำเข้า", "30"],
    ["ผู้จำหน่าย", "บุคคลธรรมดา", "นายนำเข้า สอง", "", "", "", ""],
    ["ลูกค้า", "นิติบุคคล", "", "0105561012346", "", "", ""],
    ["คู่ค้า", "นิติบุคคล", "บจก. ประเภทผิด", "0105561012346", "", "", ""],
    ["ลูกค้า", "นิติบุคคล", "บจก. เลขผิด", "0105561012345", "", "", ""],
    ["ลูกค้า", "นิติบุคคล", "บจก. เครดิตผิด", "0105561012346", "", "", "สามสิบ"],
  ];
  const preview = previewContacts(rows, guessMapping(HEAD, CONTACT_FIELDS));

  it("passes good rows with a fresh code and says why each bad row fails", () => {
    expect(preview.ready.map((c) => [c.name, c.kind, c.creditDays])).toEqual([
      ["บจก. นำเข้าหนึ่ง", "ลูกค้า", 30],
      ["นายนำเข้า สอง", "ผู้จำหน่าย", 0],
    ]);
    expect(preview.ready[0].code).toMatch(/^C-\d{3}$/);
    expect(preview.ready[1].code).toMatch(/^V-\d{3}$/);
    expect(preview.problems).toEqual([
      { row: 4, message: "ใส่ชื่อผู้ติดต่อ" },
      { row: 5, message: "ประเภทผู้ติดต่อต้องเป็น ลูกค้า ผู้จำหน่าย หรือ ลูกค้าและผู้จำหน่าย" },
      { row: 6, message: "เลขประจำตัวผู้เสียภาษีไม่ถูกต้อง (หลักตรวจสอบไม่ตรง)" },
      { row: 7, message: "เครดิต (วัน) ต้องเป็นตัวเลข" },
    ]);
  });

  it("puts back the leading zero Excel drops from a tax id typed as a number", () => {
    const r = previewContacts([HEAD, ["ลูกค้า", "นิติบุคคล", "บจก. ศูนย์หาย", "105561012346", "", "", ""]], guessMapping(HEAD, CONTACT_FIELDS));
    expect(r.ready[0]?.taxId).toBe("0105561012346");
  });

  it("refuses a file without the required columns", () => {
    expect(previewContacts([["อื่นๆ"], ["x"]], guessMapping(["อื่นๆ"], CONTACT_FIELDS)).problems[0]).toEqual({ row: 1, message: "จับคู่คอลัมน์ ประเภทผู้ติดต่อ, ชื่อ ก่อน" });
  });

  it("adds the rows that passed", () => {
    expect(importContacts(preview.ready)).toBe(2);
    expect(contactOf(preview.ready[0].code)?.name).toBe("บจก. นำเข้าหนึ่ง");
  });
});

const PHEAD = ["รหัสสินค้า", "ชื่อสินค้า", "ประเภทสินค้า", "หน่วย", "ราคาขาย", "ราคาซื้อ", "จำนวนยกมา", "ต้นทุนยกมาต่อหน่วย", "จำนวนขั้นต่ำ"];

describe("importing products", () => {
  const rows = [
    PHEAD,
    ["", "ปากกาเจลนำเข้า", "นับสต็อก", "ด้าม", "1,250.50", "10", "40", "9.5", "10"],
    ["", "ค่าติดตั้งนำเข้า", "บริการ", "งาน", "500", "", "", "", ""],
    ["", "สินค้าไม่มีหน่วย", "นับสต็อก", "", "10", "", "", "", ""],
    ["", "บริการมียอดยกมา", "บริการ", "งาน", "10", "", "5", "", ""],
    ["", "ราคาผิด", "ไม่นับสต็อก", "ชิ้น", "สิบบาท", "", "", "", ""],
    ["", "ประเภทผิด", "ของ", "ชิ้น", "10", "", "", "", ""],
  ];
  const preview = previewProducts(rows, guessMapping(PHEAD, PRODUCT_FIELDS));

  it("passes good rows with a code by type and says why each bad row fails", () => {
    expect(preview.ready.map((p) => [p.name, p.type, p.salePrice, p.opening])).toEqual([
      ["ปากกาเจลนำเข้า", "นับสต็อก", 1250.5, [{ warehouse: "WH-01", qty: 40, cost: 9.5 }]],
      ["ค่าติดตั้งนำเข้า", "บริการ", 500, []],
    ]);
    expect(preview.ready[0].code).toMatch(/^P-\d{4}$/);
    expect(preview.ready[1].code).toMatch(/^S-\d{4}$/);
    expect(preview.problems).toEqual([
      { row: 4, message: "ใส่หน่วยนับ" },
      { row: 5, message: "ยอดยกมาใส่ได้เฉพาะสินค้านับสต็อก" },
      { row: 6, message: "ราคาขายต้องเป็นตัวเลข" },
      { row: 7, message: "ประเภทสินค้าต้องเป็น บริการ ไม่นับสต็อก หรือ นับสต็อก" },
    ]);
  });

  it("adds the rows that passed, with their opening stock", () => {
    expect(importProducts(preview.ready)).toBe(2);
    expect(productOf(preview.ready[0].code)?.name).toBe("ปากกาเจลนำเข้า");
    expect(onHand(preview.ready[0].code, "WH-01")).toBe(40);
  });
});
