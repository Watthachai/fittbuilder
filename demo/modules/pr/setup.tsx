import { useState } from "react";
import { Download, Printer } from "lucide-react";
import { Badge, Button, Note, Segmented } from "../ui";
import { DataTable, Field, FormModal, Paper, downloadCsv, money, notify, printDocument, useData } from "../kit";
import type { Column } from "../kit";
import { COMPANY, DEPARTMENTS, departmentOf, employeeOf, fullName, thaiMonth } from "../pe/data";
import { ActionMenu, Check, Num, Pick, Txt } from "../pe/inputs";
import { ITEMS, RUNS, SETTINGS, TODAY, cert50, runName, runTotals, slipsOf, updateItem, updateSettings } from "./data";
import type { PayItem } from "./data";

/**
 * ปรับเพิ่ม/ปรับลด (ผังเงินได้และรายการหัก) · รายงานเงินเดือน · ตั้งค่าเงินเดือน
 */

/* ------------------------------------------------------ the item master */

function ItemForm({ code, onClose }: { code: string; onClose: () => void }) {
  const it = ITEMS.find((i) => i.code === code)!;
  const [f, setF] = useState({ name: it.name, tax: it.tax, sso: it.sso, regular: it.regular, recurring: it.recurring, active: it.active });
  const [problem, setProblem] = useState("");
  return (
    <FormModal open title={`แก้ไข ${it.code}`} subtitle={it.kind} onClose={onClose}>
      <div className="space-y-3">
        <Field label="ชื่อรายการ">
          <Txt value={f.name} onChange={(v) => setF({ ...f, name: v })} />
        </Field>
        {it.kind === "เงินได้" && (
          <>
            <Field label="ภาษี">
              <Pick value={f.tax} onChange={(v) => setF({ ...f, tax: v as PayItem["tax"] })} options={[{ value: "40(1)", label: "เงินได้ตามมาตรา 40(1) — คิดภาษี" }, { value: "ไม่คิดภาษี", label: "ไม่คิดภาษี" }]} />
            </Field>
            <Check checked={f.sso} onChange={(v) => setF({ ...f, sso: v })} label="นับเป็นค่าจ้างที่คิดประกันสังคม" />
            <Check checked={f.regular} onChange={(v) => setF({ ...f, regular: v })} label="เงินได้ประจำ (ไม่ติ๊ก = ไม่ประจำ เช่น โบนัส คิดภาษีส่วนเพิ่มของทั้งปีในเดือนที่จ่าย)" />
          </>
        )}
        {it.reducesPay && <Note tone="info">รายการนี้ลดค่าจ้าง จึงลดทั้งเงินได้ที่คิดภาษีและค่าจ้างที่คิดประกันสังคม</Note>}
        <Check checked={f.recurring} onChange={(v) => setF({ ...f, recurring: v })} label="ยกยอดไปรอบถัดไปเอง (เช่น ค่าตำแหน่ง กยศ.) — ไม่ติ๊ก = ใส่ใหม่ทุกรอบ" />
        <Check checked={f.active} onChange={(v) => setF({ ...f, active: v })} label="ใช้งาน (ไม่ติ๊ก = ซ่อนจากรายการให้เลือกในรอบใหม่)" />
        {problem && <Note tone="bad">{problem}</Note>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button
            onClick={() => {
              try {
                updateItem(it.code, f);
                notify(`บันทึก ${it.code} ${f.name} แล้ว`);
                onClose();
              } catch (e) {
                setProblem(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
              }
            }}
          >
            บันทึก
          </Button>
        </div>
      </div>
    </FormModal>
  );
}

export function ItemsSection() {
  useData();
  const [kind, setKind] = useState("เงินได้");
  const [editing, setEditing] = useState<string | null>(null);
  const rows = ITEMS.filter((i) => i.kind === kind);
  const columns: Column<PayItem>[] = [
    { key: "code", header: "รหัส", cell: (i) => <span className="tabular-nums text-slate-500">{i.code}</span> },
    { key: "name", header: "ชื่อรายการ", cell: (i) => <span className="font-medium">{i.name}</span> },
    ...(kind === "เงินได้"
      ? [
          { key: "tax", header: "ภาษี", cell: (i: PayItem) => <Badge tone={i.tax === "40(1)" ? "info" : "idle"}>{i.tax === "40(1)" ? "40(1) คิดภาษี" : "ไม่คิดภาษี"}</Badge> },
          { key: "sso", header: "ประกันสังคม", cell: (i: PayItem) => (i.sso ? "คิด" : "ไม่คิด") },
          { key: "regular", header: "ลักษณะ", cell: (i: PayItem) => (i.regular ? "ประจำ" : "ไม่ประจำ") },
        ]
      : [{ key: "type", header: "ผลต่อการคำนวณ", cell: (i: PayItem) => (i.reducesPay ? "ลดค่าจ้าง (ลดภาษีและประกันสังคม)" : "หักหลังภาษี") }]),
    { key: "recurring", header: "ยกยอดทุกเดือน", cell: (i) => (i.recurring ? "ยกยอด" : "—") },
    { key: "active", header: "สถานะ", cell: (i) => <Badge tone={i.active ? "ok" : "idle"} dot>{i.active ? "ใช้งาน" : "ปิดใช้งาน"}</Badge> },
  ];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented options={["เงินได้", "รายการหัก"]} value={kind} onChange={setKind} counts={{ เงินได้: ITEMS.filter((i) => i.kind === "เงินได้").length, รายการหัก: ITEMS.filter((i) => i.kind === "รายการหัก").length }} />
        <p className="ml-auto text-[12.5px] text-slate-500">ใส่ยอดรายคนได้ในหน้ารอบเงินเดือน</p>
      </div>
      <DataTable rows={rows} columns={columns} getId={(i) => i.code} onOpen={(i) => setEditing(i.code)} trailing={(i) => <ActionMenu steps={[{ label: "แก้ไข", run: () => setEditing(i.code) }]} />} empty="ไม่มีรายการ" />
      {editing && <ItemForm code={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

/* --------------------------------------------------------- the reports */

const REPORTS = ["สรุปรายเดือน", "แยกแผนก", "ทะเบียนเงินเดือน", "เงินได้สะสมทั้งปี"];

export function ReportsSection() {
  useData();
  const [report, setReport] = useState(REPORTS[0]);
  const closed = RUNS.filter((r) => r.status !== "ร่าง").sort((a, b) => b.month.localeCompare(a.month));
  const [runId, setRunId] = useState(closed[0]?.id ?? RUNS[0]?.id ?? "");
  const [year, setYear] = useState(TODAY.slice(0, 4));
  const [printing, setPrinting] = useState(false);
  const months = [...new Set(RUNS.map((r) => r.month))].sort().reverse();
  let head: string[] = [];
  let body: (string | number)[][] = [];
  let right: number[] = [];
  if (report === "สรุปรายเดือน") {
    head = ["เดือน", "สถานะ", "คน", "เงินได้รวม", "ภาษี", "ประกันสังคมลูกจ้าง", "ประกันสังคมนายจ้าง", "จ่ายสุทธิ", "ต้นทุนนายจ้าง"];
    body = months.map((m) => {
      const runs = RUNS.filter((r) => r.month === m);
      const t = runs.map((r) => runTotals(r.id));
      const sum = (f: (x: ReturnType<typeof runTotals>) => number) => t.reduce((n, x) => n + f(x), 0);
      return [thaiMonth(m), runs.map((r) => `${r.kind} ${r.status}`).join(" · "), String(sum((x) => x.people)), sum((x) => x.gross), sum((x) => x.tax), sum((x) => x.sso), sum((x) => x.ssoEmployer), sum((x) => x.net), sum((x) => x.employerCost)];
    });
    right = [2, 3, 4, 5, 6, 7, 8];
  }
  if (report === "แยกแผนก" && runId) {
    head = ["แผนก", "คน", "เงินได้รวม", "ภาษี", "ประกันสังคม", "จ่ายสุทธิ", "ต้นทุนนายจ้าง"];
    const slips = RUNS.filter((r) => r.month === RUNS.find((x) => x.id === runId)?.month).flatMap((r) => slipsOf(r.id));
    body = DEPARTMENTS.map((d) => {
      const s = slips.filter((x) => employeeOf(x.employee)?.department === d.code);
      const sum = (f: (x: (typeof s)[number]) => number) => s.reduce((n, x) => n + f(x), 0);
      return [d.name, String(s.length), sum((x) => x.gross), sum((x) => x.tax), sum((x) => x.sso), sum((x) => x.net), sum((x) => x.employerCost)];
    }).filter((r) => r[1] !== "0");
    right = [1, 2, 3, 4, 5, 6];
  }
  if (report === "ทะเบียนเงินเดือน" && runId) {
    const slips = slipsOf(runId);
    const codes = [...new Set(slips.flatMap((s) => [...s.additions, ...s.deductions].map((x) => x.code)))].sort();
    head = ["รหัส", "ชื่อ", "แผนก", "ค่าจ้าง", ...codes.map((c) => ITEMS.find((i) => i.code === c)?.name ?? c), "ประกันสังคม", "ภาษี", "สุทธิ"];
    body = slips.map((s) => [s.employee, fullName(employeeOf(s.employee)!), departmentOf(employeeOf(s.employee)!.department)?.name ?? "", s.base, ...codes.map((c) => [...s.additions, ...s.deductions].find((x) => x.code === c)?.amount ?? 0), s.sso, s.tax, s.net]);
    right = head.map((_, i) => i).filter((i) => i >= 3);
  }
  if (report === "เงินได้สะสมทั้งปี") {
    head = ["รหัส", "ชื่อ", "เดือนที่จ่าย", "เงินได้ 40(1)", "ภาษีที่หัก", "ประกันสังคม", "กองทุนสำรองเลี้ยงชีพ"];
    const people = [...new Set(RUNS.filter((r) => r.month.startsWith(year) && r.status !== "ร่าง").flatMap((r) => slipsOf(r.id).map((s) => s.employee)))].sort();
    body = people.map((code) => {
      const c = cert50(year, code);
      return [code, fullName(employeeOf(code)!), String(c.months), c.income, c.tax, c.sso, c.pvd];
    });
    right = [2, 3, 4, 5, 6];
  }
  const totals: (string | number)[] = head.map((_, i) => (right.includes(i) && i > 0 && body.length && body.every((r) => typeof r[i] === "number") ? body.reduce((n, r) => n + (r[i] as number), 0) : ""));
  totals[0] = "รวม";
  const table = (
    <table className="w-full border-collapse text-[12.5px]">
      <thead className="bg-slate-50 text-[12px] text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
        <tr>
          {head.map((h, i) => (
            <th key={h + i} className={"px-3 py-2 font-medium " + (right.includes(i) ? "text-right" : "text-left")}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {[...body, totals].map((r, i) => (
          <tr key={i} className={"border-t border-slate-100 dark:border-slate-800 " + (i === body.length ? "font-semibold" : "")}>
            {r.map((v, j) => (
              <td key={j} className={"px-3 py-1.5 " + (right.includes(j) ? "text-right tabular-nums" : "")}>
                {typeof v === "number" ? money(v) : v}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented options={REPORTS} value={report} onChange={setReport} />
        <div className="ml-auto flex flex-wrap gap-2">
          {(report === "แยกแผนก" || report === "ทะเบียนเงินเดือน") && (
            <div className="w-64">
              <Pick value={runId} onChange={setRunId} options={[...RUNS].sort((a, b) => b.month.localeCompare(a.month)).map((r) => ({ value: r.id, label: `${runName(r)} · ${r.status}` }))} />
            </div>
          )}
          {report === "เงินได้สะสมทั้งปี" && (
            <div className="w-36">
              <Pick value={year} onChange={setYear} options={[...new Set(RUNS.map((r) => r.month.slice(0, 4)))].map((y) => ({ value: y, label: `ปี ${Number(y) + 543}` }))} />
            </div>
          )}
          <Button variant="secondary" icon={<Download size={14} />} onClick={() => downloadCsv(`รายงานเงินเดือน-${report}-${TODAY}.csv`, head, body)}>
            ส่งออก Excel
          </Button>
          <Button variant="secondary" icon={<Printer size={14} />} onClick={() => setPrinting(true)}>
            พิมพ์รายงาน
          </Button>
        </div>
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">{table}</div>
      {report !== "สรุปรายเดือน" && report !== "เงินได้สะสมทั้งปี" && RUNS.find((r) => r.id === runId)?.status === "ร่าง" && <Note tone="warn">รอบนี้ยังเป็นร่าง ตัวเลขอาจเปลี่ยน</Note>}
      {printing && (
        <FormModal open size="xl" title={`พิมพ์รายงาน${report}`} onClose={() => setPrinting(false)}>
          <div className="mb-3 flex justify-end">
            <Button icon={<Printer size={14} />} onClick={printDocument}>
              พิมพ์ / บันทึกเป็น PDF
            </Button>
          </div>
          <Paper>
            <div className="mb-3 flex justify-between">
              <p className="font-semibold">{COMPANY.name}</p>
              <p className="font-semibold">รายงานเงินเดือน · {report}</p>
            </div>
            {table}
          </Paper>
        </FormModal>
      )}
    </div>
  );
}

/* --------------------------------------------------------- the settings */

export function SettingsSection() {
  useData();
  const [f, setF] = useState({ ...SETTINGS });
  const [problem, setProblem] = useState("");
  const set = (patch: Partial<typeof SETTINGS>) => setF((x) => ({ ...x, ...patch }));
  const block = (title: string, children: React.ReactNode) => (
    <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
      <p className="text-[13px] font-semibold">{title}</p>
      <div className="grid gap-3 sm:grid-cols-3">{children}</div>
    </div>
  );
  return (
    <div className="max-w-4xl space-y-4">
      {block(
        "การจ่ายเงินเดือน",
        <>
          <Field label="วันจ่ายเงินเดือนประจำเดือน">
            <Num value={f.payDay} onChange={(v) => set({ payDay: v })} min={1} step="1" />
          </Field>
          <Field label="บัญชีที่จ่ายเงินเดือน">
            <Txt value={f.payAccount} onChange={(v) => set({ payAccount: v })} />
          </Field>
        </>,
      )}
      {block(
        "ประกันสังคม",
        <>
          <Field label="เลขที่บัญชีนายจ้าง">
            <Txt value={f.ssoAccount} onChange={(v) => set({ ssoAccount: v })} />
          </Field>
          <Field label="ลำดับที่สาขา">
            <Txt value={f.ssoBranch} onChange={(v) => set({ ssoBranch: v })} />
          </Field>
          <Field label="อัตราเงินสมทบ (%)">
            <Num value={f.ssoRate} onChange={(v) => set({ ssoRate: v })} min={0} />
          </Field>
          <Field label="ค่าจ้างขั้นต่ำที่ใช้คำนวณ">
            <Num value={f.ssoMinWage} onChange={(v) => set({ ssoMinWage: v })} min={0} />
          </Field>
          <Field label="ค่าจ้างสูงสุดที่ใช้คำนวณ" hint={`เงินสมทบสูงสุด ${money((f.ssoMaxWage * f.ssoRate) / 100)} บาท`}>
            <Num value={f.ssoMaxWage} onChange={(v) => set({ ssoMaxWage: v })} min={0} />
          </Field>
        </>,
      )}
      {block(
        "กองทุนสงเคราะห์ลูกจ้าง",
        <>
          <Field label="เริ่มหักตั้งแต่">
            <Txt type="date" value={f.welfareStart} onChange={(v) => set({ welfareStart: v })} />
          </Field>
          <Field label="อัตราฝ่ายละ (%)">
            <Num value={f.welfareRate} onChange={(v) => set({ welfareRate: v })} min={0} />
          </Field>
        </>,
      )}
      <Note tone="info">ภาษีหัก ณ ที่จ่ายคำนวณทั้งปีตามอัตราก้าวหน้า: ค่าใช้จ่าย 50% ไม่เกิน 100,000 บาท ลดหย่อนส่วนตัว 60,000 คู่สมรส 60,000 บุตรคนละ 30,000 ประกันสังคม กองทุนสำรองเลี้ยงชีพ และลดหย่อนอื่นของแต่ละคน</Note>
      {problem && <Note tone="bad">{problem}</Note>}
      <div className="flex justify-end">
        <Button
          onClick={() => {
            try {
              updateSettings(f);
              setProblem("");
              notify("บันทึกตั้งค่าเงินเดือนแล้ว — ใช้กับรอบที่ยังเป็นร่าง");
            } catch (e) {
              setProblem(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
            }
          }}
        >
          บันทึกตั้งค่า
        </Button>
      </div>
    </div>
  );
}
