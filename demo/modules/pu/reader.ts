/**
 * อ่านบิลและใบเสร็จจากรูป — ส่งไฟล์ให้ FITT Builder อ่านด้วย AI ตัวเดียวกับระบบเบิกค่าใช้จ่าย
 *
 * โมดูลนี้รันสองที่: /erp ของมาร์เก็ตเพลส และโปรเจกต์ที่สร้างจากมัน ซึ่งพรีวิวรันบน
 * *.webcontainer-api.io ทั้งสองที่ส่งไฟล์ไปที่ /api/erp/receipt-reading ของ FITT Builder
 * ซึ่งถือกุญแจไว้ ไม่มีกุญแจในไฟล์นี้
 */

/** หนึ่งรายการบนใบเสร็จ หน่วยสตางค์ */
export type BillItem = { name: string; qty: number; unitSatang: number; amountSatang: number };

export type BillReading = {
  /** "AI" เมื่อบริการอ่านไฟล์จริง "ตัวอย่าง" สำหรับใบเสร็จตัวอย่างที่เก็บไว้ */
  origin: "AI" | "ตัวอย่าง";
  merchant: string;
  receiptNo: string;
  /** YYYY-MM-DD หรือ "" เมื่ออ่านไม่ได้ */
  date: string;
  totalSatang: number;
  items: BillItem[];
  /** ข้อมูลอื่นบนใบเสร็จ เช่น เลขประจำตัวผู้เสียภาษีของร้าน */
  extra: { label: string; value: string }[];
  /** ช่องที่ควรตรวจก่อนบันทึก */
  needsReview: string[];
};

export type BillAnswer = { ok: true; reading: BillReading } | { ok: false; message: string };
export type BillReader = (file: File) => Promise<BillAnswer>;

/**
 * ที่อยู่ที่พรีวิวของโปรเจกต์ส่งใบเสร็จไป — เขียนเต็มโดยตั้งใจ เมื่อเปิดโปรเจกต์
 * studio ย้าย origin นี้ไปที่ที่เสิร์ฟโปรเจกต์อยู่ (lib/asset-retarget.ts)
 */
export const BILL_READING_URL = "https://fitt-builder.fittbsa.com/api/erp/receipt-reading";

export function billReaderAt(url: string): BillReader {
  return async (file) => {
    const form = new FormData();
    form.append("file", file);
    let res: Response;
    try {
      res = await fetch(url, { method: "POST", body: form });
    } catch {
      return { ok: false, message: "ติดต่อ FITT Builder ไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง" };
    }
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (res.ok) return { ok: true, reading: body.reading as BillReading };
    return { ok: false, message: typeof body.message === "string" ? body.message : `อ่านใบเสร็จไม่สำเร็จ (สถานะ ${res.status})` };
  };
}

export const billReader = billReaderAt(BILL_READING_URL);

/** ใบเสร็จตัวอย่างสำหรับลองโดยไม่ต้องมีรูป — ร้านและรายการสมมติ */
export const SAMPLE_BILL: BillReading = {
  origin: "ตัวอย่าง",
  merchant: "ร้านเครื่องเขียนตัวอย่าง",
  receiptNo: "INV-2609-0142",
  date: "2026-09-19",
  totalSatang: 342400,
  items: [
    { name: "กระดาษถ่ายเอกสาร A4 80 แกรม (รีม)", qty: 10, unitSatang: 13500, amountSatang: 135000 },
    { name: "ตลับหมึกเลเซอร์สีดำ", qty: 2, unitSatang: 89000, amountSatang: 178000 },
    { name: "แฟ้มสันกว้าง 3 นิ้ว", qty: 12, unitSatang: 2450, amountSatang: 29400 },
  ],
  extra: [
    { label: "สาขา", value: "สำนักงานใหญ่" },
    { label: "เลขประจำตัวผู้เสียภาษี", value: "0105558045671" },
  ],
  needsReview: [],
};
