import { useState } from "react";
import { Download, FileUp, Plus, UserPlus } from "lucide-react";
import { Badge, Button, FIELD, Note, Segmented } from "../ui";
import { DataTable, Field, FormModal, downloadCsv, money, notify, useData } from "../kit";
import type { Column } from "../kit";
import { CONTACTS, CONTACT_FIELDS, CONTACT_KINDS, DOCS, KIND_LABEL, TODAY, contactErrors, contactOf, createContact, docTotals, importContacts, nextContactCode, outstanding, previewContacts, thaiDate, updateContact } from "./data";
import type { Contact, ContactKind } from "./data";
import { Area, Num, Pick, StatusBadge, Txt, has } from "./docs";
import type { Open } from "./docs";
import { ImportWizard } from "./importer";

/** แบบฟอร์มนำเข้ารายชื่อ: หัวตารางตามช่องข้อมูล และตัวอย่างสองแถว */
const CONTACT_SAMPLE: string[][] = [
  CONTACT_FIELDS.map((f) => f.label),
  ["ลูกค้า", "นิติบุคคล", "", "บริษัท ตัวอย่างนำเข้า จำกัด", "0105565012341", "สำนักงานใหญ่", "88 ถนนตัวอย่าง แขวงตัวอย่าง เขตตัวอย่าง กรุงเทพมหานคร 10110", "คุณนำเข้า", "02-111-2222", "import@example.com", "30"],
  ["ผู้จำหน่าย", "บุคคลธรรมดา", "", "นายช่าง ตัวอย่าง", "3100100123451", "", "9 หมู่ 1 ตำบลตัวอย่าง อำเภอเมือง นนทบุรี 11000", "", "081-000-0000", "", "15"],
];

/**
 * สมุดรายชื่อ — ลูกค้าและผู้จำหน่ายในที่เดียว เพราะรายเดียวกันอาจเป็นทั้งสองฝั่ง
 * และเอกสารทุกใบพิมพ์ชื่อ ที่อยู่ เลขผู้เสียภาษี และสาขาจากแฟ้มนี้
 */

const receivable = (code: string) => DOCS.filter((d) => d.contact === code && d.kind === "IV").reduce((n, d) => n + outstanding(d.no), 0);
const payable = (code: string) => DOCS.filter((d) => d.contact === code && (d.kind === "RI" || d.kind === "EXP")).reduce((n, d) => n + outstanding(d.no), 0);

const BANKS = ["", "กสิกรไทย", "ไทยพาณิชย์", "กรุงเทพ", "กรุงไทย", "กรุงศรีอยุธยา", "ทหารไทยธนชาต", "ออมสิน", "ยูโอบี", "ซีไอเอ็มบี ไทย"];

export function ContactFormModal({ code, kind, onClose, onSaved }: { code?: string; kind?: ContactKind; onClose: () => void; onSaved: (code: string) => void }) {
  const was = code ? contactOf(code) : undefined;
  const startKind = was?.kind ?? kind ?? "ลูกค้า";
  const [c, setC] = useState<Contact>(
    was
      ? { ...was }
      : { code: nextContactCode(startKind), kind: startKind, entity: "นิติบุคคล", name: "", taxId: "", branch: "สำนักงานใหญ่", address: "", contactName: "", phone: "", email: "", creditDays: 30, bank: "", note: "" },
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const branchNo = c.branch.startsWith("สาขาที่ ") ? c.branch.slice(8) : "";
  const set = (patch: Partial<Contact>) => setC((x) => ({ ...x, ...patch }));
  const [bankName, ...rest] = (c.bank ?? "").split(" ");
  const save = () => {
    const next = { ...c, taxId: c.taxId.replace(/[-\s]/g, "") };
    const e = contactErrors(next, was?.code);
    if (c.branch !== "สำนักงานใหญ่" && !/^\d{5}$/.test(branchNo)) e.branch = "เลขที่สาขา 5 หลัก เช่น 00001";
    setErrors(e);
    if (has(e)) return;
    const saved = was ? updateContact(was.code, next) : createContact(next);
    notify(`${was ? "บันทึก" : "เพิ่ม"}ผู้ติดต่อ ${saved.code} ${saved.name} แล้ว`);
    onSaved(saved.code);
  };
  return (
    <FormModal open size="lg" title={was ? `แก้ไขผู้ติดต่อ ${was.code}` : "สร้างรายชื่อผู้ติดต่อ"} subtitle="ข้อมูลตามหนังสือรับรอง ใช้พิมพ์ลงเอกสารทุกใบ" onClose={onClose}>
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="space-y-3">
          <p className="text-[12.5px] font-semibold text-slate-500">ข้อมูลผู้ติดต่อ</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="ประเภทผู้ติดต่อ">
              <Pick value={c.entity} onChange={(v) => set({ entity: v as Contact["entity"] })} options={[{ value: "นิติบุคคล", label: "นิติบุคคล" }, { value: "บุคคลธรรมดา", label: "บุคคลธรรมดา" }]} />
            </Field>
            <Field label="ประเภท">
              <Pick value={c.kind} onChange={(v) => set({ kind: v as ContactKind, code: was ? c.code : nextContactCode(v as ContactKind) })} options={CONTACT_KINDS.map((k) => ({ value: k, label: k }))} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="รหัสผู้ติดต่อ" error={errors.code}>
              <Txt value={c.code} onChange={(v) => set({ code: v })} error={!!errors.code} />
            </Field>
            <Field label="เครดิต (วัน)" error={errors.creditDays}>
              <Num value={c.creditDays} onChange={(v) => set({ creditDays: v })} min={0} step="1" />
            </Field>
          </div>
          <Field label={c.entity === "นิติบุคคล" ? "ชื่อธุรกิจ" : "ชื่อ-นามสกุล"} error={errors.name}>
            <Txt value={c.name} onChange={(v) => set({ name: v })} placeholder={c.entity === "นิติบุคคล" ? "บริษัท ตัวอย่าง จำกัด" : "นายสมชาย ใจดี"} error={!!errors.name} />
          </Field>
          <Field label="เลขประจำตัวผู้เสียภาษี" hint="13 หลัก — ตรวจหลักตรวจสอบให้" error={errors.taxId}>
            <Txt value={c.taxId} onChange={(v) => set({ taxId: v })} placeholder="0105561234567" error={!!errors.taxId} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="สำนักงาน/สาขา">
              <Pick value={c.branch === "สำนักงานใหญ่" ? "สำนักงานใหญ่" : "สาขา"} onChange={(v) => set({ branch: v === "สำนักงานใหญ่" ? "สำนักงานใหญ่" : "สาขาที่ 00001" })} options={[{ value: "สำนักงานใหญ่", label: "สำนักงานใหญ่" }, { value: "สาขา", label: "สาขา" }]} />
            </Field>
            {c.branch !== "สำนักงานใหญ่" && (
              <Field label="เลขที่สาขา" error={errors.branch}>
                <Txt value={branchNo} onChange={(v) => set({ branch: `สาขาที่ ${v}` })} placeholder="00001" error={!!errors.branch} />
              </Field>
            )}
          </div>
          <Field label="ที่อยู่">
            <Area value={c.address} onChange={(v) => set({ address: v })} placeholder="เลขที่ ถนน แขวง/ตำบล เขต/อำเภอ จังหวัด รหัสไปรษณีย์" />
          </Field>
        </div>
        <div className="space-y-3">
          <p className="text-[12.5px] font-semibold text-slate-500">รายละเอียดผู้ติดต่อ</p>
          <Field label="ชื่อผู้ติดต่อ">
            <Txt value={c.contactName} onChange={(v) => set({ contactName: v })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="เบอร์โทร">
              <Txt value={c.phone} onChange={(v) => set({ phone: v })} />
            </Field>
            <Field label="อีเมล">
              <Txt type="email" value={c.email} onChange={(v) => set({ email: v })} />
            </Field>
          </div>
          <p className="pt-2 text-[12.5px] font-semibold text-slate-500">ข้อมูลธนาคาร</p>
          <div className="grid grid-cols-2 gap-3">
            <Field label="ธนาคาร">
              <Pick value={bankName ?? ""} onChange={(v) => set({ bank: v ? `${v} ${rest.join(" ")}`.trim() : "" })} options={BANKS.map((b) => ({ value: b, label: b || "— ไม่ระบุ —" }))} />
            </Field>
            <Field label="เลขที่บัญชี">
              <Txt value={rest.join(" ")} onChange={(v) => set({ bank: `${bankName ?? ""} ${v}`.trim() })} placeholder="123-4-56789-0" />
            </Field>
          </div>
          <Field label="หมายเหตุ">
            <Area value={c.note ?? ""} onChange={(v) => set({ note: v })} rows={2} />
          </Field>
        </div>
      </div>
      <div className="mt-4 flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
        <Button variant="secondary" onClick={onClose}>
          ปิดหน้าต่าง
        </Button>
        <Button onClick={save} icon={<UserPlus size={14} />}>
          บันทึกแล้วปิด
        </Button>
      </div>
    </FormModal>
  );
}

function ContactRecord({ code, open, onEdit }: { code: string; open: Open; onEdit: () => void }) {
  useData();
  const c = contactOf(code)!;
  const docs = DOCS.filter((d) => d.contact === code).sort((a, b) => b.date.localeCompare(a.date));
  return (
    <div className="space-y-4 text-[13px]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[18px] font-semibold">{c.name}</p>
          <p className="text-slate-500">
            {c.code} · {c.kind} · {c.entity} · เครดิต {c.creditDays} วัน
          </p>
        </div>
        <Button variant="secondary" onClick={onEdit}>
          แก้ไขข้อมูล
        </Button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 p-3 leading-relaxed dark:border-slate-700">
          <p>{c.address || "—"}</p>
          <p className="text-slate-500">
            เลขประจำตัวผู้เสียภาษี {c.taxId || "—"} · {c.branch}
          </p>
          <p className="text-slate-500">
            {c.contactName || "—"} · {c.phone || "—"} · {c.email || "—"}
          </p>
          {c.bank && <p className="text-slate-500">บัญชี {c.bank}</p>}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
            <p className="text-[12px] text-slate-500">ยอดค้างรับ</p>
            <p className="text-[18px] font-semibold tabular-nums">{money(receivable(code))}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-slate-800/50">
            <p className="text-[12px] text-slate-500">ยอดค้างจ่าย</p>
            <p className="text-[18px] font-semibold tabular-nums">{money(payable(code))}</p>
          </div>
        </div>
      </div>
      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
        {docs.length === 0 && <p className="p-3 text-slate-500">ยังไม่มีเอกสาร</p>}
        {docs.map((d) => (
          <button key={d.no} type="button" onClick={() => open({ kind: "view", no: d.no })} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50">
            <span className="w-24 tabular-nums text-slate-500">{thaiDate(d.date)}</span>
            <span className="w-40 font-medium tabular-nums">{d.no}</span>
            <span className="flex-1 truncate text-slate-500">{KIND_LABEL[d.kind]}</span>
            <span className="tabular-nums">{money(docTotals(d).total)}</span>
            <StatusBadge d={d} />
          </button>
        ))}
      </div>
    </div>
  );
}

export function ContactsSection({ open }: { open: Open }) {
  useData();
  const [kind, setKind] = useState("แสดงทั้งหมด");
  const [q, setQ] = useState("");
  const [viewing, setViewing] = useState<string | null>(null);
  const [form, setForm] = useState<{ code?: string } | null>(null);
  const [importing, setImporting] = useState(false);
  const needle = q.trim().toLowerCase();
  const rows = CONTACTS.filter(
    (c) =>
      (kind === "แสดงทั้งหมด" || c.kind === kind) &&
      (!needle || [c.code, c.name, c.contactName, c.phone, c.email, c.taxId].some((t) => t.toLowerCase().includes(needle))),
  );
  const columns: Column<Contact>[] = [
    { key: "code", header: "รหัส", cell: (c) => <span className="tabular-nums text-slate-500">{c.code}</span>, sort: (a, b) => a.code.localeCompare(b.code) },
    { key: "name", header: "ชื่อ", cell: (c) => <span className="font-medium">{c.name}</span>, sort: (a, b) => a.name.localeCompare(b.name) },
    { key: "contact", header: "ชื่อผู้ติดต่อ", cell: (c) => c.contactName || "—" },
    { key: "phone", header: "เบอร์ติดต่อ", cell: (c) => c.phone || "—" },
    { key: "email", header: "อีเมล", cell: (c) => c.email || "—" },
    { key: "kind", header: "ประเภท", cell: (c) => <Badge tone={c.kind === "ผู้จำหน่าย" ? "accent" : c.kind === "ลูกค้า" ? "info" : "ok"}>{c.kind}</Badge> },
    { key: "bal", header: "ค้างรับ/ค้างจ่าย", align: "right", cell: (c) => <span className="tabular-nums">{money(receivable(c.code) || payable(c.code))}</span>, sort: (a, b) => receivable(a.code) + payable(a.code) - receivable(b.code) - payable(b.code) },
  ];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          options={["แสดงทั้งหมด", ...CONTACT_KINDS]}
          value={kind}
          onChange={setKind}
          counts={{ แสดงทั้งหมด: CONTACTS.length, ...Object.fromEntries(CONTACT_KINDS.map((k) => [k, CONTACTS.filter((c) => c.kind === k).length])) }}
        />
        <input className={FIELD + " ml-auto max-w-64"} placeholder="ค้นหาชื่อ เลขผู้เสียภาษี เบอร์" value={q} onChange={(e) => setQ(e.target.value)} />
        <Button
          variant="secondary"
          icon={<Download size={14} />}
          onClick={() =>
            downloadCsv(
              `สมุดรายชื่อ-${TODAY}.csv`,
              ["รหัส", "ประเภท", "ชื่อ", "เลขประจำตัวผู้เสียภาษี", "สาขา", "ที่อยู่", "ผู้ติดต่อ", "โทร", "อีเมล", "เครดิต (วัน)", "บัญชีธนาคาร"],
              rows.map((c) => [c.code, c.kind, c.name, c.taxId, c.branch, c.address, c.contactName, c.phone, c.email, c.creditDays, c.bank ?? ""]),
            )
          }
        >
          ส่งออก Excel
        </Button>
        <Button variant="secondary" icon={<FileUp size={14} />} onClick={() => setImporting(true)}>
          นำเข้ารายชื่อ
        </Button>
        <Button icon={<Plus size={14} />} onClick={() => setForm({})}>
          สร้างผู้ติดต่อ
        </Button>
      </div>
      {importing && (
        <ImportWizard<Contact>
          title="นำเข้ารายชื่อจาก Excel"
          fields={CONTACT_FIELDS}
          template="แบบฟอร์มนำเข้ารายชื่อ.csv"
          sample={CONTACT_SAMPLE}
          preview={previewContacts}
          columns={[
            { label: "รหัส", cell: (c) => c.code },
            { label: "ประเภท", cell: (c) => c.kind },
            { label: "ชื่อ", cell: (c) => c.name },
            { label: "เลขประจำตัวผู้เสียภาษี", cell: (c) => c.taxId || "—" },
            { label: "สาขา", cell: (c) => c.branch || "—" },
            { label: "เครดิต (วัน)", cell: (c) => String(c.creditDays) },
          ]}
          onImport={importContacts}
          onClose={() => setImporting(false)}
        />
      )}
      <DataTable rows={rows} columns={columns} getId={(c) => c.code} onOpen={(c) => setViewing(c.code)} empty="ไม่พบผู้ติดต่อที่ตรงกับเงื่อนไข" />
      {CONTACTS.length > 0 && <Note tone="info">กดชื่อเพื่อดูเอกสารทั้งหมดของรายนั้น ยอดค้างรับและค้างจ่ายคิดจากเอกสารที่ยังไม่ชำระ</Note>}
      <FormModal open={viewing !== null} size="lg" title="ผู้ติดต่อ" onClose={() => setViewing(null)}>
        {viewing && (
          <ContactRecord
            code={viewing}
            open={(a) => {
              setViewing(null);
              open(a);
            }}
            onEdit={() => {
              setForm({ code: viewing });
              setViewing(null);
            }}
          />
        )}
      </FormModal>
      {form && (
        <ContactFormModal
          code={form.code}
          onClose={() => setForm(null)}
          onSaved={(code) => {
            setForm(null);
            setViewing(code);
          }}
        />
      )}
    </div>
  );
}
