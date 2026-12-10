import { useState } from "react";
import { Download, Pencil, Plus, Upload, Users } from "lucide-react";
import { Badge, Button, FIELD, Note, Segmented } from "../ui";
import { DataTable, Field, FormModal, downloadCsv, notify, useData } from "../kit";
import type { Column } from "../kit";
import {
  DEPARTMENTS, EMPLOYEES, IMPORT_HEADER, MOVEMENTS, TODAY, createDepartment, departmentOf, employeeOf, fullName, importEmployees, payText, previewImport, thaiDate,
  updateDepartment,
} from "./data";
import type { Department, EmployeeInput, Movement } from "./data";
import { Pick, Txt } from "./inputs";

/**
 * โครงสร้างองค์กร ความเคลื่อนไหวพนักงาน และนำเข้าข้อมูลพนักงานจากไฟล์
 */

function DepartmentForm({ code, onClose }: { code?: string; onClose: () => void }) {
  const was = code ? departmentOf(code) : undefined;
  const [d, setD] = useState<Omit<Department, "code">>({ name: was?.name ?? "", parent: was?.parent ?? "", head: was?.head ?? "" });
  const [problem, setProblem] = useState("");
  const staff = EMPLOYEES.filter((e) => e.status === "ทำงานอยู่");
  return (
    <FormModal open title={was ? `แก้ไข${was.name}` : "เพิ่มแผนก"} onClose={onClose}>
      <div className="space-y-3">
        <Field label="ชื่อแผนก">
          <Txt value={d.name} onChange={(v) => setD({ ...d, name: v })} placeholder="เช่น ฝ่ายการตลาด" />
        </Field>
        <Field label="สังกัด">
          <Pick value={d.parent} onChange={(v) => setD({ ...d, parent: v })} options={[{ value: "", label: "— ระดับบนสุด —" }, ...DEPARTMENTS.filter((x) => x.code !== code).map((x) => ({ value: x.code, label: x.name }))]} />
        </Field>
        <Field label="หัวหน้าแผนก">
          <Pick value={d.head} onChange={(v) => setD({ ...d, head: v })} options={[{ value: "", label: "— ยังไม่กำหนด —" }, ...staff.map((e) => ({ value: e.code, label: `${e.code} · ${fullName(e)}` }))]} />
        </Field>
        {problem && <Note tone="bad">{problem}</Note>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button
            onClick={() => {
              try {
                const saved = was ? updateDepartment(was.code, d) : createDepartment(d);
                notify(`บันทึก${saved.name}แล้ว`);
                onClose();
              } catch (e) {
                setProblem(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
              }
            }}
          >
            {was ? "บันทึก" : "เพิ่มแผนก"}
          </Button>
        </div>
      </div>
    </FormModal>
  );
}

export function OrgSection() {
  useData();
  const [form, setForm] = useState<{ code?: string } | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const staff = (code: string) => EMPLOYEES.filter((e) => e.department === code && e.status === "ทำงานอยู่");
  const tree = (parent: string, depth: number): Department[] => DEPARTMENTS.filter((d) => d.parent === parent).flatMap((d) => [{ ...d, depth } as Department & { depth: number }, ...tree(d.code, depth + 1)]);
  const rows = tree("", 0) as (Department & { depth: number })[];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-[13px] text-slate-500">
          {DEPARTMENTS.length} แผนก · พนักงานที่ทำงานอยู่ {EMPLOYEES.filter((e) => e.status === "ทำงานอยู่").length} คน
        </p>
        <Button className="ml-auto" icon={<Plus size={14} />} onClick={() => setForm({})}>
          เพิ่มแผนก
        </Button>
      </div>
      <div className="space-y-2">
        {rows.map((d) => {
          const people = staff(d.code);
          const head = d.head ? employeeOf(d.head) : undefined;
          return (
            <div key={d.code} style={{ marginLeft: d.depth * 28 }} className="rounded-xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
              <div className="flex flex-wrap items-center gap-3 px-4 py-3">
                <Users size={16} className="text-slate-400" />
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{d.name}</p>
                  <p className="text-[12px] text-slate-500">หัวหน้า {head ? `${fullName(head)} · ${head.position}` : "ยังไม่กำหนด"}</p>
                </div>
                <Badge tone="info">{people.length} คน</Badge>
                <Button variant="ghost" onClick={() => setOpen(open === d.code ? null : d.code)}>
                  {open === d.code ? "ซ่อนรายชื่อ" : "ดูรายชื่อ"}
                </Button>
                <Button variant="ghost" icon={<Pencil size={14} />} onClick={() => setForm({ code: d.code })}>
                  แก้ไข
                </Button>
              </div>
              {open === d.code && (
                <div className="divide-y divide-slate-100 border-t border-slate-100 text-[13px] dark:divide-slate-800 dark:border-slate-800">
                  {people.length === 0 && <p className="px-4 py-2 text-slate-500">ยังไม่มีพนักงาน</p>}
                  {people.map((e) => (
                    <div key={e.code} className="flex items-center gap-3 px-4 py-2">
                      <span className="w-20 tabular-nums text-slate-500">{e.code}</span>
                      <span className="flex-1">{fullName(e)}</span>
                      <span className="w-48 text-slate-500">{e.position}</span>
                      <span className="w-28 text-right tabular-nums">{payText(e)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {form && <DepartmentForm code={form.code} onClose={() => setForm(null)} />}
    </div>
  );
}

const KINDS = ["ทั้งหมด", "รับเข้าทำงาน", "ผ่านทดลองงาน", "ปรับเงินเดือน", "เปลี่ยนตำแหน่ง", "ลาออก"];

export function MovementsSection() {
  useData();
  const [kind, setKind] = useState("ทั้งหมด");
  const [year, setYear] = useState(TODAY.slice(0, 4));
  const years = [...new Set(MOVEMENTS.map((m) => m.date.slice(0, 4)))].sort().reverse();
  const rows = MOVEMENTS.filter((m) => (kind === "ทั้งหมด" || m.kind === kind) && (!year || m.date.startsWith(year)))
    .map((m, i) => ({ ...m, id: `${m.date}-${m.employee}-${i}` }))
    .sort((a, b) => b.date.localeCompare(a.date));
  const columns: Column<Movement & { id: string }>[] = [
    { key: "date", header: "วันที่มีผล", cell: (m) => thaiDate(m.date), sort: (a, b) => a.date.localeCompare(b.date) },
    { key: "who", header: "พนักงาน", cell: (m) => `${m.employee} · ${fullName(employeeOf(m.employee)!)}` },
    { key: "kind", header: "รายการ", cell: (m) => <Badge tone={m.kind === "ลาออก" ? "bad" : m.kind === "รับเข้าทำงาน" ? "ok" : "info"}>{m.kind}</Badge> },
    { key: "from", header: "จาก", cell: (m) => <span className="text-slate-500">{m.from || "—"}</span> },
    { key: "to", header: "เป็น", cell: (m) => m.to || "—" },
    { key: "note", header: "หมายเหตุ", cell: (m) => <span className="text-slate-500">{m.note || "—"}</span> },
  ];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented options={KINDS} value={kind} onChange={setKind} counts={Object.fromEntries(KINDS.map((k) => [k, MOVEMENTS.filter((m) => (k === "ทั้งหมด" || m.kind === k) && (!year || m.date.startsWith(year))).length]))} />
        <select className={FIELD + " ml-auto w-36"} value={year} onChange={(e) => setYear(e.target.value)}>
          <option value="">ทุกปี</option>
          {years.map((y) => (
            <option key={y} value={y}>
              ปี {Number(y) + 543}
            </option>
          ))}
        </select>
        <Button
          variant="secondary"
          icon={<Download size={14} />}
          onClick={() => downloadCsv(`ความเคลื่อนไหวพนักงาน-${TODAY}.csv`, ["วันที่มีผล", "รหัส", "ชื่อ", "รายการ", "จาก", "เป็น", "หมายเหตุ"], rows.map((m) => [m.date, m.employee, fullName(employeeOf(m.employee)!), m.kind, m.from, m.to, m.note]))}
        >
          ส่งออก Excel
        </Button>
      </div>
      <DataTable rows={rows} columns={columns} getId={(m) => m.id} empty="ไม่มีความเคลื่อนไหวในเงื่อนไขนี้" />
      <Note tone="info">บันทึกความเคลื่อนไหวใหม่จากเมนู ⋯ ในรายชื่อพนักงาน: ผ่านทดลองงาน ปรับเงินเดือน เปลี่ยนตำแหน่ง/ย้ายแผนก และลาออก</Note>
    </div>
  );
}

const SAMPLE = [
  IMPORT_HEADER.join(","),
  "นาย,สมชาย,ตัวอย่าง,1103700099999,ฝ่ายคลังสินค้าและจัดส่ง,พนักงานคลัง,2026-10-01,รายวัน,420,กรุงไทย,234-5-67890-1",
  "นางสาว,สมหญิง,ตัวอย่าง,1103700099981,ฝ่ายขาย,พนักงานขาย,2026-10-01,รายเดือน,19000,กสิกรไทย,345-6-78901-2",
].join("\n");

export function ImportSection() {
  useData();
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<ReturnType<typeof previewImport> | null>(null);
  const check = (t: string) => {
    setText(t);
    setPreview(t.trim() ? previewImport(t) : null);
  };
  return (
    <div className="space-y-4">
      <ol className="grid gap-3 sm:grid-cols-3">
        {[
          ["ดาวน์โหลดแบบฟอร์ม", "ไฟล์ CSV เปิดด้วย Excel ได้ มีหัวตารางและตัวอย่าง 2 แถว"],
          ["กรอกข้อมูลพนักงาน", "แผนกต้องตรงกับชื่อในโครงสร้างองค์กร วันที่เป็น ปปปป-ดด-วว (ค.ศ.)"],
          ["อัปโหลดแล้วตรวจ", "ระบบตรวจทุกแถว แถวที่ผิดบอกเหตุผล นำเข้าเฉพาะแถวที่ผ่าน"],
        ].map(([t, d], i) => (
          <li key={t} className="rounded-xl border border-slate-200 p-3 text-[13px] dark:border-slate-700">
            <p className="font-semibold">
              {i + 1}. {t}
            </p>
            <p className="text-slate-500">{d}</p>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          icon={<Download size={14} />}
          onClick={() => {
            const [head, ...body] = SAMPLE.split("\n");
            downloadCsv("แบบฟอร์มนำเข้าพนักงาน.csv", head.split(","), body.map((l) => l.split(",")));
          }}
        >
          ดาวน์โหลดแบบฟอร์ม
        </Button>
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2 text-[13px] font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
          <Upload size={14} />
          เลือกไฟล์ CSV
          <input
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) check(await file.text());
              e.target.value = "";
            }}
          />
        </label>
        <Button variant="ghost" onClick={() => check(SAMPLE)}>
          ลองด้วยข้อมูลตัวอย่าง
        </Button>
      </div>
      <Field label="หรือวางข้อมูลจาก Excel (คั่นด้วยจุลภาค)">
        <textarea className={FIELD + " w-full font-mono text-[12px]"} rows={5} value={text} onChange={(e) => check(e.target.value)} placeholder={IMPORT_HEADER.join(",")} />
      </Field>
      {preview && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-[13px]">
            <Badge tone="ok">พร้อมนำเข้า {preview.rows.length} แถว</Badge>
            {preview.errors.length > 0 && <Badge tone="bad">มีปัญหา {preview.errors.length} แถว</Badge>}
            <Button
              className="ml-auto"
              disabled={!preview.rows.length}
              onClick={() => {
                const added = importEmployees(preview.rows);
                notify(`นำเข้าพนักงาน ${added.length} คนแล้ว (${added[0].code}–${added.at(-1)!.code})`);
                check("");
              }}
            >
              นำเข้า {preview.rows.length} คน
            </Button>
          </div>
          {preview.errors.length > 0 && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-[13px] text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              {preview.errors.map((e) => (
                <p key={e.row}>
                  แถวที่ {e.row}: {e.message}
                </p>
              ))}
            </div>
          )}
          {preview.rows.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
              <table className="w-full text-[13px]">
                <thead className="bg-slate-50 text-[12px] text-slate-500 dark:bg-slate-800/60">
                  <tr>
                    {["ชื่อ", "เลขบัตรประชาชน", "แผนก", "ตำแหน่ง", "เริ่มงาน", "ค่าจ้าง", "บัญชี"].map((h) => (
                      <th key={h} className="px-3 py-2 text-left font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((r: EmployeeInput) => (
                    <tr key={r.idCard} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="px-3 py-1.5">{fullName(r)}</td>
                      <td className="px-3 py-1.5 tabular-nums">{r.idCard}</td>
                      <td className="px-3 py-1.5">{departmentOf(r.department)?.name}</td>
                      <td className="px-3 py-1.5">{r.position}</td>
                      <td className="px-3 py-1.5">{thaiDate(r.startDate)}</td>
                      <td className="px-3 py-1.5 tabular-nums">
                        {r.payType} {payText(r)}
                      </td>
                      <td className="px-3 py-1.5">
                        {r.bankName} {r.bankAccount}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
