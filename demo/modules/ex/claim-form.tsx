import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { CircleCheck, FileUp, Plus, Save, Send, Sparkles, Trash2, TriangleAlert } from "lucide-react";
import { Badge, Button, FIELD, Note, Timeline } from "../ui";
import { Drawer, Field, notify } from "../kit";
import { EMPLOYEES } from "../pa/data";
import {
  AUDIT, CATEGORIES, bahtOf, claimErrors, fileProblem, fingerprintOf, nameOf, receiptOf, receiveUpload, saveClaim,
  sentClaimOnFingerprint, submitClaim, suggestCategory, totalOf, withAmount, withQty,
} from "./data";
import type { Claim, ClaimDraft, ClaimStatus } from "./data";
import { JournalCard } from "./journal";
import { ReceiptView } from "./receipt-view";

/**
 * Check a claim against its receipt, side by side: the paper on the left, what
 * will be paid on the right. Two columns from 1024 px, one above the other below.
 *
 * A claim that has been sent is shown the same way, read-only — accounting
 * reviews it in this very form, with an approve button handed in.
 */

export const STATUS_TONE: Record<ClaimStatus, "warn" | "info" | "ok"> = { ร่าง: "warn", รออนุมัติ: "info", อนุมัติแล้ว: "ok" };

const PICK_CATEGORY = "เลือกหมวด";

const Flag = () => (
  <span className="ml-1.5 inline-flex items-center gap-1 rounded-md bg-amber-100 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
    <TriangleAlert size={11} />
    โปรดตรวจทาน
  </span>
);

export function ClaimForm({
  open,
  draft,
  claim,
  readOnly = false,
  onClose,
  actions,
}: {
  open: boolean;
  /** What the form starts from — a new draft, or an existing claim's fields. */
  draft: ClaimDraft;
  /** The saved claim, when there is one. */
  claim?: Claim;
  readOnly?: boolean;
  onClose: () => void;
  /** Extra buttons in the footer — accounting's "อนุมัติ". */
  actions?: ReactNode;
}) {
  const [d, setD] = useState<ClaimDraft>(draft);
  const [errors, setErrors] = useState<string[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const receipt = receiptOf(d.receiptNo);
  const review = claim ? [] : (receipt.reading?.needsReview ?? []);
  const total = totalOf(d.items);
  const twin = sentClaimOnFingerprint(receipt.fingerprint, claim?.no);
  const locked = readOnly || (claim !== undefined && claim.status !== "ร่าง");
  const suggested = suggestCategory(receipt.reading);
  const set = (patch: Partial<ClaimDraft>) => setD((x) => ({ ...x, ...patch }));
  const setItem = (i: number, next: ClaimDraft["items"][number]) => set({ items: d.items.map((it, j) => (j === i ? next : it)) });

  const save = (): Claim | null => {
    try {
      const saved = saveClaim(d, nameOf(d.employeeId));
      set({ no: saved.no });
      return saved;
    } catch (e) {
      notify((e as Error).message, "bad");
      return null;
    }
  };

  const saveDraft = () => {
    const saved = save();
    if (saved) {
      notify(`บันทึกฉบับร่าง ${saved.no} แล้ว`);
      onClose();
    }
  };

  const send = () => {
    const problems = claimErrors(d);
    setErrors(problems);
    if (problems.length) return;
    const saved = save();
    if (!saved) return;
    try {
      submitClaim(saved.no, nameOf(d.employeeId));
      notify(`ส่งใบเบิก ${saved.no} ให้ฝ่ายบัญชีแล้ว`);
      onClose();
    } catch (e) {
      setErrors([(e as Error).message]);
    }
  };

  /** "เปลี่ยนไฟล์": the claim moves to a new receipt from the person's own machine. */
  const changeFile = async (file: File | undefined) => {
    if (!file) return;
    const problem = fileProblem(file.type, file.size);
    if (problem) {
      notify(problem, "bad");
      return;
    }
    const fingerprint = await fingerprintOf(await file.arrayBuffer());
    const next = receiveUpload(d.employeeId, { name: file.name, type: file.type, size: file.size, url: URL.createObjectURL(file) }, fingerprint);
    set({ receiptNo: next.no });
    notify(`แนบไฟล์ ${file.name} แทนแล้ว`);
  };

  const trail = claim ? AUDIT.filter((a) => a.claimNo === claim.no) : [];
  const origin = receipt.reading?.origin;

  const footer = (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="text-[13px] text-slate-500 dark:text-slate-400">
        ยอดเบิก <span className="text-[15px] font-semibold tabular-nums text-slate-900 dark:text-slate-50">{bahtOf(total)}</span> บาท
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="ghost" onClick={onClose}>
          {locked ? "ปิด" : "ยกเลิก"}
        </Button>
        {!locked && (
          <>
            <Button variant="secondary" icon={<Save size={15} />} onClick={saveDraft}>
              บันทึกร่าง
            </Button>
            <Button variant="primary" icon={<Send size={15} />} onClick={send} disabled={twin !== undefined}>
              ส่งใบเบิก
            </Button>
          </>
        )}
        {actions}
      </div>
    </div>
  );

  return (
    <Drawer
      open={open}
      title={claim ? `ใบเบิก ${claim.no}` : "สร้างใบเบิกค่าใช้จ่าย"}
      subtitle={locked ? "อ่านอย่างเดียว · ตรวจรายการคู่กับใบเสร็จ" : "ตรวจข้อมูลคู่กับใบเสร็จก่อนส่งให้ฝ่ายบัญชี"}
      onClose={onClose}
      width="max-w-6xl"
      footer={footer}
    >
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-2">
          <ReceiptView key={receipt.no} receipt={receipt} highlight={review} />
          {!locked && (
            <>
              <input
                ref={fileInput}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                className="hidden"
                onChange={(e) => void changeFile(e.target.files?.[0])}
              />
              <Button variant="secondary" icon={<FileUp size={15} />} onClick={() => fileInput.current?.click()}>
                เปลี่ยนไฟล์
              </Button>
            </>
          )}
        </div>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {claim && (
              <Badge tone={STATUS_TONE[claim.status]} dot>
                {claim.status}
              </Badge>
            )}
            {origin === "AI" && <Badge tone="accent" icon={<Sparkles size={12} />}>อ่านด้วย AI</Badge>}
            {origin === "ตัวอย่าง" && <Badge tone="idle">ผลอ่านตัวอย่าง</Badge>}
            {!origin && <Badge tone="idle">กรอกเอง</Badge>}
            <span className="text-[12px] text-slate-500 dark:text-slate-400">ใบเสร็จ {receipt.no}</span>
          </div>

          {twin && (
            <Note tone="bad">
              ใบเสร็จนี้ถูกใช้แล้วในใบเบิก <strong>{twin.no}</strong> ({twin.status}) ส่งซ้ำไม่ได้ เพื่อกันการจ่ายเงินซ้ำจากใบเสร็จเดียวกัน
            </Note>
          )}
          {errors.length > 0 && (
            <Note tone="bad">
              {errors.map((e) => (
                <div key={e}>• {e}</div>
              ))}
            </Note>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="ผู้ขอเบิก">
              <select
                className={FIELD}
                value={d.employeeId}
                disabled={locked}
                onChange={(e) => set({ employeeId: Number(e.target.value) })}
              >
                {EMPLOYEES.filter((e) => e.status !== "ลาออก").map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name} · {e.department}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="วันที่ตามใบเสร็จ">
              <span className="flex items-center">
                <input type="date" className={FIELD + " w-full"} value={d.date} disabled={locked} onChange={(e) => set({ date: e.target.value })} />
                {review.includes("date") && <Flag />}
              </span>
            </Field>
            <Field label="ร้านค้า / ผู้ให้บริการ">
              <span className="flex items-center">
                <input className={FIELD + " w-full"} value={d.merchant} disabled={locked} placeholder="เช่น ร้านเครื่องเขียนตัวอย่าง" onChange={(e) => set({ merchant: e.target.value })} />
                {review.includes("merchant") && <Flag />}
              </span>
            </Field>
            <Field label="หมวดค่าใช้จ่าย" hint={!locked && suggested !== "" && d.category === suggested ? "เลือกให้จากรายการในใบเสร็จ เปลี่ยนได้" : undefined}>
              <select
                className={FIELD}
                value={d.category || PICK_CATEGORY}
                disabled={locked}
                onChange={(e) => set({ category: e.target.value === PICK_CATEGORY ? "" : (e.target.value as ClaimDraft["category"]) })}
              >
                {[PICK_CATEGORY, ...CATEGORIES].map((c) => (
                  <option key={c} value={c} disabled={c === PICK_CATEGORY}>
                    {c}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <Field label="วัตถุประสงค์การเบิก">
            <textarea className={FIELD + " min-h-[64px] w-full"} value={d.purpose} disabled={locked} placeholder="ใช้จ่ายเพื่ออะไร" onChange={(e) => set({ purpose: e.target.value })} />
          </Field>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[13px] font-semibold text-slate-800 dark:text-slate-100">
                รายการ
                {review.includes("รายการ") && <Flag />}
              </span>
              {!locked && (
                <Button variant="ghost" icon={<Plus size={14} />} onClick={() => set({ items: [...d.items, { name: "", qty: 1, unitSatang: 0, amountSatang: 0 }] })}>
                  เพิ่มรายการ
                </Button>
              )}
            </div>
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-[13px]">
                <thead className="bg-slate-50 text-left text-[11.5px] text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2">รายการ</th>
                    <th className="w-16 px-2 py-2 text-right">จำนวน</th>
                    <th className="w-24 px-2 py-2 text-right">ราคาต่อหน่วย</th>
                    <th className="w-28 px-2 py-2 text-right">รวม (บาท)</th>
                    {!locked && <th className="w-8" />}
                  </tr>
                </thead>
                <tbody>
                  {d.items.map((it, i) => (
                    <tr key={i} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="px-2 py-1.5">
                        <input className={FIELD + " w-full py-1.5"} value={it.name} disabled={locked} onChange={(e) => setItem(i, { ...it, name: e.target.value })} />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="number"
                          min={1}
                          className={FIELD + " w-full py-1.5 text-right"}
                          value={it.qty}
                          disabled={locked}
                          onChange={(e) => setItem(i, withQty(it, Number(e.target.value)))}
                        />
                      </td>
                      <td className="px-2 py-1.5 text-right tabular-nums text-slate-500">{bahtOf(it.unitSatang)}</td>
                      <td className="px-2 py-1.5">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          className={FIELD + " w-full py-1.5 text-right tabular-nums"}
                          value={it.amountSatang / 100}
                          disabled={locked}
                          onChange={(e) => setItem(i, withAmount(it, Math.round((Number(e.target.value) || 0) * 100)))}
                        />
                      </td>
                      {!locked && (
                        <td className="pr-2">
                          <button
                            title="ลบรายการ"
                            className="grid size-7 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                            onClick={() => set({ items: d.items.filter((_, j) => j !== i) })}
                          >
                            <Trash2 size={14} />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                  {d.items.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-3 py-4 text-center text-slate-400">
                        ยังไม่มีรายการ
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <p className="mt-1.5 text-[11.5px] text-slate-500 dark:text-slate-400">
              ยอดรวมของแต่ละรายการคือยอดตามใบเสร็จ ราคาต่อหน่วยคำนวณจากยอดนั้น จึงไม่คลาดเคลื่อนเมื่อหารไม่ลงตัว
              {receipt.reading && receipt.reading.totalSatang !== total && (
                <span className="text-amber-700 dark:text-amber-300"> · ยอดตามใบเสร็จ {bahtOf(receipt.reading.totalSatang)} บาท</span>
              )}
            </p>
          </div>

          {claim?.status === "อนุมัติแล้ว" && <JournalCard claim={claim} />}

          {trail.length > 0 && (
            <div>
              <div className="mb-2 text-[13px] font-semibold text-slate-800 dark:text-slate-100">ประวัติการทำรายการ</div>
              <Timeline
                groups={[...new Set(trail.map((a) => a.at.slice(0, 10)))].map((day) => ({
                  heading: day,
                  items: trail
                    .filter((a) => a.at.startsWith(day))
                    .map((a) => ({
                      time: a.at.slice(11) || "—",
                      avatar: a.action === "อนุมัติ" ? <CircleCheck size={16} className="text-emerald-500" /> : undefined,
                      body: (
                        <span>
                          <strong>{a.action}</strong> โดย {a.actor}
                        </span>
                      ),
                      detail: a.note,
                    })),
                }))}
              />
            </div>
          )}
        </div>
      </div>
    </Drawer>
  );
}
