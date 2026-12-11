import { commit } from "../kit";
import { TODAY } from "../company";
import { EMPLOYEES, employeeOf } from "../pa/data";
import type { Reading, ReadingItem } from "./reader";

export type { Reading, ReadingItem } from "./reader";

/**
 * Expense claims: receipts in, claims out, one approval.
 *
 * The claimant is a person in the employee register — the same people personnel,
 * time and payroll know — so a claim never names someone the rest of the system
 * has never heard of. Money is satang everywhere; a receipt that says 100.00 for
 * three pens is kept as 10,000 and shown as 33.33 each.
 *
 * Every rule a reviewer of this system asks about is an action here and a test
 * in lib/__tests__/modules-ex-actions.test.ts: what a receipt file may be, where
 * a LINE or e-mail receipt goes, what a claim needs before it is sent, and that
 * one receipt is paid once whatever the file is called.
 */

export type Channel = "อัปโหลด" | "LINE" | "อีเมล";
export type ReceiptStatus = "รอมอบหมาย" | "รอสร้างใบเบิก" | "ใช้แล้ว";
export type ClaimStatus = "ร่าง" | "รออนุมัติ" | "อนุมัติแล้ว";

export const CATEGORIES = ["ค่าเดินทาง", "ค่าอาหารและรับรอง", "ค่าอุปกรณ์สำนักงาน", "ค่าบริการและซอฟต์แวร์", "เบ็ดเตล็ด"] as const;
export type Category = (typeof CATEGORIES)[number];

export type SampleId = "tax-invoice" | "rounding" | "faded";

/** A receipt's file. `url` is where the browser shows it from; null for a receipt drawn from its reading. */
export type ReceiptFile = { name: string; type: string; size: number; url: string | null };

export type Receipt = {
  no: string;
  file: ReceiptFile;
  /** SHA-256 of the file's bytes: a renamed copy is still the same receipt. */
  fingerprint: string;
  channel: Channel;
  senderEmail?: string;
  /** The employee it belongs to; null while an e-mail from an unknown sender waits for accounting. */
  ownerId: number | null;
  status: ReceiptStatus;
  receivedAt: string;
  assignedBy?: string;
  assignedAt?: string;
  reading?: Reading;
};

export type ClaimDraft = {
  no?: string;
  employeeId: number;
  date: string;
  merchant: string;
  category: Category | "";
  purpose: string;
  receiptNo: string;
  items: ReadingItem[];
};

export type Claim = Omit<ClaimDraft, "no"> & {
  no: string;
  totalSatang: number;
  status: ClaimStatus;
  createdAt: string;
  submittedAt?: string;
  approvedBy?: number;
  approvedAt?: string;
};

export type AuditAction = "สร้าง" | "แก้ไข" | "ส่ง" | "อนุมัติ";
export type AuditEntry = { claimNo: string; action: AuditAction; actor: string; at: string; note: string };

export const ACCEPTED_TYPES = ["application/pdf", "image/jpeg", "image/png"];
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

/** The accounting officer who approves claims: วิภาดา ศรีสุข, ฝ่ายบัญชี, in the employee register. */
export const APPROVER_ID = 2;

/* ------------------------------------------------------------------ helpers */

const clock = () => new Date().toTimeString().slice(0, 5);
const stamp = () => `${TODAY} ${clock()}`;
const pad4 = (n: number) => String(n).padStart(4, "0");

/** 12345 satang → "123.45" with thousands separators. */
export const bahtOf = (satang: number) =>
  (satang / 100).toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const totalOf = (items: ReadingItem[]) => items.reduce((sum, it) => sum + it.amountSatang, 0);

export const nameOf = (employeeId: number) => employeeOf(employeeId).name;

/** Why a file cannot be a receipt here, or null when it can. */
export function fileProblem(type: string, size: number): string | null {
  if (!ACCEPTED_TYPES.includes(type)) return "รับเฉพาะไฟล์ PDF, JPG และ PNG";
  if (size > MAX_FILE_BYTES) return "ไฟล์ใหญ่เกิน 10 MB";
  return null;
}

/** Hex SHA-256 of the file's bytes — what decides whether two receipts are the same receipt. */
export async function fingerprintOf(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** An item whose amount is what the receipt says; the unit price follows from it. */
export function withAmount(item: ReadingItem, amountSatang: number): ReadingItem {
  const qty = Math.max(1, item.qty);
  return { ...item, qty, amountSatang, unitSatang: Math.round(amountSatang / qty) };
}

/** A new quantity keeps the receipt's amount; only the derived unit price moves. */
export function withQty(item: ReadingItem, qty: number): ReadingItem {
  return withAmount({ ...item, qty: Math.max(1, Math.floor(qty) || 1) }, item.amountSatang);
}

const item = (name: string, qty: number, unitBaht: number): ReadingItem => ({
  name,
  qty,
  unitSatang: Math.round(unitBaht * 100),
  amountSatang: Math.round(unitBaht * 100) * qty,
});

const reading = (origin: Reading["origin"], merchant: string, receiptNo: string, date: string, items: ReadingItem[], extra: Reading["extra"] = [], needsReview: string[] = []): Reading => ({
  origin,
  merchant,
  receiptNo,
  date,
  totalSatang: totalOf(items),
  items,
  extra,
  needsReview,
});

const copyReading = (r: Reading): Reading => ({ ...r, items: r.items.map((i) => ({ ...i })), extra: r.extra.map((e) => ({ ...e })), needsReview: [...r.needsReview] });

/* ------------------------------------------------------------------ samples */

/**
 * Three receipts anyone can try without a file of their own: a full tax invoice,
 * three pens for 100.00 (the rounding case), and a faded slip the reader cannot
 * make out. They are drawn on screen from their reading, and keep fingerprints of
 * their own so trying one never collides with the seeded claims.
 */
export const SAMPLES: Record<SampleId, { title: string; file: ReceiptFile; fingerprint: string; reading: Reading }> = {
  "tax-invoice": {
    title: "ใบกำกับภาษีเต็มรูป",
    file: { name: "ใบกำกับภาษี-เครื่องเขียน.pdf", type: "application/pdf", size: 184_320, url: null },
    fingerprint: "sample-tax-invoice",
    reading: reading(
      "ตัวอย่าง",
      "บริษัท ตัวอย่างเครื่องเขียน จำกัด",
      "TI-2609-00418",
      "2026-09-19",
      [item("กระดาษถ่ายเอกสาร A4 80 แกรม", 2, 125), item("หมึกพิมพ์เลเซอร์สีดำ", 1, 890)],
      [
        { section: "หัวเอกสาร", label: "เลขประจำตัวผู้เสียภาษี", value: "0105500000001" },
        { section: "สรุปยอด", label: "ภาษีมูลค่าเพิ่ม 7% (รวมในราคา)", value: "74.58" },
        { section: "ท้ายเอกสาร", label: "ชำระโดย", value: "บัตรเครดิต" },
      ]
    ),
  },
  rounding: {
    title: "ใบเสร็จปัดเศษ",
    file: { name: "ใบเสร็จ-ปากกา.png", type: "image/png", size: 96_256, url: null },
    fingerprint: "sample-rounding",
    reading: reading(
      "ตัวอย่าง",
      "ร้านเครื่องเขียนตัวอย่าง",
      "R-77120",
      "2026-09-21",
      [{ name: "ปากกาหมึกเจล 0.5 มม.", qty: 3, unitSatang: 3333, amountSatang: 10000 }],
      [{ section: "ท้ายใบเสร็จ", label: "แคชเชียร์", value: "002" }]
    ),
  },
  faded: {
    title: "ใบเสร็จหมึกจาง",
    file: { name: "ใบเสร็จ-แท็กซี่.jpg", type: "image/jpeg", size: 143_872, url: null },
    fingerprint: "sample-faded",
    reading: reading("ตัวอย่าง", "", "", "", [item("ค่าโดยสารแท็กซี่", 1, 250)], [], ["merchant", "date"]),
  },
};

/* ------------------------------------------------------------------ records */

/** Employees whose LINE is linked to the company's LINE Official account. */
export const LINE_LINKED: number[] = [1, 6];

const seed = (no: string, ownerId: number | null, channel: Channel, status: ReceiptStatus, receivedAt: string, r: Reading, senderEmail?: string): Receipt => ({
  no,
  file: { name: `${no}.jpg`, type: "image/jpeg", size: 120_000 + Number(no.slice(3)) * 7_331, url: null },
  fingerprint: `seed-${no}`,
  channel,
  ownerId,
  status,
  receivedAt,
  reading: r,
  ...(senderEmail ? { senderEmail } : {}),
});

export const RECEIPTS: Receipt[] = [
  seed("RC-0001", 1, "อัปโหลด", "ใช้แล้ว", "2026-09-15 20:41", reading("AI", "ร้านอาหารตัวอย่างริมน้ำ", "0915-2231", "2026-09-15", [item("อาหารรับรองลูกค้า", 1, 2450)])),
  seed("RC-0002", 6, "LINE", "ใช้แล้ว", "2026-09-18 17:05", reading("AI", "สถานีบริการน้ำมันตัวอย่าง", "PT-55821", "2026-09-18", [item("น้ำมันเบนซินแก๊สโซฮอล์ 95", 1, 1200)])),
  seed(
    "RC-0003",
    3,
    "อีเมล",
    "ใช้แล้ว",
    "2026-09-19 11:20",
    reading("AI", "ร้านฮาร์ดแวร์ตัวอย่าง", "HW-1029", "2026-09-19", [item("เทปกาวปิดกล่อง", 6, 45), item("คัตเตอร์", 2, 65)]),
    "nattapon@example.co.th"
  ),
  seed("RC-0004", 7, "อัปโหลด", "ใช้แล้ว", "2026-09-05 09:30", reading("AI", "บริษัท ตัวอย่างซอฟต์แวร์ จำกัด", "INV-2609-118", "2026-09-05", [item("ค่าบริการระบบติดตามรถรายเดือน", 1, 1590)])),
  seed("RC-0005", 1, "LINE", "รอสร้างใบเบิก", "2026-09-21 15:48", reading("AI", "ร้านกาแฟตัวอย่าง", "C-4471", "2026-09-21", [item("กาแฟเย็น", 4, 55)])),
  seed(
    "RC-0006",
    1,
    "อัปโหลด",
    "รอสร้างใบเบิก",
    "2026-09-22 08:55",
    reading("AI", "ร้านถ่ายเอกสารตัวอย่าง", "PR-0392", "2026-09-22", [item("ถ่ายเอกสารสี A4", 40, 5), item("เข้าเล่มสันกาว", 2, 35)])
  ),
  seed(
    "RC-0007",
    null,
    "อีเมล",
    "รอมอบหมาย",
    "2026-09-20 13:02",
    reading("AI", "บริษัท ตัวอย่างขนส่งด่วน จำกัด", "EX-88213", "2026-09-20", [item("ค่าส่งเอกสารด่วน", 1, 180)]),
    "billing@sample-courier.example"
  ),
  seed("RC-0008", 6, "LINE", "ใช้แล้ว", "2026-08-27 18:12", reading("AI", "การทางพิเศษตัวอย่าง", "EXW-2608", "2026-08-27", [item("ค่าทางด่วนและที่จอดรถ", 1, 850)])),
];

/** The receipts the demo starts with — kept apart from anything tried later. */
export const SEED_RECEIPT_NOS = RECEIPTS.map((r) => r.no);

const seedClaim = (
  no: string,
  employeeId: number,
  receiptNo: string,
  category: Category,
  purpose: string,
  status: ClaimStatus,
  createdAt: string,
  submittedAt?: string,
  approvedAt?: string
): Claim => {
  const r = RECEIPTS.find((x) => x.no === receiptNo)!.reading!;
  return {
    no,
    employeeId,
    date: r.date,
    merchant: r.merchant,
    category,
    purpose,
    receiptNo,
    items: r.items.map((i) => ({ ...i })),
    totalSatang: r.totalSatang,
    status,
    createdAt,
    ...(submittedAt ? { submittedAt } : {}),
    ...(approvedAt ? { approvedBy: APPROVER_ID, approvedAt } : {}),
  };
};

export const CLAIMS: Claim[] = [
  seedClaim("EXP-2609-0005", 1, "RC-0006", "ค่าอุปกรณ์สำนักงาน", "เอกสารประกอบการเสนอราคาลูกค้ารายใหม่", "ร่าง", "2026-09-22 09:02"),
  seedClaim("EXP-2609-0003", 3, "RC-0003", "ค่าอุปกรณ์สำนักงาน", "อุปกรณ์แพ็กสินค้าสำหรับคลัง", "รออนุมัติ", "2026-09-19 11:31", "2026-09-19 11:34"),
  seedClaim("EXP-2609-0002", 6, "RC-0002", "ค่าเดินทาง", "เดินทางพบลูกค้าที่ชลบุรี", "รออนุมัติ", "2026-09-18 17:10", "2026-09-18 17:12"),
  seedClaim("EXP-2609-0001", 1, "RC-0001", "ค่าอาหารและรับรอง", "เลี้ยงรับรองลูกค้าหลังประชุมเสนอราคา", "อนุมัติแล้ว", "2026-09-15 20:50", "2026-09-15 20:52", "2026-09-16 10:05"),
  seedClaim("EXP-2609-0004", 7, "RC-0004", "ค่าบริการและซอฟต์แวร์", "ค่าระบบติดตามรถขนส่งประจำเดือนกันยายน", "อนุมัติแล้ว", "2026-09-05 09:41", "2026-09-05 09:45", "2026-09-08 14:20"),
  seedClaim("EXP-2608-0012", 6, "RC-0008", "ค่าเดินทาง", "ค่าทางด่วนไปส่งสินค้าตัวอย่าง", "อนุมัติแล้ว", "2026-08-27 18:20", "2026-08-27 18:21", "2026-08-28 09:12"),
];

/** Newest first. */
export const AUDIT: AuditEntry[] = (() => {
  const approver = employeeOf(APPROVER_ID).name;
  const rows: AuditEntry[] = [];
  for (const c of CLAIMS) {
    const who = employeeOf(c.employeeId).name;
    rows.push({ claimNo: c.no, action: "สร้าง", actor: who, at: c.createdAt, note: "สร้างใบเบิกจากผลอ่านใบเสร็จ" });
    if (c.submittedAt) rows.push({ claimNo: c.no, action: "ส่ง", actor: who, at: c.submittedAt, note: "ตรวจข้อมูลคู่กับใบเสร็จแล้วส่งให้ฝ่ายบัญชี" });
    if (c.approvedAt) rows.push({ claimNo: c.no, action: "อนุมัติ", actor: approver, at: c.approvedAt, note: "ตรวจกับใบเสร็จแล้ว อนุมัติเบิกจ่าย" });
  }
  return rows.sort((a, b) => b.at.localeCompare(a.at));
})();

/* ------------------------------------------------------------------ reads */

export function receiptOf(no: string): Receipt {
  const r = RECEIPTS.find((x) => x.no === no);
  if (!r) throw new Error(`ไม่พบใบเสร็จ ${no}`);
  return r;
}

export function claimOf(no: string): Claim {
  const c = CLAIMS.find((x) => x.no === no);
  if (!c) throw new Error(`ไม่พบใบเบิก ${no}`);
  return c;
}

/** One employee's receipts, newest first — those still waiting for accounting are not theirs yet. */
export const receiptsOf = (employeeId: number) =>
  RECEIPTS.filter((r) => r.ownerId === employeeId).sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));

/** Claims newest first, of one employee or of everyone. */
export const claimsOf = (employeeId?: number) =>
  CLAIMS.filter((c) => employeeId === undefined || c.employeeId === employeeId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));

/** The claims made on a receipt. */
export const claimsOnReceipt = (receiptNo: string) => CLAIMS.filter((c) => c.receiptNo === receiptNo);

/** What a claim still needs before it can be sent, in the order the form asks for it. */
export function claimErrors(d: ClaimDraft): string[] {
  const errors: string[] = [];
  if (!d.date) errors.push("ใส่วันที่ตามใบเสร็จ");
  if (!d.merchant.trim()) errors.push("ใส่ชื่อร้านค้าหรือผู้ให้บริการ");
  if (!d.category) errors.push("เลือกหมวดค่าใช้จ่าย");
  if (!d.purpose.trim()) errors.push("ใส่วัตถุประสงค์การเบิก");
  if (!d.receiptNo || !RECEIPTS.some((r) => r.no === d.receiptNo)) errors.push("แนบใบเสร็จ");
  if (d.items.length === 0) errors.push("ใส่รายการอย่างน้อย 1 รายการ");
  else if (totalOf(d.items) <= 0) errors.push("ยอดรวมต้องมากกว่า 0 บาท");
  return errors;
}

/** A claim already sent or approved on a receipt with these bytes (other than `exceptNo`) — or undefined. */
export function sentClaimOnFingerprint(fingerprint: string, exceptNo?: string): Claim | undefined {
  return CLAIMS.find(
    (c) =>
      c.no !== exceptNo &&
      (c.status === "รออนุมัติ" || c.status === "อนุมัติแล้ว") &&
      RECEIPTS.find((r) => r.no === c.receiptNo)?.fingerprint === fingerprint
  );
}

/** Another claim, already sent or approved, paid from the same receipt bytes — or undefined. */
export function duplicateOf(claimNo: string): Claim | undefined {
  const claim = claimOf(claimNo);
  const fingerprint = RECEIPTS.find((r) => r.no === claim.receiptNo)?.fingerprint;
  return fingerprint ? sentClaimOnFingerprint(fingerprint, claimNo) : undefined;
}

/** The draft already open on a receipt, if the person started one. */
export const draftOnReceipt = (receiptNo: string) => CLAIMS.find((c) => c.receiptNo === receiptNo && c.status === "ร่าง");

/** What each flag in `needsReview` is called on screen. */
export const REVIEW_LABEL: Record<string, string> = { merchant: "ร้านค้า", date: "วันที่", total: "ยอดรวม", รายการ: "รายการ" };

/**
 * Words on a receipt that say which category it belongs to. Matched against the
 * shop's name and the items — not the extra fields, where a service charge or a
 * payment method would only add noise.
 */
const CATEGORY_WORDS: Record<Exclude<Category, "เบ็ดเตล็ด">, string[]> = {
  ค่าเดินทาง: ["แท็กซี่", "taxi", "ค่าโดยสาร", "ทางด่วน", "ทางพิเศษ", "ที่จอดรถ", "สถานีบริการน้ำมัน", "ปั๊มน้ำมัน", "เบนซิน", "ดีเซล", "แก๊สโซฮอล์", "bts", "mrt", "รถไฟ", "ตั๋วเครื่องบิน", "สายการบิน", "โรงแรม", "ที่พัก"],
  ค่าอาหารและรับรอง: ["ร้านอาหาร", "อาหาร", "ภัตตาคาร", "กาแฟ", "coffee", "คาเฟ่", "cafe", "เครื่องดื่ม", "เบเกอรี่", "ขนม", "รับรอง", "restaurant"],
  ค่าอุปกรณ์สำนักงาน: ["เครื่องเขียน", "กระดาษ", "ปากกา", "หมึก", "แฟ้ม", "เทปกาว", "คัตเตอร์", "สมุด", "ถ่ายเอกสาร", "เข้าเล่ม", "ฮาร์ดแวร์", "อุปกรณ์สำนักงาน", "stationery", "toner"],
  ค่าบริการและซอฟต์แวร์: ["ซอฟต์แวร์", "software", "ค่าบริการ", "รายเดือน", "คลาวด์", "cloud", "โฮสติ้ง", "hosting", "โดเมน", "domain", "อินเทอร์เน็ต", "internet", "ไลเซนส์", "license", "subscription", "ขนส่ง", "ค่าส่ง", "ไปรษณีย์", "courier"],
};

/**
 * The category a receipt's reading points to: the one with the most of its words
 * in the shop's name and the items, the earlier category on a tie. Nothing when
 * no word matches — a guess of เบ็ดเตล็ด would file real spending where nobody
 * looks for it.
 */
export function suggestCategory(reading: Reading | undefined): Category | "" {
  if (!reading) return "";
  const text = [reading.merchant, ...reading.items.map((i) => i.name)].join(" ").toLowerCase();
  let best: Category | "" = "";
  let bestHits = 0;
  for (const [category, words] of Object.entries(CATEGORY_WORDS) as [Category, string[]][]) {
    const hits = words.filter((w) => text.includes(w)).length;
    if (hits > bestHits) {
      best = category;
      bestHits = hits;
    }
  }
  return best;
}

/** A draft filled from a receipt's reading, its category suggested from it. The purpose is the person's to say. */
export function draftFromReceipt(r: Receipt, employeeId: number): ClaimDraft {
  return {
    employeeId,
    date: r.reading?.date ?? "",
    merchant: r.reading?.merchant ?? "",
    category: suggestCategory(r.reading),
    purpose: "",
    receiptNo: r.no,
    items: r.reading ? r.reading.items.map((i) => ({ ...i })) : [],
  };
}

/* ------------------------------------------------------------------ actions */

const nextReceiptNo = () => `RC-${pad4(Math.max(0, ...RECEIPTS.map((r) => Number(r.no.slice(3)) || 0)) + 1)}`;

function nextClaimNo(): string {
  const prefix = `EXP-${TODAY.slice(2, 4)}${TODAY.slice(5, 7)}-`;
  const seqs = CLAIMS.filter((c) => c.no.startsWith(prefix)).map((c) => Number(c.no.slice(prefix.length)) || 0);
  return `${prefix}${pad4(Math.max(0, ...seqs) + 1)}`;
}

function addReceipt(r: Omit<Receipt, "no" | "receivedAt">): Receipt {
  const receipt: Receipt = { ...r, no: nextReceiptNo(), receivedAt: stamp() };
  RECEIPTS.unshift(receipt);
  return receipt;
}

/** A file the employee chose on their own machine. Read it afterwards with `setReading`. */
export function receiveUpload(employeeId: number, file: ReceiptFile, fingerprint: string): Receipt {
  const problem = fileProblem(file.type, file.size);
  if (problem) throw new Error(problem);
  employeeOf(employeeId);
  return commit(() => addReceipt({ file: { ...file }, fingerprint, channel: "อัปโหลด", ownerId: employeeId, status: "รอสร้างใบเบิก" }));
}

/** One of the sample receipts, with its stored reading. */
export function receiveSample(employeeId: number, id: SampleId, channel: Channel): Receipt {
  const s = SAMPLES[id];
  employeeOf(employeeId);
  return commit(() =>
    addReceipt({ file: { ...s.file }, fingerprint: s.fingerprint, channel, ownerId: employeeId, status: "รอสร้างใบเบิก", reading: copyReading(s.reading) })
  );
}

export function linkLine(employeeId: number): void {
  employeeOf(employeeId);
  if (LINE_LINKED.includes(employeeId)) return;
  commit(() => LINE_LINKED.push(employeeId));
}

const notLinked = (employeeId: number) => `${nameOf(employeeId)} ยังไม่ได้เชื่อมบัญชี LINE — เชื่อมบัญชี LINE ก่อนแล้วส่งใบเสร็จใหม่`;

/** A photo sent to the company's LINE: only from someone whose LINE is linked, so the system knows whose it is. */
export function sendByLine(employeeId: number, id: SampleId): Receipt {
  if (!LINE_LINKED.includes(employeeId)) throw new Error(notLinked(employeeId));
  return receiveSample(employeeId, id, "LINE");
}

/** What the company LINE answers once a receipt is in the sender's inbox — nothing more. */
export const LINE_RECEIVED_REPLY = "ได้รับข้อมูลใบเสร็จแล้ว";

/** A receipt photo sent in the LINE chat, and the line the company account answers with. */
export function lineChat(employeeId: number, id: SampleId): { receipt?: Receipt; reply: string } {
  if (!LINE_LINKED.includes(employeeId)) return { reply: notLinked(employeeId) };
  return { receipt: sendByLine(employeeId, id), reply: LINE_RECEIVED_REPLY };
}

/**
 * An e-mail to the receipts mailbox: one receipt per attachment. A sender the
 * register knows owns them; anyone else's wait for accounting to assign.
 */
export function receiveEmail(senderEmail: string, attachments: SampleId[]): Receipt[] {
  const sender = senderEmail.trim().toLowerCase();
  const owner = EMPLOYEES.find((e) => e.status !== "ลาออก" && e.personal.email.toLowerCase() === sender);
  return commit(() =>
    attachments.map((id) =>
      addReceipt({
        file: { ...SAMPLES[id].file },
        fingerprint: SAMPLES[id].fingerprint,
        channel: "อีเมล",
        senderEmail: senderEmail.trim(),
        ownerId: owner ? owner.id : null,
        status: owner ? "รอสร้างใบเบิก" : "รอมอบหมาย",
        reading: copyReading(SAMPLES[id].reading),
      })
    )
  );
}

export function assignReceipt(receiptNo: string, employeeId: number, by: string): Receipt {
  const r = receiptOf(receiptNo);
  if (r.status !== "รอมอบหมาย") throw new Error("มอบหมายได้เฉพาะใบเสร็จที่รอมอบหมาย");
  employeeOf(employeeId);
  return commit(() => {
    r.ownerId = employeeId;
    r.status = "รอสร้างใบเบิก";
    r.assignedBy = by;
    r.assignedAt = stamp();
    return r;
  });
}

export function setReading(receiptNo: string, value: Reading): void {
  const r = receiptOf(receiptNo);
  commit(() => {
    r.reading = copyReading(value);
  });
}

/** Save a draft: the first save creates the claim and its number, later saves are edits. */
export function saveClaim(d: ClaimDraft, actor: string): Claim {
  employeeOf(d.employeeId);
  const existing = d.no ? claimOf(d.no) : undefined;
  if (existing && existing.status !== "ร่าง") throw new Error("ใบเบิกที่ส่งแล้วแก้ไขไม่ได้");
  const items = d.items.map((i) => ({ ...i }));
  const fields = {
    employeeId: d.employeeId,
    date: d.date,
    merchant: d.merchant.trim(),
    category: d.category,
    purpose: d.purpose.trim(),
    receiptNo: d.receiptNo,
    items,
    totalSatang: totalOf(items),
  };
  return commit(() => {
    if (existing) {
      Object.assign(existing, fields);
      AUDIT.unshift({ claimNo: existing.no, action: "แก้ไข", actor, at: stamp(), note: "บันทึกการแก้ไขฉบับร่าง" });
      return existing;
    }
    const claim: Claim = { ...fields, no: nextClaimNo(), status: "ร่าง", createdAt: stamp() };
    CLAIMS.unshift(claim);
    AUDIT.unshift({ claimNo: claim.no, action: "สร้าง", actor, at: claim.createdAt, note: "สร้างใบเบิกฉบับร่าง" });
    return claim;
  });
}

/** Send a draft to accounting — complete, and not on a receipt that is already being paid. */
export function submitClaim(claimNo: string, actor: string): Claim {
  const claim = claimOf(claimNo);
  if (claim.status !== "ร่าง") throw new Error("ส่งได้เฉพาะใบเบิกฉบับร่าง");
  const errors = claimErrors(claim);
  if (errors.length) throw new Error(errors.join(" · "));
  const dup = duplicateOf(claimNo);
  if (dup) throw new Error(`ใบเสร็จนี้ใช้แล้วในใบเบิก ${dup.no} (${dup.status}) จึงส่งซ้ำไม่ได้`);
  return commit(() => {
    claim.status = "รออนุมัติ";
    claim.submittedAt = stamp();
    receiptOf(claim.receiptNo).status = "ใช้แล้ว";
    AUDIT.unshift({ claimNo, action: "ส่ง", actor, at: claim.submittedAt, note: "ตรวจข้อมูลคู่กับใบเสร็จแล้วส่งให้ฝ่ายบัญชี" });
    return claim;
  });
}

/* ------------------------------------------------------------------ books */

/**
 * Where an approved claim lands in the books: one expense account per category,
 * numbered under the chart's 5310 (selling and administrative expenses), and the
 * amount owed back to the claimant under 2130 until it is paid out.
 */
export const EXPENSE_ACCOUNTS: Record<Category, { code: string; name: string }> = {
  ค่าเดินทาง: { code: "5311", name: "ค่าพาหนะและเดินทาง" },
  ค่าอาหารและรับรอง: { code: "5312", name: "ค่ารับรอง" },
  ค่าอุปกรณ์สำนักงาน: { code: "5313", name: "ค่าเครื่องเขียนและวัสดุสำนักงาน" },
  ค่าบริการและซอฟต์แวร์: { code: "5314", name: "ค่าบริการและค่าซอฟต์แวร์" },
  เบ็ดเตล็ด: { code: "5319", name: "ค่าใช้จ่ายเบ็ดเตล็ด" },
};
export const OWED_TO_CLAIMANT = { code: "2130", name: "ค่าใช้จ่ายค้างจ่าย" };

export type JournalLine = { code: string; name: string; party: string; debitSatang: number; creditSatang: number };
export type JournalEntry = { voucherNo: string; date: string; memo: string; lines: JournalLine[] };

/** The entry an approved claim books: the expense debited by category, the claimant credited. */
export function journalOf(claim: Claim): JournalEntry {
  if (claim.status !== "อนุมัติแล้ว" || !claim.approvedAt) throw new Error("ลงบัญชีได้เฉพาะใบเบิกที่อนุมัติแล้ว");
  if (!claim.category) throw new Error(`ใบเบิก ${claim.no} ไม่มีหมวดค่าใช้จ่าย`);
  const who = nameOf(claim.employeeId);
  return {
    voucherNo: `JV-${claim.no.slice("EXP-".length)}`,
    date: claim.approvedAt.slice(0, 10),
    memo: `เบิกค่าใช้จ่าย ${claim.no} · ${who} · ${claim.purpose}`,
    lines: [
      { ...EXPENSE_ACCOUNTS[claim.category], party: "", debitSatang: claim.totalSatang, creditSatang: 0 },
      { ...OWED_TO_CLAIMANT, party: who, debitSatang: 0, creditSatang: claim.totalSatang },
    ],
  };
}

/** One-step approval by the accounting officer. */
export function approveClaim(claimNo: string): Claim {
  const claim = claimOf(claimNo);
  if (claim.status !== "รออนุมัติ") throw new Error("อนุมัติได้เฉพาะใบเบิกที่รออนุมัติ");
  return commit(() => {
    claim.status = "อนุมัติแล้ว";
    claim.approvedBy = APPROVER_ID;
    claim.approvedAt = stamp();
    AUDIT.unshift({ claimNo, action: "อนุมัติ", actor: employeeOf(APPROVER_ID).name, at: claim.approvedAt, note: "ตรวจกับใบเสร็จแล้ว อนุมัติเบิกจ่าย" });
    return claim;
  });
}
