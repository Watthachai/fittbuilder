import type { Module } from "../types";
import { filesFor } from "../sources";

/**
 * Expense claims, the employee's side. It owns the claim and the receipt, and
 * reads the employee — a claimant is a person in the register, never a second
 * list of staff.
 *
 * Ported from a workspace member's studio project (Corporate Expense) onto the
 * shared kit, with what that project promised and did not do closed: the receipt
 * is shown as the file it is, a renamed copy is still the same receipt, and the
 * AI service's key lives on the server, not in the demo's code.
 */
export const EX: Module = {
  id: "ex",
  name: "เบิกค่าใช้จ่าย",
  icon: "Receipt",
  sapCode: "FI-TV",
  family: "expense",
  tier: "base",
  pitch:
    "พนักงานถ่ายใบเสร็จแล้วส่งเบิกได้ในไม่กี่นาที AI อ่านร้านค้า วันที่ และรายการให้ ตรวจคู่กับใบเสร็จจริงก่อนส่ง และระบบไม่ยอมให้เบิกซ้ำจากใบเสร็จใบเดิม แม้เปลี่ยนชื่อไฟล์",
  keyFeatures: ["ใบเบิกค่าใช้จ่าย", "กล่องรับใบเสร็จ", "อ่านใบเสร็จด้วย AI", "ช่องทาง LINE และอีเมล"],
  hasOverview: true,
  provides: ["expenseClaim", "expenseReceipt"],
  needs: ["employee"],
  effortDays: 10,
  maPerMonth: 4000,
  build:
    "หน้าเบิกค่าใช้จ่ายของพนักงาน เปิดมาเจอภาพรวมใบเบิกของตัวเองแยกตามสถานะพร้อมยอดเงิน ใบเสร็จที่ยังไม่ได้เบิก และสถานะการเชื่อม LINE เลือกได้ว่าทำรายการในนามของพนักงานคนไหนจากทะเบียนพนักงาน จากนั้นเข้าดูได้สี่ส่วน · ใบเบิกค่าใช้จ่าย (รายการใบเบิกกรองตามสถานะร่าง รออนุมัติ อนุมัติแล้ว และของฉันหรือทุกคน เปิดใบเบิกเป็นฟอร์มแบ่งครึ่งจอ ซ้ายเป็นใบเสร็จจริงซูมและหมุนได้ ขวาเป็นผู้ขอเบิก วันที่ ร้านค้า หมวด วัตถุประสงค์ และรายการที่ยอดแต่ละบรรทัดเป็นยอดตามใบเสร็จ ราคาต่อหน่วยคำนวณจากยอดนั้น เก็บเงินเป็นสตางค์ ไฮไลต์ช่องที่ผลอ่านไม่แน่ใจ บันทึกร่างหรือส่งใบเบิกเมื่อข้อมูลครบ ห้ามส่งเมื่อใบเสร็จเดียวกัน (ดูจากเนื้อไฟล์ ไม่ใช่ชื่อไฟล์) ถูกใช้ในใบเบิกที่ส่งหรืออนุมัติแล้ว พร้อมประวัติการทำรายการ) · กล่องรับใบเสร็จ (ใบเสร็จทุกช่องทางของพนักงานพร้อมภาพย่อ กรองตามช่องทาง สร้างใบเบิกหรือเปิดฉบับร่างจากใบเสร็จ) · อ่านใบเสร็จด้วย AI (ลากหรือเลือกไฟล์ PDF JPG PNG ไม่เกิน 10 MB เห็นภาพทันที หรือใช้ใบเสร็จตัวอย่างสามแบบ อ่านด้วยบริการ AI Document ผ่านเซิร์ฟเวอร์ที่ถือกุญแจไว้ กุญแจไม่อยู่ในโค้ดฝั่งเบราว์เซอร์ จำกัดจำนวนต่อวัน แสดงร้านค้า เลขที่ วันที่ ยอดสุทธิ รายการ ข้อมูลเพิ่มเติม และข้อมูลดิบ บอกเหตุผลเมื่ออ่านไม่ได้ และกรอกเองได้) · ช่องทาง LINE และอีเมล (ผังการนำเข้าสองช่องทาง เชื่อมบัญชี LINE ส่งใบเสร็จผ่าน LINE ได้เฉพาะคนที่เชื่อมแล้ว อีเมลแยกไฟล์แนบเป็นใบเสร็จละใบ ผู้ส่งที่ไม่รู้จักไปรอฝ่ายบัญชีมอบหมาย)",
  files: filesFor("ex", ["screen.tsx", "data.ts", "reader.ts", "claim-form.tsx", "receipt-view.tsx", "pdf-pages.tsx", "intake.tsx"]),
};
