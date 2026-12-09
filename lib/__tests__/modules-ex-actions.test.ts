import { describe, expect, it } from "vitest";
import { EMPLOYEES, employeeOf } from "../../demo/modules/pa/data";
import {
  APPROVER_ID, AUDIT, CLAIMS, LINE_LINKED, RECEIPTS, SAMPLES, SEED_RECEIPT_NOS, approveClaim, assignReceipt, claimErrors, draftFromReceipt,
  duplicateOf, fileProblem, fingerprintOf, linkLine, receiveEmail, receiveSample, receiveUpload, saveClaim, sendByLine,
  submitClaim, withAmount, withQty,
} from "../../demo/modules/ex/data";
import type { ClaimDraft, Receipt } from "../../demo/modules/ex/data";

/**
 * Expense claims, held to the rules the original system promised and an
 * accountant checks by hand: what a receipt may be, where it goes, what a claim
 * needs before it is sent, and that one receipt is paid once.
 *
 * The records are shared arrays and every test changes them, so each test works
 * on its own people and its own receipts.
 */

const upload = (employeeId: number, name: string, fingerprint: string): Receipt =>
  receiveUpload(employeeId, { name, type: "image/png", size: 2048, url: null }, fingerprint);

const fullDraft = (employeeId: number, receipt: Receipt): ClaimDraft => ({
  ...draftFromReceipt(receipt, employeeId),
  date: "2026-09-20",
  merchant: "ร้านทดสอบ",
  category: "ค่าอุปกรณ์สำนักงาน",
  purpose: "ซื้อของใช้ในสำนักงาน",
  items: [{ name: "แฟ้ม", qty: 2, unitSatang: 4500, amountSatang: 9000 }],
});

describe("a receipt file", () => {
  it("is refused when it is not PDF, JPG or PNG, or larger than 10 MB, and says why", () => {
    expect(fileProblem("application/msword", 1000)).toMatch(/PDF.*JPG.*PNG/);
    expect(fileProblem("image/png", 10 * 1024 * 1024 + 1)).toMatch(/10 MB/);
    expect(fileProblem("application/pdf", 10 * 1024 * 1024)).toBeNull();
    expect(fileProblem("image/jpeg", 1)).toBeNull();
    expect(() => receiveUpload(1, { name: "a.docx", type: "application/msword", size: 10, url: null }, "fp-docx")).toThrow(/PDF/);
  });

  it("is fingerprinted by its bytes, so a renamed copy is the same receipt", async () => {
    const bytes = new TextEncoder().encode("same receipt").buffer;
    expect(await fingerprintOf(bytes)).toBe(await fingerprintOf(bytes.slice(0)));
    expect(await fingerprintOf(new TextEncoder().encode("another").buffer)).not.toBe(await fingerprintOf(bytes));
  });
});

describe("receipts from LINE and e-mail", () => {
  it("will not take a LINE receipt from someone who has not linked LINE, and will after linking", () => {
    const who = 3;
    expect(LINE_LINKED).not.toContain(who);
    expect(() => sendByLine(who, "rounding")).toThrow(/เชื่อมบัญชี LINE/);
    linkLine(who);
    const r = sendByLine(who, "rounding");
    expect(r).toMatchObject({ channel: "LINE", ownerId: who, status: "รอสร้างใบเบิก" });
    expect(r.reading?.origin).toBe("ตัวอย่าง");
  });

  it("splits an e-mail into one receipt per attachment and owns them by the sender", () => {
    const sender = employeeOf(4);
    const got = receiveEmail(sender.personal.email, ["tax-invoice", "faded"]);
    expect(got).toHaveLength(2);
    expect(got.every((r) => r.ownerId === 4 && r.status === "รอสร้างใบเบิก" && r.channel === "อีเมล")).toBe(true);
    expect(new Set(got.map((r) => r.no)).size).toBe(2);
  });

  it("parks receipts from a sender it does not know until accounting assigns them", () => {
    const [parked] = receiveEmail("billing@unknown-partner.example", ["tax-invoice"]);
    expect(parked).toMatchObject({ ownerId: null, status: "รอมอบหมาย", senderEmail: "billing@unknown-partner.example" });
    const assigned = assignReceipt(parked.no, 6, "วิภาดา ศรีสุข");
    expect(assigned).toMatchObject({ ownerId: 6, status: "รอสร้างใบเบิก", assignedBy: "วิภาดา ศรีสุข" });
    expect(assigned.assignedAt).toBeTruthy();
    expect(() => assignReceipt(parked.no, 1, "วิภาดา ศรีสุข")).toThrow(/รอมอบหมาย/);
  });
});

describe("the amounts on a claim", () => {
  it("keeps the receipt's amount when the unit price does not divide evenly", () => {
    const item = withAmount({ name: "ปากกา", qty: 3, unitSatang: 0, amountSatang: 0 }, 10000);
    expect(item).toEqual({ name: "ปากกา", qty: 3, unitSatang: 3333, amountSatang: 10000 });
    expect(withQty(item, 4)).toEqual({ name: "ปากกา", qty: 4, unitSatang: 2500, amountSatang: 10000 });
    expect(withQty(item, 0).qty).toBe(1);
  });
});

describe("sending a claim", () => {
  it("lists every missing field before a claim can be sent", () => {
    const empty: ClaimDraft = { employeeId: 1, date: "", merchant: "", category: "", purpose: "", receiptNo: "", items: [] };
    const errors = claimErrors(empty).join(" · ");
    for (const needed of [/วันที่/, /ร้านค้า/, /หมวด/, /วัตถุประสงค์/, /ใบเสร็จ/, /รายการ/]) expect(errors).toMatch(needed);
    const zero = { ...empty, date: "2026-09-20", merchant: "x", category: "เบ็ดเตล็ด" as const, purpose: "y", receiptNo: "RC-0005", items: [{ name: "a", qty: 1, unitSatang: 0, amountSatang: 0 }] };
    expect(claimErrors(zero)).toEqual([expect.stringMatching(/มากกว่า 0/)]);
  });

  it("logs สร้าง once and แก้ไข on every later save, under one claim number", () => {
    const r = upload(1, "audit.png", "fp-audit");
    const first = saveClaim(fullDraft(1, r), "สมชาย รักดี");
    expect(first.no).toMatch(/^EXP-2609-\d{4}$/);
    expect(first.status).toBe("ร่าง");
    const again = saveClaim({ ...fullDraft(1, r), no: first.no, purpose: "แก้วัตถุประสงค์" }, "สมชาย รักดี");
    expect(again.no).toBe(first.no);
    expect(again.purpose).toBe("แก้วัตถุประสงค์");
    expect(AUDIT.filter((a) => a.claimNo === first.no).map((a) => a.action).sort()).toEqual(["สร้าง", "แก้ไข"].sort());
  });

  it("refuses a second claim on the same receipt bytes, whatever the file is called", () => {
    const original = upload(5, "receipt.png", "fp-twice");
    const renamed = upload(5, "renamed-copy.png", "fp-twice");
    const a = saveClaim(fullDraft(5, original), "อนุชา มั่นคง");
    expect(submitClaim(a.no, "อนุชา มั่นคง").status).toBe("รออนุมัติ");
    const b = saveClaim(fullDraft(5, renamed), "อนุชา มั่นคง");
    expect(duplicateOf(b.no)?.no).toBe(a.no);
    expect(() => submitClaim(b.no, "อนุชา มั่นคง")).toThrow(new RegExp(`ใช้แล้วในใบเบิก ${a.no}`));
    expect(CLAIMS.find((c) => c.no === b.no)?.status).toBe("ร่าง");
  });

  it("lets two drafts share a receipt — only sending is refused", () => {
    const r = upload(7, "shared.png", "fp-drafts");
    const a = saveClaim(fullDraft(7, r), "ธีรศักดิ์ พูลทรัพย์");
    const b = saveClaim(fullDraft(7, r), "ธีรศักดิ์ พูลทรัพย์");
    expect(duplicateOf(a.no)).toBeUndefined();
    expect(duplicateOf(b.no)).toBeUndefined();
  });

  it("marks the receipt used on sending and locks the claim", () => {
    const r = upload(6, "lock.png", "fp-lock");
    const c = saveClaim(fullDraft(6, r), "กมลวรรณ ใจงาม");
    const sent = submitClaim(c.no, "กมลวรรณ ใจงาม");
    expect(sent.submittedAt).toBeTruthy();
    expect(RECEIPTS.find((x) => x.no === r.no)?.status).toBe("ใช้แล้ว");
    expect(() => saveClaim({ ...fullDraft(6, r), no: c.no }, "กมลวรรณ ใจงาม")).toThrow(/แก้ไขไม่ได้/);
    expect(AUDIT.filter((a) => a.claimNo === c.no).map((a) => a.action)).toContain("ส่ง");
  });

  it("refuses an incomplete claim and says what is missing", () => {
    const r = upload(4, "incomplete.png", "fp-incomplete");
    const c = saveClaim({ ...fullDraft(4, r), purpose: "" }, "ปรียา แก้วใส");
    expect(() => submitClaim(c.no, "ปรียา แก้วใส")).toThrow(/วัตถุประสงค์/);
  });
});

describe("approving a claim", () => {
  it("approves only a sent claim, and records the accounting officer as approver", () => {
    const r = upload(1, "approve.png", "fp-approve");
    const c = saveClaim(fullDraft(1, r), "สมชาย รักดี");
    expect(() => approveClaim(c.no)).toThrow(/รออนุมัติ/);
    submitClaim(c.no, "สมชาย รักดี");
    const ok = approveClaim(c.no);
    expect(ok).toMatchObject({ status: "อนุมัติแล้ว", approvedBy: APPROVER_ID });
    expect(ok.approvedAt).toBeTruthy();
    expect(employeeOf(APPROVER_ID).department).toBe("ฝ่ายบัญชี");
    expect(AUDIT.find((a) => a.claimNo === c.no && a.action === "อนุมัติ")?.actor).toBe(employeeOf(APPROVER_ID).name);
    expect(() => approveClaim(c.no)).toThrow(/รออนุมัติ/);
  });
});

describe("the seeded demo", () => {
  it("has every status and every channel, so each screen opens with something", () => {
    for (const s of ["ร่าง", "รออนุมัติ", "อนุมัติแล้ว"]) expect(CLAIMS.some((c) => c.status === s)).toBe(true);
    for (const ch of ["อัปโหลด", "LINE", "อีเมล"]) expect(RECEIPTS.some((r) => r.channel === ch)).toBe(true);
    expect(RECEIPTS.some((r) => r.status === "รอมอบหมาย")).toBe(true);
    expect(LINE_LINKED.length).toBeGreaterThanOrEqual(2);
  });

  it("only names people who are in the employee register, and only receipts that exist", () => {
    const ids = new Set(EMPLOYEES.map((e) => e.id));
    for (const c of CLAIMS) {
      expect(ids.has(c.employeeId)).toBe(true);
      expect(RECEIPTS.some((r) => r.no === c.receiptNo)).toBe(true);
    }
    for (const r of RECEIPTS) if (r.ownerId !== null) expect(ids.has(r.ownerId)).toBe(true);
  });

  it("keeps the samples apart from the seeded receipts, so a first try is never a duplicate", () => {
    const sampleFingerprints = new Set(Object.values(SAMPLES).map((s) => s.fingerprint));
    const seeded = RECEIPTS.filter((r) => SEED_RECEIPT_NOS.includes(r.no));
    expect(seeded.length).toBe(SEED_RECEIPT_NOS.length);
    expect(seeded.some((r) => sampleFingerprints.has(r.fingerprint))).toBe(false);
    const fresh = receiveSample(2, "tax-invoice", "อัปโหลด");
    const c = saveClaim({ ...draftFromReceipt(fresh, 2), category: "ค่าอุปกรณ์สำนักงาน", purpose: "ทดลอง" }, "วิภาดา ศรีสุข");
    expect(duplicateOf(c.no)).toBeUndefined();
  });

  it("fills a draft from a sample reading, flags included", () => {
    const r = receiveSample(3, "faded", "อัปโหลด");
    const d = draftFromReceipt(r, 3);
    expect(d.items.length).toBeGreaterThan(0);
    expect(r.reading?.needsReview).toEqual(expect.arrayContaining(["merchant", "date"]));
    const rounding = receiveSample(3, "rounding", "อัปโหลด");
    expect(rounding.reading?.items[0]).toMatchObject({ qty: 3, unitSatang: 3333, amountSatang: 10000 });
  });
});

/* ------------------------------------------------------------ accounting's side */

import { approvedBy, auditRows, queue, unassigned } from "../../demo/modules/exa/data";

describe("what accounting sees", () => {
  it("queues only sent claims, oldest first, and drops a claim once it is approved", () => {
    const q = queue();
    expect(q.every((c) => c.status === "รออนุมัติ")).toBe(true);
    expect(q.map((c) => c.submittedAt)).toEqual([...q.map((c) => c.submittedAt)].sort());
    const r = upload(2, "queue.png", "fp-queue");
    const c = saveClaim(fullDraft(2, r), "วิภาดา ศรีสุข");
    submitClaim(c.no, "วิภาดา ศรีสุข");
    expect(queue().map((x) => x.no)).toContain(c.no);
    approveClaim(c.no);
    expect(queue().map((x) => x.no)).not.toContain(c.no);
  });

  it("lists only receipts still waiting for an owner", () => {
    expect(unassigned().length).toBeGreaterThan(0);
    expect(unassigned().every((r) => r.status === "รอมอบหมาย" && r.ownerId === null)).toBe(true);
  });

  it("sums approved claims only — a claim still waiting does not count", () => {
    const software = () => approvedBy("category").find((x) => x.key === "ค่าบริการและซอฟต์แวร์")?.totalSatang ?? 0;
    const before = software();
    const r = upload(3, "software.png", "fp-software");
    const c = saveClaim({ ...fullDraft(3, r), category: "ค่าบริการและซอฟต์แวร์" }, "ณัฐพล ทองดี");
    submitClaim(c.no, "ณัฐพล ทองดี");
    expect(software()).toBe(before);
    approveClaim(c.no);
    expect(software()).toBe(before + 9000);
  });

  it("groups approved claims by the claimant's department and by the month on the receipt", () => {
    const warehouse = approvedBy("department").find((x) => x.key === employeeOf(3).department);
    expect(warehouse?.totalSatang).toBeGreaterThanOrEqual(9000);
    // The one August claim in the seed: ค่าทางด่วน 850.00 on 2026-08-27.
    expect(approvedBy("month").find((x) => x.key === "2026-08")).toMatchObject({ totalSatang: 85000, count: 1 });
  });

  it("filters the audit trail by action and by claim, newest first", () => {
    const approvals = auditRows({ action: "อนุมัติ" });
    expect(approvals.length).toBeGreaterThan(0);
    expect(approvals.every((a) => a.action === "อนุมัติ")).toBe(true);
    expect(approvals.map((a) => a.at)).toEqual([...approvals.map((a) => a.at)].sort().reverse());
    expect(auditRows({ claimNo: "EXP-2609-0001" }).map((a) => a.action).sort()).toEqual(["สร้าง", "ส่ง", "อนุมัติ"].sort());
  });
});
