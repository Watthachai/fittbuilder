import { useState } from "react";
import { Download, Plus } from "lucide-react";
import { Badge, Button, FIELD, Note, Segmented } from "../ui";
import { DataTable, Field, FormModal, downloadCsv, money, notify, useData } from "../kit";
import type { Column } from "../kit";
import {
  BANKS, DEPARTMENTS, EMPLOYEES, EMPLOYMENT_TYPES, MOVEMENTS, PREFIXES, TAX_CONDITIONS, TODAY, adjustSalary, changePosition, departmentOf, employeeErrors,
  employeeOf, fullName, hireEmployee, passProbation, payText, resign, serviceText, thaiDate, updateEmployee,
} from "./data";
import type { Employee, EmployeeInput, MovementKind, PayType } from "./data";
import { ActionMenu, Check, Num, Pick, Txt } from "./inputs";

/**
 * รายชื่อพนักงาน — ทะเบียน ฟอร์มข้อมูลพนักงาน แฟ้มพนักงาน และคำสั่งความเคลื่อนไหว
 * (ผ่านทดลองงาน ปรับเงินเดือน เปลี่ยนตำแหน่ง ลาออก)
 */

const blank = (): EmployeeInput => ({
  prefix: "นาย", firstName: "", lastName: "", firstNameEn: "", lastNameEn: "", nickname: "", idCard: "", birthDate: "", phone: "", email: "", address: "",
  department: DEPARTMENTS[0]?.code ?? "", position: "", startDate: TODAY, probationDays: 119, employmentType: "พนักงานประจำ",
  payType: "รายเดือน", salary: 0, dayRate: 0, sso: true, pvdRate: 0, taxCondition: "หัก ณ ที่จ่าย",
  spouse: false, children: 0, otherAllowance: 0, bankName: BANKS[0], bankAccount: "",
});

const toInput = (e: Employee): EmployeeInput => {
  const { code: _c, probationEnd: _p, probationPassed: _pp, status: _s, endDate: _e, endReason: _r, ...rest } = e;
  return { ...rest };
};

export const stateOf = (e: Employee) => (e.status === "ลาออก" ? "ลาออก" : e.probationPassed ? "ทำงานอยู่" : "ทดลองงาน");
export function StateBadge({ e }: { e: Employee }) {
  const s = stateOf(e);
  return (
    <Badge tone={s === "ลาออก" ? "idle" : s === "ทดลองงาน" ? "warn" : "ok"} dot>
      {s}
    </Badge>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
      <p className="text-[13px] font-semibold text-slate-700 dark:text-slate-200">{title}</p>
      {children}
    </div>
  );
}

export function EmployeeForm({ code, onClose, onSaved }: { code?: string; onClose: () => void; onSaved: (code: string) => void }) {
  const was = code ? employeeOf(code) : undefined;
  const [f, setF] = useState<EmployeeInput>(was ? toInput(was) : blank());
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (patch: Partial<EmployeeInput>) => setF((x) => ({ ...x, ...patch }));
  const save = () => {
    const e = employeeErrors(was ? { ...f, department: was.department, position: was.position, salary: was.salary, dayRate: was.dayRate, payType: was.payType, startDate: was.startDate } : f, was?.code);
    setErrors(e);
    if (Object.keys(e).length) return;
    try {
      const saved = was ? updateEmployee(was.code, f) : hireEmployee(f);
      notify(was ? `บันทึกข้อมูล ${fullName(saved)} แล้ว` : `รับ ${fullName(saved)} เข้าทำงานแล้ว (${saved.code})`);
      onSaved(saved.code);
    } catch (err) {
      setErrors({ firstName: err instanceof Error ? err.message : "บันทึกไม่สำเร็จ" });
    }
  };
  return (
    <FormModal open size="xl" title={was ? `แก้ไขข้อมูล ${fullName(was)}` : "เพิ่มพนักงาน"} subtitle={was ? "เงินเดือน ตำแหน่ง และแผนก เปลี่ยนจากเมนูความเคลื่อนไหวเพื่อเก็บประวัติ" : "รหัสพนักงานออกให้เมื่อบันทึก"} onClose={onClose}>
      <div className="space-y-4">
        <Section title="ข้อมูลส่วนตัว">
          <div className="grid gap-3 sm:grid-cols-4">
            <Field label="คำนำหน้า">
              <Pick value={f.prefix} onChange={(v) => set({ prefix: v })} options={PREFIXES.map((p) => ({ value: p, label: p }))} />
            </Field>
            <Field label="ชื่อ" error={errors.firstName}>
              <Txt value={f.firstName} onChange={(v) => set({ firstName: v })} error={!!errors.firstName} />
            </Field>
            <Field label="นามสกุล">
              <Txt value={f.lastName} onChange={(v) => set({ lastName: v })} error={!!errors.firstName} />
            </Field>
            <Field label="ชื่อเล่น">
              <Txt value={f.nickname} onChange={(v) => set({ nickname: v })} />
            </Field>
            <Field label="ชื่อ (อังกฤษ)">
              <Txt value={f.firstNameEn} onChange={(v) => set({ firstNameEn: v })} />
            </Field>
            <Field label="นามสกุล (อังกฤษ)">
              <Txt value={f.lastNameEn} onChange={(v) => set({ lastNameEn: v })} />
            </Field>
            <Field label="เลขบัตรประชาชน" error={errors.idCard}>
              <Txt value={f.idCard} onChange={(v) => set({ idCard: v })} error={!!errors.idCard} placeholder="13 หลัก" />
            </Field>
            <Field label="วันเกิด">
              <Txt type="date" value={f.birthDate} onChange={(v) => set({ birthDate: v })} />
            </Field>
            <Field label="โทรศัพท์">
              <Txt value={f.phone} onChange={(v) => set({ phone: v })} />
            </Field>
            <Field label="อีเมล">
              <Txt value={f.email} onChange={(v) => set({ email: v })} />
            </Field>
            <div className="sm:col-span-2">
              <Field label="ที่อยู่">
                <Txt value={f.address} onChange={(v) => set({ address: v })} />
              </Field>
            </div>
          </div>
        </Section>

        <Section title="การจ้างงาน">
          {was ? (
            <Note tone="info">
              {departmentOf(was.department)?.name} · {was.position} · เริ่มงาน {thaiDate(was.startDate)} · {was.payType} {payText(was)} บาท
            </Note>
          ) : (
            <div className="grid gap-3 sm:grid-cols-4">
              <Field label="แผนก" error={errors.department}>
                <Pick value={f.department} onChange={(v) => set({ department: v })} options={DEPARTMENTS.map((d) => ({ value: d.code, label: d.name }))} />
              </Field>
              <Field label="ตำแหน่ง" error={errors.position}>
                <Txt value={f.position} onChange={(v) => set({ position: v })} error={!!errors.position} />
              </Field>
              <Field label="วันเริ่มงาน" error={errors.startDate}>
                <Txt type="date" value={f.startDate} onChange={(v) => set({ startDate: v })} />
              </Field>
              <Field label="ทดลองงาน (วัน)" hint="0 = ไม่มีทดลองงาน">
                <Num value={f.probationDays} onChange={(v) => set({ probationDays: v })} min={0} step="1" />
              </Field>
              <Field label="ประเภทการจ้าง">
                <Pick value={f.employmentType} onChange={(v) => set({ employmentType: v as EmployeeInput["employmentType"] })} options={EMPLOYMENT_TYPES.map((t) => ({ value: t, label: t }))} />
              </Field>
              <Field label="ประเภทค่าจ้าง">
                <Pick value={f.payType} onChange={(v) => set({ payType: v as PayType })} options={["รายเดือน", "รายวัน"].map((t) => ({ value: t, label: t }))} />
              </Field>
              <Field label={f.payType === "รายเดือน" ? "เงินเดือน (บาท)" : "ค่าจ้างต่อวัน (บาท)"} error={errors.salary}>
                <Num value={f.payType === "รายเดือน" ? f.salary : f.dayRate} onChange={(v) => set(f.payType === "รายเดือน" ? { salary: v } : { dayRate: v })} min={0} error={!!errors.salary} />
              </Field>
            </div>
          )}
        </Section>

        <Section title="ประกันสังคม กองทุน และภาษี">
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="flex items-end pb-2">
              <Check checked={f.sso} onChange={(v) => set({ sso: v })} label="อยู่ในระบบประกันสังคม" />
            </div>
            <Field label="สะสมกองทุนสำรองเลี้ยงชีพ (%)" error={errors.pvdRate} hint="0 = ไม่เป็นสมาชิก">
              <Num value={f.pvdRate} onChange={(v) => set({ pvdRate: v })} min={0} />
            </Field>
            <Field label="เงื่อนไขการหักภาษี">
              <Pick value={f.taxCondition} onChange={(v) => set({ taxCondition: v as EmployeeInput["taxCondition"] })} options={TAX_CONDITIONS.map((t, i) => ({ value: t, label: `(${i + 1}) ${t}` }))} />
            </Field>
            <div className="flex items-end pb-2">
              <Check checked={f.spouse} onChange={(v) => set({ spouse: v })} label="ลดหย่อนคู่สมรส" />
            </div>
            <Field label="บุตรที่ลดหย่อนได้ (คน)" error={errors.children}>
              <Num value={f.children} onChange={(v) => set({ children: v })} min={0} step="1" />
            </Field>
            <Field label="ลดหย่อนอื่นต่อปี (บาท)" hint="เช่น เบี้ยประกันชีวิต ดอกเบี้ยบ้าน">
              <Num value={f.otherAllowance} onChange={(v) => set({ otherAllowance: v })} min={0} />
            </Field>
          </div>
        </Section>

        <Section title="บัญชีรับเงินเดือน">
          <div className="grid gap-3 sm:grid-cols-4">
            <Field label="ธนาคาร">
              <Pick value={f.bankName} onChange={(v) => set({ bankName: v })} options={BANKS.map((b) => ({ value: b, label: b }))} />
            </Field>
            <Field label="เลขที่บัญชี" error={errors.bankAccount}>
              <Txt value={f.bankAccount} onChange={(v) => set({ bankAccount: v })} error={!!errors.bankAccount} />
            </Field>
          </div>
        </Section>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button onClick={save}>{was ? "บันทึกการแก้ไข" : "เพิ่มพนักงาน"}</Button>
        </div>
      </div>
    </FormModal>
  );
}

export type MoveAct = { kind: Exclude<MovementKind, "รับเข้าทำงาน">; employee: string };

export function MoveDialog({ act, onClose }: { act: MoveAct; onClose: () => void }) {
  const e = employeeOf(act.employee)!;
  const [date, setDate] = useState(act.kind === "ผ่านทดลองงาน" ? e.probationEnd : TODAY);
  const [amount, setAmount] = useState(e.payType === "รายเดือน" ? e.salary : e.dayRate);
  const [department, setDepartment] = useState(e.department);
  const [position, setPosition] = useState(e.position);
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState("");
  const run = () => {
    try {
      if (act.kind === "ผ่านทดลองงาน") passProbation(e.code, date);
      if (act.kind === "ปรับเงินเดือน") adjustSalary(e.code, date, amount, note);
      if (act.kind === "เปลี่ยนตำแหน่ง") changePosition(e.code, date, department, position, note);
      if (act.kind === "ลาออก") resign(e.code, date, note);
      notify(`บันทึก${act.kind}ของ ${fullName(e)} แล้ว`, act.kind === "ลาออก" ? "warn" : "ok");
      onClose();
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "บันทึกไม่สำเร็จ");
    }
  };
  return (
    <FormModal open title={`${act.kind} · ${fullName(e)}`} subtitle={`${e.code} · ${departmentOf(e.department)?.name} · ${e.position}`} onClose={onClose}>
      <div className="space-y-3">
        <Field label="วันที่มีผล">
          <Txt type="date" value={date} onChange={setDate} />
        </Field>
        {act.kind === "ปรับเงินเดือน" && (
          <Field label={e.payType === "รายเดือน" ? "เงินเดือนใหม่ (บาท)" : "ค่าจ้างต่อวันใหม่ (บาท)"} hint={`เดิม ${payText(e)} บาท`}>
            <Num value={amount} onChange={setAmount} min={0} />
          </Field>
        )}
        {act.kind === "เปลี่ยนตำแหน่ง" && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="แผนก">
              <Pick value={department} onChange={setDepartment} options={DEPARTMENTS.map((d) => ({ value: d.code, label: d.name }))} />
            </Field>
            <Field label="ตำแหน่ง">
              <Txt value={position} onChange={setPosition} />
            </Field>
          </div>
        )}
        {act.kind === "ผ่านทดลองงาน" ? (
          <Note tone="info">ครบทดลองงาน {thaiDate(e.probationEnd)} · เปลี่ยนเป็น{e.employmentType}</Note>
        ) : (
          <Field label={act.kind === "ลาออก" ? "เหตุผลที่ลาออก" : "หมายเหตุ"}>
            <Txt value={note} onChange={setNote} placeholder={act.kind === "ลาออก" ? "เช่น ได้งานใหม่" : "ไม่บังคับ"} />
          </Field>
        )}
        {act.kind === "ลาออก" && <Note tone="warn">หลังวันลาออก พนักงานไม่อยู่ในรอบเงินเดือนถัดไป รอบเดือนที่ลาออกคิดตามวันที่ยังทำงาน</Note>}
        {problem && <Note tone="bad">{problem}</Note>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button variant={act.kind === "ลาออก" ? "danger" : "primary"} onClick={run}>
            บันทึก{act.kind}
          </Button>
        </div>
      </div>
    </FormModal>
  );
}

export const moveSteps = (e: Employee, act: (a: MoveAct) => void) =>
  e.status === "ลาออก"
    ? []
    : [
        ...(!e.probationPassed ? [{ label: "ผ่านทดลองงาน", run: () => act({ kind: "ผ่านทดลองงาน", employee: e.code }) }] : []),
        { label: "ปรับเงินเดือน", run: () => act({ kind: "ปรับเงินเดือน", employee: e.code }) },
        { label: "เปลี่ยนตำแหน่ง/ย้ายแผนก", run: () => act({ kind: "เปลี่ยนตำแหน่ง", employee: e.code }) },
        { label: "บันทึกลาออก", run: () => act({ kind: "ลาออก", employee: e.code }), danger: true },
      ];

export function EmployeeRecord({ code, onEdit, act }: { code: string; onEdit: () => void; act: (a: MoveAct) => void }) {
  useData();
  const e = employeeOf(code)!;
  const moves = MOVEMENTS.filter((m) => m.employee === code).sort((a, b) => b.date.localeCompare(a.date));
  const row = (label: string, value: React.ReactNode) => (
    <>
      <dt className="text-slate-500">{label}</dt>
      <dd>{value || "—"}</dd>
    </>
  );
  return (
    <div className="space-y-3 text-[13px]">
      <div className="flex flex-wrap items-center gap-2">
        <StateBadge e={e} />
        <span className="text-slate-500">อายุงาน {serviceText(e.startDate, e.endDate ?? TODAY)}</span>
        <div className="ml-auto flex gap-2">
          {moveSteps(e, act).length > 0 && <ActionMenu label="ความเคลื่อนไหว" steps={moveSteps(e, act)} />}
          <Button variant="secondary" onClick={onEdit}>
            แก้ไขข้อมูล
          </Button>
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          {row("ชื่อ (อังกฤษ)", `${e.firstNameEn} ${e.lastNameEn}`.trim())}
          {row("ชื่อเล่น", e.nickname)}
          {row("เลขบัตรประชาชน", <span className="tabular-nums">{e.idCard}</span>)}
          {row("วันเกิด", e.birthDate && thaiDate(e.birthDate))}
          {row("โทรศัพท์", e.phone)}
          {row("อีเมล", e.email)}
          {row("ธนาคาร", `${e.bankName} ${e.bankAccount}`)}
        </dl>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          {row("แผนก", departmentOf(e.department)?.name)}
          {row("ตำแหน่ง", e.position)}
          {row("เริ่มงาน", thaiDate(e.startDate))}
          {row("ทดลองงาน", e.probationPassed ? "ผ่านแล้ว" : `ถึง ${thaiDate(e.probationEnd)}`)}
          {row("ค่าจ้าง", `${e.payType} ${payText(e)} บาท`)}
          {row("ประกันสังคม", e.sso ? "อยู่ในระบบ" : "ไม่อยู่ในระบบ")}
          {row("กองทุนสำรองเลี้ยงชีพ", e.pvdRate ? `สะสม ${e.pvdRate}%` : "ไม่เป็นสมาชิก")}
          {row("ภาษี", `${e.taxCondition}${e.spouse ? " · คู่สมรส" : ""}${e.children ? ` · บุตร ${e.children} คน` : ""}${e.otherAllowance ? ` · ลดหย่อนอื่น ${money(e.otherAllowance)}` : ""}`)}
          {e.endDate && row("ลาออก", `${thaiDate(e.endDate)} · ${e.endReason}`)}
        </dl>
      </div>
      <p className="text-[12px] text-slate-500">ความเคลื่อนไหว</p>
      <ol className="space-y-1.5 border-l border-slate-200 pl-4 dark:border-slate-700">
        {moves.map((m, i) => (
          <li key={i}>
            <span className="tabular-nums text-slate-500">{thaiDate(m.date)}</span> · <span className="font-medium">{m.kind}</span>
            {m.from && ` จาก ${m.from}`}
            {m.to && ` → ${m.to}`}
            {m.note && <span className="text-slate-500"> ({m.note})</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}

const TABS = ["ทำงานอยู่", "ทดลองงาน", "รายเดือน", "รายวัน", "ลาออก"];

export function PeopleSection() {
  useData();
  const [tab, setTab] = useState("ทำงานอยู่");
  const [dept, setDept] = useState("");
  const [q, setQ] = useState("");
  const [form, setForm] = useState<{ code?: string } | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [act, setAct] = useState<MoveAct | null>(null);
  const inTab = (e: Employee, t: string) =>
    t === "ลาออก" ? e.status === "ลาออก" : e.status === "ทำงานอยู่" && (t === "ทำงานอยู่" || (t === "ทดลองงาน" ? !e.probationPassed : e.payType === t));
  const needle = q.trim().toLowerCase();
  const rows = EMPLOYEES.filter((e) => inTab(e, tab) && (!dept || e.department === dept)).filter(
    (e) => !needle || [e.code, e.firstName, e.lastName, e.nickname, e.position, e.idCard, e.firstNameEn, e.lastNameEn].some((x) => x.toLowerCase().includes(needle)),
  );
  const columns: Column<Employee>[] = [
    { key: "code", header: "รหัส", cell: (e) => <span className="tabular-nums text-slate-500">{e.code}</span>, sort: (a, b) => a.code.localeCompare(b.code) },
    {
      key: "name",
      header: "ชื่อ-นามสกุล",
      cell: (e) => (
        <div>
          <p className="font-medium">{fullName(e)}</p>
          {e.nickname && <p className="text-[12px] text-slate-500">({e.nickname})</p>}
        </div>
      ),
      sort: (a, b) => a.firstName.localeCompare(b.firstName),
    },
    { key: "dept", header: "แผนก", cell: (e) => departmentOf(e.department)?.name },
    { key: "pos", header: "ตำแหน่ง", cell: (e) => e.position },
    { key: "start", header: "วันเริ่มงาน", cell: (e) => thaiDate(e.startDate), sort: (a, b) => a.startDate.localeCompare(b.startDate) },
    { key: "pay", header: "ค่าจ้าง", align: "right", cell: (e) => <span className="tabular-nums">{payText(e)}</span>, sort: (a, b) => a.salary + a.dayRate * 26 - (b.salary + b.dayRate * 26) },
    { key: "state", header: "สถานะ", cell: (e) => <StateBadge e={e} /> },
  ];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented options={TABS} value={tab} onChange={setTab} counts={Object.fromEntries(TABS.map((t) => [t, EMPLOYEES.filter((e) => inTab(e, t)).length]))} />
        <select className={FIELD + " ml-auto w-48"} value={dept} onChange={(e) => setDept(e.target.value)}>
          <option value="">ทุกแผนก</option>
          {DEPARTMENTS.map((d) => (
            <option key={d.code} value={d.code}>
              {d.name}
            </option>
          ))}
        </select>
        <input className={FIELD + " w-full max-w-56"} placeholder="ค้นหาชื่อ รหัส ตำแหน่ง" value={q} onChange={(e) => setQ(e.target.value)} />
        <Button
          variant="secondary"
          icon={<Download size={14} />}
          onClick={() =>
            downloadCsv(
              `รายชื่อพนักงาน-${TODAY}.csv`,
              ["รหัส", "คำนำหน้า", "ชื่อ", "นามสกุล", "ชื่อเล่น", "เลขบัตรประชาชน", "แผนก", "ตำแหน่ง", "วันเริ่มงาน", "ประเภทค่าจ้าง", "ค่าจ้าง", "ธนาคาร", "เลขที่บัญชี", "สถานะ"],
              rows.map((e) => [e.code, e.prefix, e.firstName, e.lastName, e.nickname, e.idCard, departmentOf(e.department)?.name ?? "", e.position, e.startDate, e.payType, e.payType === "รายเดือน" ? e.salary : e.dayRate, e.bankName, e.bankAccount, stateOf(e)]),
            )
          }
        >
          ส่งออก Excel
        </Button>
        <Button icon={<Plus size={14} />} onClick={() => setForm({})}>
          เพิ่มพนักงาน
        </Button>
      </div>
      <DataTable
        rows={rows}
        columns={columns}
        getId={(e) => e.code}
        onOpen={(e) => setViewing(e.code)}
        trailing={(e) => <ActionMenu steps={[{ label: "ดูแฟ้มพนักงาน", run: () => setViewing(e.code) }, { label: "แก้ไขข้อมูล", run: () => setForm({ code: e.code }) }, ...moveSteps(e, setAct)]} />}
        empty="ไม่พบพนักงานที่ตรงกับเงื่อนไข"
      />
      {form && (
        <EmployeeForm
          code={form.code}
          onClose={() => setForm(null)}
          onSaved={(c) => {
            setForm(null);
            setViewing(c);
          }}
        />
      )}
      <FormModal open={viewing !== null} size="lg" title={viewing ? `${viewing} ${fullName(employeeOf(viewing)!)}` : ""} onClose={() => setViewing(null)}>
        {viewing && (
          <EmployeeRecord
            code={viewing}
            onEdit={() => {
              setForm({ code: viewing });
              setViewing(null);
            }}
            act={(a) => {
              setViewing(null);
              setAct(a);
            }}
          />
        )}
      </FormModal>
      {act && <MoveDialog act={act} onClose={() => setAct(null)} />}
    </div>
  );
}
