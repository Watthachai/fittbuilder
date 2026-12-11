import { useState } from "react";
import { FileImage, Loader2, ScanText, UserPlus } from "lucide-react";
import { Badge, Button, Note } from "../ui";
import { Field, FormModal, money, notify, useData } from "../kit";
import { CONTACTS, EXPENSE_CATEGORIES, createContact, isSupplier, nextContactCode, thaiDate } from "../sl/data";
import { Pick } from "../sl/docs";
import type { Open } from "../sl/docs";
import { expenseFromReading, supplierFromReading } from "./data";
import { SAMPLE_BILL } from "./reader";
import type { BillReader, BillReading } from "./reader";

/**
 * นำเข้าบิลและใบเสร็จ — เลือกรูปหรือ PDF ของใบเสร็จ AI อ่านร้าน วันที่ เลขที่ และรายการ
 * แล้วเปิดฟอร์มบันทึกค่าใช้จ่ายที่กรอกไว้ให้ตรวจก่อนบันทึก
 */

const ACCEPT = "image/jpeg,image/png,image/webp,application/pdf";

export function BillImport({ read, open, onClose }: { read: BillReader; open: Open; onClose: () => void }) {
  useData();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [reading, setReading] = useState<BillReading | null>(null);
  const [contact, setContact] = useState("");
  const [category, setCategory] = useState("วัสดุสำนักงาน/เครื่องเขียน");
  const take = (r: BillReading) => {
    setReading(r);
    setContact(supplierFromReading(r).code);
  };
  const suggested = reading ? supplierFromReading(reading) : null;
  return (
    <FormModal open size="lg" title="นำเข้าบิลและใบเสร็จ" subtitle="AI อ่านใบเสร็จแล้วกรอกบันทึกค่าใช้จ่ายให้ ตรวจก่อนบันทึกทุกครั้ง" onClose={onClose}>
      <div className="space-y-4 text-[13px]">
        <div className="flex flex-wrap items-center gap-2">
          <label className={`inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2 font-medium dark:border-slate-700 ${busy ? "opacity-60" : "cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"}`}>
            {busy ? <Loader2 size={14} className="animate-spin" /> : <FileImage size={14} />}
            {busy ? "กำลังอ่านใบเสร็จ…" : "เลือกรูปหรือ PDF ใบเสร็จ"}
            <input
              type="file"
              accept={ACCEPT}
              disabled={busy}
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                if (file.size > 10 * 1024 * 1024) return setProblem("ไฟล์ต้องไม่เกิน 10 MB");
                setBusy(true);
                setProblem("");
                const answer = await read(file);
                setBusy(false);
                if (answer.ok) take(answer.reading);
                else setProblem(answer.message);
              }}
            />
          </label>
          <Button variant="ghost" icon={<ScanText size={14} />} disabled={busy} onClick={() => take(SAMPLE_BILL)}>
            ลองกับใบเสร็จตัวอย่าง
          </Button>
        </div>
        {problem && <Note tone="bad">{problem} — บันทึกค่าใช้จ่ายเองได้จากปุ่ม “บันทึกค่าใช้จ่าย”</Note>}
        {reading && suggested && (
          <div className="space-y-3">
            <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="font-semibold">{reading.merchant || "ไม่ทราบชื่อร้าน"}</span>
                <Badge tone={reading.origin === "AI" ? "accent" : "idle"}>{reading.origin === "AI" ? "อ่านด้วย AI" : "ใบเสร็จตัวอย่าง"}</Badge>
                {reading.needsReview.length > 0 && <Badge tone="warn">ควรตรวจ {reading.needsReview.join(" ")}</Badge>}
              </div>
              <p className="text-slate-500">
                เลขที่ {reading.receiptNo || "—"} · วันที่ {reading.date ? thaiDate(reading.date) : "อ่านไม่ได้"} · ยอดรวม {money(reading.totalSatang / 100)} บาท
                {suggested.taxId && ` · เลขผู้เสียภาษี ${suggested.taxId}`}
              </p>
              <ul className="mt-2 space-y-0.5">
                {reading.items.map((i, n) => (
                  <li key={n} className="flex justify-between gap-3">
                    <span className="min-w-0 truncate">
                      {i.name} × {i.qty}
                    </span>
                    <span className="tabular-nums">{money(i.amountSatang / 100)}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="ผู้จำหน่าย" hint={contact ? undefined : "ยังไม่มีในสมุดรายชื่อ — เลือกหรือสร้างจากชื่อร้าน"}>
                <Pick value={contact} onChange={setContact} options={[{ value: "", label: "— เลือกผู้จำหน่าย —" }, ...CONTACTS.filter(isSupplier).map((c) => ({ value: c.code, label: c.name }))]} />
              </Field>
              <Field label="หมวดหมู่ค่าใช้จ่าย">
                <Pick value={category} onChange={setCategory} options={EXPENSE_CATEGORIES.map((c) => ({ value: c.name, label: `${c.name} (${c.group})` }))} />
              </Field>
            </div>
            {!contact && suggested.name && (
              <Button
                variant="secondary"
                icon={<UserPlus size={14} />}
                onClick={() => {
                  const c = createContact({
                    code: nextContactCode("ผู้จำหน่าย"),
                    kind: "ผู้จำหน่าย",
                    entity: suggested.taxId ? "นิติบุคคล" : "บุคคลธรรมดา",
                    name: suggested.name,
                    taxId: suggested.taxId,
                    branch: suggested.taxId ? "สำนักงานใหญ่" : "",
                    address: "",
                    contactName: "",
                    phone: "",
                    email: "",
                    creditDays: 0,
                  });
                  setContact(c.code);
                  notify(`เพิ่ม ${c.name} ในสมุดรายชื่อแล้ว`);
                }}
              >
                สร้างผู้จำหน่าย “{suggested.name}”
              </Button>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={onClose}>
                ยกเลิก
              </Button>
              <Button
                onClick={() => {
                  onClose();
                  open({ kind: "form", docKind: "EXP", initial: expenseFromReading(reading, { contact, category }) });
                }}
              >
                เปิดฟอร์มบันทึกค่าใช้จ่าย
              </Button>
            </div>
          </div>
        )}
      </div>
    </FormModal>
  );
}
