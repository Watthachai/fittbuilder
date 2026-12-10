import { useState } from "react";
import { Download, Plus } from "lucide-react";
import { Badge, Button, FIELD, Note, Segmented } from "../ui";
import { ConfirmDialog, DataTable, Field, FormModal, downloadCsv, notify, useData } from "../kit";
import type { Column } from "../kit";
import { DEPARTMENTS, EMPLOYEES, departmentOf, employeeOf, fullName, thaiDate } from "../pe/data";
import { ActionMenu, Check, Pick, Txt } from "../pe/inputs";
import { LEAVE_TYPES, REQUESTS, TODAY, approveLeave, balanceOf, cancelLeave, rejectLeave, requestLeave, typeOf, workingDays } from "./data";
import type { LeaveRequest, LeaveStatus } from "./data";

/**
 * รายละเอียดการลา (ใบลา อนุมัติ ไม่อนุมัติ ยกเลิก) และวันลาคงเหลือรายคน
 */

export const leaveTone = (s: LeaveStatus) => (s === "อนุมัติ" ? "ok" : s === "รออนุมัติ" ? "warn" : s === "ไม่อนุมัติ" ? "bad" : "idle");

export function RequestForm({ onClose, employee: start }: { onClose: () => void; employee?: string }) {
  const staff = EMPLOYEES.filter((e) => e.status === "ทำงานอยู่");
  const [employee, setEmployee] = useState(start ?? staff[0]?.code ?? "");
  const [type, setType] = useState(LEAVE_TYPES[0].code);
  const [from, setFrom] = useState(TODAY);
  const [to, setTo] = useState(TODAY);
  const [half, setHalf] = useState(false);
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState("");
  const t = typeOf(type)!;
  const b = employee ? balanceOf(employee, type, from) : null;
  const days = half ? 0.5 : from <= to ? workingDays(from, to) : 0;
  return (
    <FormModal open title="บันทึกใบลา" subtitle="นับเฉพาะวันทำงาน จันทร์–ศุกร์ ไม่รวมวันหยุดบริษัท" onClose={onClose}>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="พนักงาน">
            <Pick value={employee} onChange={setEmployee} options={staff.map((e) => ({ value: e.code, label: `${e.code} · ${fullName(e)}` }))} />
          </Field>
          <Field label="ประเภทการลา">
            <Pick
              value={type}
              onChange={(v) => {
                setType(v);
                if (!typeOf(v)?.halfDay) setHalf(false);
              }}
              options={LEAVE_TYPES.filter((x) => x.active).map((x) => ({ value: x.code, label: `${x.name}${x.paid ? "" : " (ไม่รับค่าจ้าง)"}` }))}
            />
          </Field>
          <Field label="ตั้งแต่">
            <Txt
              type="date"
              value={from}
              onChange={(v) => {
                setFrom(v);
                if (v > to || half) setTo(v);
              }}
            />
          </Field>
          <Field label="ถึง">
            <Txt type="date" value={half ? from : to} onChange={setTo} />
          </Field>
        </div>
        {t.halfDay && <Check checked={half} onChange={(v) => (setHalf(v), v && setTo(from))} label="ลาครึ่งวัน" />}
        <Field label="เหตุผล">
          <Txt value={reason} onChange={setReason} placeholder="ไม่บังคับ" />
        </Field>
        <Note tone="info">
          ลา {days} วันทำงาน · {t.name}
          {b && (b.left === null ? " ไม่จำกัดวัน" : ` สิทธิ์ ${b.entitled} วัน ใช้ไป ${b.used} รออนุมัติ ${b.pending} คงเหลือ ${b.left} วัน`)}
          {t.note && ` · ${t.note}`}
        </Note>
        {problem && <Note tone="bad">{problem}</Note>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button
            onClick={() => {
              try {
                const r = requestLeave({ employee, type, from, to: half ? from : to, half, reason });
                notify(`บันทึกใบลา ${r.no} แล้ว รออนุมัติ`);
                onClose();
              } catch (e) {
                setProblem(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
              }
            }}
          >
            บันทึกใบลา
          </Button>
        </div>
      </div>
    </FormModal>
  );
}

const STATES = ["ทั้งหมด", "รออนุมัติ", "อนุมัติ", "ไม่อนุมัติ", "ยกเลิก"];

export function RequestsSection() {
  useData();
  const [tab, setTab] = useState("ทั้งหมด");
  const [type, setType] = useState("");
  const [creating, setCreating] = useState(false);
  const [deciding, setDeciding] = useState<{ no: string; mode: "reject" | "cancel" } | null>(null);
  const [note, setNote] = useState("");
  const rows = REQUESTS.filter((r) => (tab === "ทั้งหมด" || r.status === tab) && (!type || r.type === type)).sort((a, b) => b.from.localeCompare(a.from));
  const run = (f: () => void, said: string) => {
    try {
      f();
      notify(said);
    } catch (e) {
      notify(e instanceof Error ? e.message : "ทำรายการไม่สำเร็จ", "warn");
    }
  };
  const columns: Column<LeaveRequest>[] = [
    { key: "no", header: "เลขที่", cell: (r) => <span className="tabular-nums text-slate-500">{r.no}</span> },
    { key: "who", header: "พนักงาน", cell: (r) => <div><p className="font-medium">{fullName(employeeOf(r.employee)!)}</p><p className="text-[12px] text-slate-500">{departmentOf(employeeOf(r.employee)!.department)?.name}</p></div> },
    { key: "type", header: "ประเภท", cell: (r) => typeOf(r.type)?.name },
    { key: "when", header: "วันที่ลา", cell: (r) => (r.from === r.to ? thaiDate(r.from) : `${thaiDate(r.from)} – ${thaiDate(r.to)}`) + (r.half ? " (ครึ่งวัน)" : ""), sort: (a, b) => a.from.localeCompare(b.from) },
    { key: "days", header: "วัน", align: "right", cell: (r) => <span className="tabular-nums">{r.days}</span> },
    { key: "reason", header: "เหตุผล", cell: (r) => <span className="text-slate-500">{r.reason || "—"}{r.decisionNote ? ` · ${r.decisionNote}` : ""}</span> },
    { key: "status", header: "สถานะ", cell: (r) => <Badge tone={leaveTone(r.status)} dot>{r.status}</Badge> },
  ];
  const pending = REQUESTS.filter((r) => r.status === "รออนุมัติ");
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented options={STATES} value={tab} onChange={setTab} counts={Object.fromEntries(STATES.map((s) => [s, REQUESTS.filter((r) => s === "ทั้งหมด" || r.status === s).length]))} />
        <select className={FIELD + " ml-auto w-52"} value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">ทุกประเภท</option>
          {LEAVE_TYPES.map((t) => (
            <option key={t.code} value={t.code}>
              {t.name}
            </option>
          ))}
        </select>
        <Button
          variant="secondary"
          icon={<Download size={14} />}
          onClick={() =>
            downloadCsv(
              `รายละเอียดการลา-${TODAY}.csv`,
              ["เลขที่", "รหัส", "ชื่อ", "แผนก", "ประเภท", "ตั้งแต่", "ถึง", "วัน", "เหตุผล", "สถานะ"],
              rows.map((r) => [r.no, r.employee, fullName(employeeOf(r.employee)!), departmentOf(employeeOf(r.employee)!.department)?.name ?? "", typeOf(r.type)?.name ?? "", r.from, r.to, r.days, r.reason, r.status]),
            )
          }
        >
          ส่งออก Excel
        </Button>
        <Button icon={<Plus size={14} />} onClick={() => setCreating(true)}>
          บันทึกใบลา
        </Button>
      </div>
      {pending.length > 0 && tab !== "รออนุมัติ" && <Note tone="warn">มีใบลารออนุมัติ {pending.length} ใบ</Note>}
      <DataTable
        rows={rows}
        columns={columns}
        getId={(r) => r.no}
        trailing={(r) => (
          <ActionMenu
            steps={[
              ...(r.status === "รออนุมัติ"
                ? [
                    { label: "อนุมัติ", run: () => run(() => approveLeave(r.no), `อนุมัติใบลา ${r.no} แล้ว`) },
                    { label: "ไม่อนุมัติ", run: () => (setNote(""), setDeciding({ no: r.no, mode: "reject" })), danger: true },
                  ]
                : []),
              ...(r.status === "รออนุมัติ" || r.status === "อนุมัติ" ? [{ label: "ยกเลิกใบลา", run: () => (setNote(""), setDeciding({ no: r.no, mode: "cancel" })), danger: true }] : []),
            ]}
          />
        )}
        empty="ไม่มีใบลาในเงื่อนไขนี้"
      />
      {creating && <RequestForm onClose={() => setCreating(false)} />}
      {deciding && (
        <ConfirmDialog
          open
          title={deciding.mode === "reject" ? `ไม่อนุมัติ ${deciding.no}` : `ยกเลิก ${deciding.no}`}
          body={deciding.mode === "reject" ? "แจ้งเหตุผลให้พนักงานทราบ วันลาที่ขอกลับเป็นวันคงเหลือ" : "วันลาที่ยกเลิกกลับเป็นวันคงเหลือ"}
          fields={<Txt value={note} onChange={setNote} placeholder="เหตุผล" />}
          confirmLabel={deciding.mode === "reject" ? "ไม่อนุมัติ" : "ยกเลิกใบลา"}
          disabled={!note.trim()}
          onConfirm={() => {
            const { no, mode } = deciding;
            run(() => (mode === "reject" ? rejectLeave(no, note) : cancelLeave(no, note)), mode === "reject" ? `ไม่อนุมัติใบลา ${no} แล้ว` : `ยกเลิกใบลา ${no} แล้ว`);
            setDeciding(null);
          }}
          onCancel={() => setDeciding(null)}
        />
      )}
    </div>
  );
}

export function BalancesSection() {
  useData();
  const [dept, setDept] = useState("");
  const [asking, setAsking] = useState<string | null>(null);
  const types = LEAVE_TYPES.filter((t) => t.active && t.daysPerYear > 0);
  const staff = EMPLOYEES.filter((e) => e.status === "ทำงานอยู่" && (!dept || e.department === dept));
  type Row = { code: string };
  const columns: Column<Row>[] = [
    { key: "who", header: "พนักงาน", cell: (r) => <div><p className="font-medium">{fullName(employeeOf(r.code)!)}</p><p className="text-[12px] text-slate-500">{r.code}</p></div> },
    ...types.map((t) => ({
      key: t.code,
      header: t.name,
      align: "right" as const,
      cell: (r: Row) => {
        const b = balanceOf(r.code, t.code);
        return (
          <span className={"tabular-nums " + (b.entitled === 0 ? "text-slate-400" : b.left === 0 ? "font-semibold text-rose-600" : "")} title={`สิทธิ์ ${b.entitled} · ใช้ ${b.used} · รออนุมัติ ${b.pending}`}>
            {b.entitled === 0 ? "ยังไม่มีสิทธิ์" : `${b.left}/${b.entitled}`}
          </span>
        );
      },
    })),
  ];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-[13px] text-slate-500">คงเหลือ/สิทธิ์ ปี {Number(TODAY.slice(0, 4)) + 543} · หักใบลาที่อนุมัติและที่รออนุมัติ</p>
        <select className={FIELD + " ml-auto w-52"} value={dept} onChange={(e) => setDept(e.target.value)}>
          <option value="">ทุกแผนก</option>
          {DEPARTMENTS.map((d) => (
            <option key={d.code} value={d.code}>
              {d.name}
            </option>
          ))}
        </select>
        <Button
          variant="secondary"
          icon={<Download size={14} />}
          onClick={() =>
            downloadCsv(
              `วันลาคงเหลือ-${TODAY}.csv`,
              ["รหัส", "ชื่อ", ...types.flatMap((t) => [`${t.name} สิทธิ์`, `${t.name} ใช้`, `${t.name} คงเหลือ`])],
              staff.map((e) => [e.code, fullName(e), ...types.flatMap((t) => {
                const b = balanceOf(e.code, t.code);
                return [b.entitled ?? "", b.used, b.left ?? ""];
              })]),
            )
          }
        >
          ส่งออก Excel
        </Button>
      </div>
      <DataTable rows={staff.map((e) => ({ code: e.code }))} columns={columns} getId={(r) => r.code} trailing={(r) => <ActionMenu steps={[{ label: "บันทึกใบลา", run: () => setAsking(r.code) }]} />} empty="ไม่มีพนักงาน" />
      <Note tone="info">ลาพักร้อนใช้ได้เมื่อทำงานครบ 1 ปี · ลาไม่รับค่าจ้างและลาเพื่อทำหมันไม่จำกัดวัน จึงไม่แสดงในตารางนี้</Note>
      {asking && <RequestForm employee={asking} onClose={() => setAsking(null)} />}
    </div>
  );
}
