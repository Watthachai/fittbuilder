import { useState } from "react";
import { Banknote, CheckCircle2, Download, Plus, Printer, Receipt, RotateCcw, ShieldCheck, Trash2, UserPlus, Users, Wallet } from "lucide-react";
import { Badge, Button, FIELD, Note, Segmented, StatStrip } from "../ui";
import { ConfirmDialog, DataTable, Field, FormModal, Paper, bahtText, downloadCsv, money, notify, printDocument, useData } from "../kit";
import type { Column } from "../kit";
import { COMPANY, departmentOf, employeeOf, fullName, thaiDate, thaiMonth } from "../pe/data";
import { ActionMenu, Num, Pick, Txt } from "../pe/inputs";
import {
  ITEMS, RUNS, SETTINGS, SLIP_SETTINGS, TODAY, approveRun, bankFile, createRun, deleteRun, itemOf, maskAccount, payRun, runName, runOf, runTotals, setDays, setItem,
  slipOf, slipsOf, syncRun, unapproveRun, ytdOf,
} from "./data";
import type { Run, RunKind, RunStatus, Slip } from "./data";

/**
 * รอบเงินเดือน/ค่าจ้าง — สร้างรอบ ใส่เงินได้และรายการหักรายคน อนุมัติ บันทึกจ่าย
 * ไฟล์โอนเงิน และสลิปเงินเดือน
 */

export const statusTone = (s: RunStatus) => (s === "ชำระเงินแล้ว" ? "ok" : s === "อนุมัติแล้ว" ? "info" : "warn");

/* ------------------------------------------------------------- the slip */

/** ข้อความบนสลิปสองภาษา — ชื่อรายการเงินได้และรายการหักใช้ตามผังที่ตั้งไว้ */
const SLIP_TEXT = {
  ไทย: {
    title: "ใบแจ้งเงินเดือน", pay: "จ่ายวันที่", code: "รหัส", dept: "แผนก", name: "ชื่อ", position: "ตำแหน่ง", bank: "โอนเข้า", period: "ช่วง",
    income: "เงินได้", deduction: "รายการหัก", amount: "จำนวนเงิน", totalIn: "รวมเงินได้", totalOut: "รวมรายการหัก", net: "เงินได้สุทธิ",
    ytd: "สะสมปี", ytdIncome: "เงินได้สะสม", ytdTax: "ภาษีสะสม", ytdSso: "ประกันสังคมสะสม", ytdWelfare: "กองทุนสงเคราะห์ลูกจ้างสะสม",
    salary: "เงินเดือน", wage: "ค่าจ้าง", days: "วัน", sso: "ประกันสังคม", pvd: "กองทุนสำรองเลี้ยงชีพ", welfare: "กองทุนสงเคราะห์ลูกจ้าง", tax: "ภาษีหัก ณ ที่จ่าย",
    payer: "ผู้จ่ายเงิน", employer: "บริษัทสมทบประกันสังคม", private: "ข้อมูลเงินเดือนเป็นความลับเฉพาะบุคคล",
  },
  อังกฤษ: {
    title: "Payslip", pay: "Pay date", code: "Code", dept: "Department", name: "Name", position: "Position", bank: "Paid to", period: "Period",
    income: "Earnings", deduction: "Deductions", amount: "Amount", totalIn: "Total earnings", totalOut: "Total deductions", net: "Net pay",
    ytd: "Year to date", ytdIncome: "Earnings YTD", ytdTax: "Tax YTD", ytdSso: "Social security YTD", ytdWelfare: "Welfare fund YTD",
    salary: "Salary", wage: "Wage", days: "days", sso: "Social security", pvd: "Provident fund", welfare: "Employee welfare fund", tax: "Withholding tax",
    payer: "Paid by", employer: "Employer social security", private: "This payslip is personal and confidential",
  },
};

const LOGO_HEIGHT = { ใหญ่: "max-h-14", กลาง: "max-h-10", เล็ก: "max-h-7" };

export function SlipPaper({ run, slip }: { run: Run; slip: Slip }) {
  const e = employeeOf(slip.employee)!;
  const S = SLIP_SETTINGS;
  const t = SLIP_TEXT[S.language];
  const ytd = ytdOf(run.id, slip.employee);
  const incomes = [{ name: run.kind === "รายเดือน" ? `${t.salary}${slip.days < 28 ? ` (${slip.days} ${t.days})` : ""}` : `${t.wage} ${slip.days} ${t.days} × ${money(e.dayRate)}`, amount: slip.base }, ...slip.additions];
  const lowers = slip.deductions.filter((d) => itemOf(d.code)?.reducesPay);
  const outs = [
    ...lowers,
    ...(slip.sso ? [{ name: t.sso, amount: slip.sso }] : []),
    ...(slip.pvd ? [{ name: t.pvd, amount: slip.pvd }] : []),
    ...(slip.welfare ? [{ name: t.welfare, amount: slip.welfare }] : []),
    ...(slip.tax && !slip.taxByEmployer ? [{ name: t.tax, amount: slip.tax }] : []),
    ...slip.deductions.filter((d) => !itemOf(d.code)?.reducesPay),
  ];
  const totalIn = incomes.reduce((n, x) => n + x.amount, 0);
  const totalOut = outs.reduce((n, x) => n + x.amount, 0);
  const rows = Math.max(incomes.length, outs.length);
  const account = maskAccount(e.bankAccount, S.bankAccount);
  const ytdRows = [
    [t.ytdIncome, ytd.income],
    [t.ytdTax, ytd.tax],
    [t.ytdSso, ytd.sso],
    ...(ytd.welfare ? [[t.ytdWelfare, ytd.welfare] as [string, number]] : []),
  ] as [string, number][];
  return (
    <Paper className={"break-after-page " + (S.size === "A5" ? "mx-auto max-w-[620px] text-[12px]" : "")}>
      {S.logo && (
        <div className={S.logoPosition === "ตรงกลาง" ? "mb-2 flex justify-center" : "mb-2"}>
          <img src={S.logo} alt="โลโก้" className={LOGO_HEIGHT[S.logoSize] + " max-w-60 object-contain"} />
        </div>
      )}
      <div className="flex items-start justify-between">
        <div>
          <p className="text-[14px] font-semibold">{COMPANY.name}</p>
          <p className="text-slate-600">{COMPANY.address}</p>
        </div>
        <div className="text-right">
          <p className="text-[16px] font-bold">{t.title}</p>
          <p className="text-slate-600">{runName(run)}</p>
          <p className="text-slate-500">
            {t.pay} {thaiDate(run.payDate)}
          </p>
        </div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-0.5 rounded-md border border-slate-300 p-3">
        <p>
          {t.name} <span className="font-medium">{fullName(e)}</span>
          {S.showCode && <span className="text-slate-500"> ({e.code})</span>}
        </p>
        {S.showDepartment && (
          <p>
            {t.dept} <span className="font-medium">{departmentOf(e.department)?.name}</span>
          </p>
        )}
        {S.showPosition && (
          <p>
            {t.position} <span className="font-medium">{e.position}</span>
          </p>
        )}
        {account && (
          <p>
            {t.bank}{" "}
            <span className="font-medium tabular-nums">
              {e.bankName} {account}
            </span>
          </p>
        )}
        <p>
          {t.period}{" "}
          <span className="font-medium">
            {thaiDate(run.from)} – {thaiDate(run.to)}
          </span>
        </p>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_190px]">
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-slate-100 text-[11.5px] text-slate-600">
              <th className="border border-slate-300 px-2 py-1.5 text-left font-medium">{t.income}</th>
              <th className="border border-slate-300 px-2 py-1.5 text-right font-medium">{t.amount}</th>
              <th className="border border-slate-300 px-2 py-1.5 text-left font-medium">{t.deduction}</th>
              <th className="border border-slate-300 px-2 py-1.5 text-right font-medium">{t.amount}</th>
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: rows }, (_, i) => (
              <tr key={i}>
                <td className="border-x border-slate-300 px-2 py-1">{incomes[i]?.name}</td>
                <td className="border-x border-slate-300 px-2 py-1 text-right tabular-nums">{incomes[i] ? money(incomes[i].amount) : ""}</td>
                <td className="border-x border-slate-300 px-2 py-1">{outs[i]?.name}</td>
                <td className="border-x border-slate-300 px-2 py-1 text-right tabular-nums">{outs[i] ? money(outs[i].amount) : ""}</td>
              </tr>
            ))}
            <tr className="font-semibold">
              <td className="border border-slate-300 px-2 py-1.5">{t.totalIn}</td>
              <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{money(totalIn)}</td>
              <td className="border border-slate-300 px-2 py-1.5">{t.totalOut}</td>
              <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{money(totalOut)}</td>
            </tr>
          </tbody>
        </table>
        <div className="rounded-md border border-slate-300">
          <p className="border-b border-slate-300 bg-slate-100 px-2 py-1.5 text-center text-[11.5px] font-medium text-slate-600">
            {t.ytd} {Number(run.month.slice(0, 4)) + (S.language === "ไทย" ? 543 : 0)}
          </p>
          <dl className="space-y-1 px-2 py-1.5">
            {ytdRows.map(([label, value]) => (
              <div key={label} className="flex justify-between gap-2">
                <dt className="text-slate-600">{label}</dt>
                <dd className="tabular-nums">{money(value)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between rounded-md bg-slate-100 px-3 py-2">
        <span>{S.language === "ไทย" ? `(${bahtText(slip.net)})` : ""}</span>
        <span className="text-[15px] font-bold tabular-nums">
          {t.net} {money(slip.net)}
        </span>
      </div>
      <p className="mt-2 text-[11px] text-slate-500">
        {t.employer} {money(slip.ssoEmployer)}
        {slip.pvdEmployer ? ` · ${S.language === "ไทย" ? "สมทบกองทุนสำรองเลี้ยงชีพ" : "Employer provident fund"} ${money(slip.pvdEmployer)}` : ""}
        {slip.taxByEmployer && slip.tax ? ` · ${S.language === "ไทย" ? "บริษัทออกภาษีให้" : "Tax paid by employer"} ${money(slip.tax)}` : ""}
      </p>
      {S.signature && (
        <div className="mt-8 flex justify-end">
          <div className="w-56 text-center">
            <div className="h-8 border-b border-dotted border-slate-500" />
            <p className="mt-1 text-slate-700">{S.signerName}</p>
            <p className="text-[11px] text-slate-500">
              {t.payer}
              {S.signerTitle ? ` · ${S.signerTitle}` : ""}
            </p>
          </div>
        </div>
      )}
      <p className="mt-4 border-t border-slate-200 pt-2 text-center text-[10.5px] text-slate-400">{t.private}</p>
    </Paper>
  );
}

export function SlipsModal({ id, employee, onClose }: { id: string; employee?: string; onClose: () => void }) {
  const run = runOf(id)!;
  const slips = employee ? [slipOf(id, employee)] : slipsOf(id);
  return (
    <FormModal open size="lg" title={employee ? `สลิป ${fullName(employeeOf(employee)!)}` : `สลิปทั้งรอบ ${runName(run)} (${slips.length} ใบ)`} onClose={onClose}>
      <div className="mb-3 flex items-center justify-between gap-2">
        {run.status === "ร่าง" ? <Note tone="warn">รอบนี้ยังเป็นร่าง ตัวเลขอาจเปลี่ยน</Note> : <span />}
        <Button icon={<Printer size={14} />} onClick={printDocument}>
          พิมพ์ / บันทึกเป็น PDF
        </Button>
      </div>
      <div className="space-y-6">
        {slips.map((s) => (
          <SlipPaper key={s.employee} run={run} slip={s} />
        ))}
      </div>
    </FormModal>
  );
}

/* ----------------------------------------------------------- new run */

export function NewRunDialog({ onClose, onDone }: { onClose: () => void; onDone: (id: string) => void }) {
  const [kind, setKind] = useState<RunKind>("รายเดือน");
  /** เดือนแรกตั้งแต่เดือนนี้ที่ยังไม่มีรอบของประเภทนั้น */
  const openMonth = (k: RunKind) => {
    let [y, m] = TODAY.slice(0, 7).split("-").map(Number);
    for (;;) {
      const ym = `${y}-${String(m).padStart(2, "0")}`;
      if (!RUNS.some((r) => r.kind === k && r.month === ym)) return ym;
      m += 1;
      if (m > 12) {
        m = 1;
        y += 1;
      }
    }
  };
  const lastOf = (ym: string) => new Date(Date.UTC(Number(ym.slice(0, 4)), Number(ym.slice(5, 7)), 0)).getUTCDate();
  const payOf = (k: RunKind, ym: string) => `${ym}-${String(k === "รายเดือน" ? Math.min(SETTINGS.payDay, lastOf(ym)) : lastOf(ym)).padStart(2, "0")}`;
  const [month, setMonth] = useState(openMonth("รายเดือน"));
  const [payDate, setPayDate] = useState(payOf("รายเดือน", openMonth("รายเดือน")));
  const [problem, setProblem] = useState("");
  return (
    <FormModal open title="สร้างรอบเงินเดือน/ค่าจ้าง" subtitle="ดึงพนักงานตามประเภทค่าจ้างที่ทำงานอยู่ในเดือนนั้น คนที่เข้าหรือออกกลางเดือนคิดตามวัน" onClose={onClose}>
      <div className="space-y-3">
        <Segmented
          options={["รายเดือน", "รายวัน"]}
          value={kind}
          onChange={(v) => {
            const k = v as RunKind;
            const ym = openMonth(k);
            setKind(k);
            setMonth(ym);
            setPayDate(payOf(k, ym));
          }}
        />
        <div className="grid grid-cols-2 gap-3">
          <Field label="เดือน">
            <input
              type="month"
              className={FIELD + " w-full"}
              value={month}
              onChange={(e) => {
                setMonth(e.target.value);
                setPayDate(payOf(kind, e.target.value));
              }}
            />
          </Field>
          <Field label="วันจ่าย">
            <Txt type="date" value={payDate} onChange={setPayDate} />
          </Field>
        </div>
        <Note tone="info">รายการประจำ เช่น ค่าตำแหน่ง กยศ. ยกยอดจากรอบก่อนให้เอง ตั้งได้ที่ปรับเพิ่ม/ปรับลด</Note>
        {problem && <Note tone="bad">{problem}</Note>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button
            onClick={() => {
              try {
                const r = createRun({ kind, month, payDate });
                notify(`สร้างรอบ${runName(r)} ${r.lines.length} คนแล้ว`);
                onDone(r.id);
              } catch (e) {
                setProblem(e instanceof Error ? e.message : "สร้างไม่สำเร็จ");
              }
            }}
          >
            สร้างรอบ
          </Button>
        </div>
      </div>
    </FormModal>
  );
}

/* ------------------------------------------------------- one person */

function LineEditor({ id, employee, onClose }: { id: string; employee: string; onClose: () => void }) {
  useData();
  const run = runOf(id)!;
  const line = run.lines.find((l) => l.employee === employee)!;
  const slip = slipOf(id, employee);
  const e = employeeOf(employee)!;
  const [code, setCode] = useState("");
  const [amount, setAmount] = useState(0);
  const [problem, setProblem] = useState("");
  const editable = run.status === "ร่าง";
  const put = (c: string, a: number) => {
    try {
      setItem(id, employee, c, a);
      setProblem("");
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "บันทึกไม่สำเร็จ");
    }
  };
  const row = (label: string, value: number, strong = false) => (
    <div className={"flex justify-between " + (strong ? "border-t border-slate-200 pt-1.5 font-semibold dark:border-slate-700" : "")}>
      <span>{label}</span>
      <span className="tabular-nums">{money(value)}</span>
    </div>
  );
  return (
    <FormModal open size="lg" title={`${fullName(e)} · ${runName(run)}`} subtitle={`${e.code} · ${departmentOf(e.department)?.name} · ${e.position} · ${e.taxCondition}`} onClose={onClose}>
      <div className="grid gap-4 md:grid-cols-[1fr_260px]">
        <div className="space-y-3 text-[13px]">
          {run.kind === "รายวัน" && (
            <Field label={`วันทำงาน (ค่าจ้างวันละ ${money(e.dayRate)})`}>
              <Num value={line.days} onChange={(v) => editable && setDays(id, employee, v)} min={0} step="0.5" />
            </Field>
          )}
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
            {line.items.length === 0 && <p className="p-3 text-slate-500">ยังไม่มีเงินได้หรือรายการหักเพิ่มเติม</p>}
            {line.items.map((i) => {
              const it = itemOf(i.code)!;
              return (
                <div key={i.code} className="flex items-center gap-3 px-3 py-2">
                  <Badge tone={it.kind === "เงินได้" ? "ok" : "bad"}>{it.kind}</Badge>
                  <span className="flex-1">
                    {it.code} {it.name}
                  </span>
                  <div className="w-32">
                    <Num value={i.amount} onChange={(v) => editable && put(i.code, v)} min={0} />
                  </div>
                  {editable && (
                    <button type="button" aria-label="เอาออก" className="text-slate-400 hover:text-rose-500" onClick={() => put(i.code, 0)}>
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
          {editable ? (
            <div className="grid grid-cols-[1fr_8rem_auto] items-end gap-2">
              <Field label="เพิ่มรายการ">
                <select className={FIELD + " w-full"} value={code} onChange={(ev) => setCode(ev.target.value)}>
                  <option value="">— เลือกเงินได้หรือรายการหัก —</option>
                  {(["เงินได้", "รายการหัก"] as const).map((k) => (
                    <optgroup key={k} label={k}>
                      {ITEMS.filter((i) => i.kind === k && i.active && !line.items.some((x) => x.code === i.code)).map((i) => (
                        <option key={i.code} value={i.code}>
                          {i.code} {i.name}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </Field>
              <Field label="จำนวนเงิน">
                <Num value={amount} onChange={setAmount} min={0} />
              </Field>
              <Button
                disabled={!code || !(amount > 0)}
                onClick={() => {
                  put(code, amount);
                  setCode("");
                  setAmount(0);
                }}
              >
                เพิ่ม
              </Button>
            </div>
          ) : (
            <Note tone="info">รอบนี้{run.status} แก้ไขไม่ได้ — ยกเลิกอนุมัติก่อนถ้ายังไม่ได้จ่าย</Note>
          )}
          {problem && <Note tone="bad">{problem}</Note>}
        </div>
        <div className="space-y-1 rounded-xl bg-slate-50 p-4 text-[13px] dark:bg-slate-800/50">
          {row(run.kind === "รายเดือน" ? `เงินเดือน (${slip.days} วัน)` : `ค่าจ้าง ${slip.days} วัน`, slip.base)}
          {slip.additions.length > 0 && row("เงินได้เพิ่ม", slip.additions.reduce((n, a) => n + a.amount, 0))}
          {row("เงินได้รวม", slip.gross, true)}
          {row("ประกันสังคม", slip.sso)}
          {slip.pvd > 0 && row("กองทุนสำรองเลี้ยงชีพ", slip.pvd)}
          {slip.welfare > 0 && row("กองทุนสงเคราะห์ลูกจ้าง", slip.welfare)}
          {row(slip.taxByEmployer ? "ภาษี (บริษัทออกให้)" : "ภาษีหัก ณ ที่จ่าย", slip.tax)}
          {slip.otherDeductions > 0 && row("รายการหักอื่น", slip.otherDeductions)}
          {row("เงินได้สุทธิ", slip.net, true)}
          <p className="pt-2 text-[11.5px] text-slate-500">เงินได้ที่คิดภาษีเดือนนี้ {money(slip.taxable)} · ค่าจ้างคิดประกันสังคม {money(slip.ssoWage)}</p>
        </div>
      </div>
    </FormModal>
  );
}

/* ----------------------------------------------------------- one run */

export function RunDesk({ id, onClose }: { id: string; onClose: () => void }) {
  useData();
  const run = runOf(id);
  const [editing, setEditing] = useState<string | null>(null);
  const [slips, setSlips] = useState<{ employee?: string } | null>(null);
  const [paying, setPaying] = useState(false);
  const [payDate, setPayDate] = useState(run?.payDate ?? TODAY);
  const [deleting, setDeleting] = useState(false);
  const [problem, setProblem] = useState("");
  if (!run) return null;
  const t = runTotals(id);
  const rows = slipsOf(id);
  const doNow = (f: () => void) => {
    try {
      f();
      setProblem("");
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "ทำรายการไม่สำเร็จ");
    }
  };
  const columns: Column<Slip>[] = [
    { key: "who", header: "พนักงาน", cell: (s) => <div><p className="font-medium">{fullName(employeeOf(s.employee)!)}</p><p className="text-[12px] text-slate-500">{s.employee} · {employeeOf(s.employee)!.position}</p></div> },
    { key: "days", header: run.kind === "รายเดือน" ? "วัน" : "วันทำงาน", align: "right", cell: (s) => <span className="tabular-nums">{s.days}</span> },
    { key: "base", header: "ค่าจ้าง", align: "right", cell: (s) => <span className="tabular-nums">{money(s.base)}</span> },
    { key: "add", header: "เงินได้เพิ่ม", align: "right", cell: (s) => <span className="tabular-nums text-emerald-600">{s.additions.length ? money(s.additions.reduce((n, a) => n + a.amount, 0)) : "—"}</span> },
    { key: "gross", header: "เงินได้รวม", align: "right", cell: (s) => <span className="tabular-nums">{money(s.gross)}</span>, sort: (a, b) => a.gross - b.gross },
    { key: "sso", header: "ประกันสังคม", align: "right", cell: (s) => <span className="tabular-nums">{money(s.sso)}</span> },
    { key: "tax", header: "ภาษี", align: "right", cell: (s) => <span className="tabular-nums">{money(s.tax)}{s.taxByEmployer && s.tax ? "*" : ""}</span> },
    { key: "ded", header: "หักอื่น", align: "right", cell: (s) => <span className="tabular-nums text-rose-600">{s.otherDeductions || s.pvd || s.welfare ? money(s.otherDeductions + s.pvd + s.welfare) : "—"}</span> },
    { key: "net", header: "สุทธิ", align: "right", cell: (s) => <span className="font-semibold tabular-nums">{money(s.net)}</span>, sort: (a, b) => a.net - b.net },
  ];
  return (
    <FormModal open size="xl" title={runName(run)} subtitle={`${thaiDate(run.from)} – ${thaiDate(run.to)} · จ่ายวันที่ ${thaiDate(run.payDate)}`} onClose={onClose}>
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={statusTone(run.status)} dot>
            {run.status}
          </Badge>
          <div className="ml-auto flex flex-wrap gap-2">
            {run.status === "ร่าง" && (
              <>
                <Button
                  variant="ghost"
                  icon={<UserPlus size={14} />}
                  onClick={() =>
                    doNow(() => {
                      const n = syncRun(id);
                      notify(n ? `เพิ่มพนักงาน ${n} คนเข้ารอบแล้ว` : "พนักงานครบทุกคนแล้ว");
                    })
                  }
                >
                  ดึงพนักงานล่าสุด
                </Button>
                <Button variant="ghost" icon={<Trash2 size={14} />} onClick={() => setDeleting(true)}>
                  ลบรอบ
                </Button>
                <Button icon={<CheckCircle2 size={14} />} onClick={() => doNow(() => (approveRun(id), notify(`อนุมัติรอบ${runName(run)}แล้ว`)))}>
                  อนุมัติรอบ
                </Button>
              </>
            )}
            {run.status === "อนุมัติแล้ว" && (
              <>
                <Button variant="ghost" icon={<RotateCcw size={14} />} onClick={() => doNow(() => (unapproveRun(id), notify("ยกเลิกอนุมัติ กลับเป็นร่างแล้ว", "warn")))}>
                  ยกเลิกอนุมัติ
                </Button>
                <Button icon={<Banknote size={14} />} onClick={() => setPaying(true)}>
                  บันทึกจ่ายเงิน
                </Button>
              </>
            )}
            {run.status !== "ร่าง" && (
              <Button
                variant="secondary"
                icon={<Download size={14} />}
                onClick={() => downloadCsv(`โอนเงินเดือน-${run.id}.csv`, ["รหัส", "ชื่อ", "ธนาคาร", "เลขที่บัญชี", "จำนวนเงิน"], bankFile(id).map((b) => [b.employee, b.name, b.bank, b.account, b.amount]))}
              >
                ไฟล์โอนเงิน
              </Button>
            )}
            <Button variant="secondary" icon={<Printer size={14} />} onClick={() => setSlips({})}>
              สลิปทั้งรอบ
            </Button>
          </div>
        </div>
        <StatStrip
          title="ยอดรวมรอบ"
          icon={<Banknote size={15} />}
          cells={[
            { icon: <Users size={15} />, label: "เงินได้รวม", value: money(t.gross), sub: `${t.people} คน` },
            { icon: <Receipt size={15} />, label: "ภาษีหัก ณ ที่จ่าย", value: money(t.tax), sub: "ยื่น ภ.ง.ด.1" },
            { icon: <ShieldCheck size={15} />, label: "ประกันสังคม", value: money(t.sso + t.ssoEmployer), sub: `ลูกจ้าง ${money(t.sso)} · นายจ้าง ${money(t.ssoEmployer)}` },
            { icon: <Wallet size={15} />, label: "จ่ายสุทธิ", value: money(t.net), sub: `ต้นทุนนายจ้าง ${money(t.employerCost)}` },
          ]}
        />
        {problem && <Note tone="bad">{problem}</Note>}
        <DataTable
          rows={rows}
          columns={columns}
          getId={(s) => s.employee}
          onOpen={(s) => setEditing(s.employee)}
          trailing={(s) => (
            <ActionMenu
              steps={[
                { label: run.status === "ร่าง" ? "แก้เงินได้/รายการหัก" : "ดูรายละเอียด", run: () => setEditing(s.employee) },
                { label: "ดูสลิป", run: () => setSlips({ employee: s.employee }) },
              ]}
            />
          )}
          empty="ไม่มีพนักงานในรอบ"
        />
        {rows.some((s) => s.taxByEmployer && s.tax) && <p className="text-[12px] text-slate-500">* บริษัทออกภาษีให้ ไม่หักจากเงินเดือน</p>}
        <div className="rounded-xl border border-slate-200 p-3 text-[12.5px] dark:border-slate-700">
          <p className="mb-1 font-medium">ประวัติรอบ</p>
          {run.history.map((h, i) => (
            <p key={i} className="text-slate-500">
              {thaiDate(h.date)} · {h.text}
            </p>
          ))}
        </div>
      </div>
      {editing && <LineEditor id={id} employee={editing} onClose={() => setEditing(null)} />}
      {slips && <SlipsModal id={id} employee={slips.employee} onClose={() => setSlips(null)} />}
      {paying && (
        <ConfirmDialog
          open
          title={`บันทึกจ่ายเงิน${runName(run)}`}
          subject={`จ่ายสุทธิ ${money(t.net)} บาท · ${t.people} คน · จากบัญชี ${SETTINGS.payAccount}`}
          body="หลังบันทึกจ่าย รอบนี้แก้ไขหรือยกเลิกอนุมัติไม่ได้ ตัวเลขใช้ใน ภ.ง.ด.1 สปส.1-10 และ 50 ทวิ"
          fields={
            <Field label="วันที่จ่าย">
              <Txt type="date" value={payDate} onChange={setPayDate} />
            </Field>
          }
          confirmLabel="บันทึกจ่ายเงิน"
          onConfirm={() => {
            doNow(() => {
              payRun(id, payDate);
              notify(`บันทึกจ่าย${runName(run)}แล้ว`);
            });
            setPaying(false);
          }}
          onCancel={() => setPaying(false)}
        />
      )}
      {deleting && (
        <ConfirmDialog
          open
          title={`ลบรอบ${runName(run)}`}
          body="ลบรอบร่างนี้พร้อมเงินได้และรายการหักที่ใส่ไว้ สร้างใหม่ได้ภายหลัง"
          confirmLabel="ลบรอบ"
          onConfirm={() => {
            doNow(() => {
              deleteRun(id);
              notify(`ลบรอบ${runName(run)}แล้ว`, "warn");
              onClose();
            });
            setDeleting(false);
          }}
          onCancel={() => setDeleting(false)}
        />
      )}
    </FormModal>
  );
}

/* ---------------------------------------------------------- the list */

export function RunsSection({ open }: { open: (id: string) => void }) {
  useData();
  const [tab, setTab] = useState("ทั้งหมด");
  const [creating, setCreating] = useState(false);
  const STATES = ["ทั้งหมด", "ร่าง", "อนุมัติแล้ว", "ชำระเงินแล้ว"];
  const rows = RUNS.filter((r) => tab === "ทั้งหมด" || r.status === tab).sort((a, b) => (a.month === b.month ? a.kind.localeCompare(b.kind) : b.month.localeCompare(a.month)));
  const columns: Column<Run>[] = [
    { key: "name", header: "รอบ", cell: (r) => <span className="font-medium">{runName(r)}</span>, sort: (a, b) => a.month.localeCompare(b.month) },
    { key: "kind", header: "ประเภท", cell: (r) => r.kind },
    { key: "period", header: "ช่วง", cell: (r) => `${thaiDate(r.from)} – ${thaiDate(r.to)}` },
    { key: "pay", header: "วันจ่าย", cell: (r) => thaiDate(r.payDate) },
    { key: "people", header: "คน", align: "right", cell: (r) => <span className="tabular-nums">{r.lines.length}</span> },
    { key: "net", header: "จ่ายสุทธิ", align: "right", cell: (r) => <span className="tabular-nums">{money(runTotals(r.id).net)}</span> },
    { key: "cost", header: "ต้นทุนนายจ้าง", align: "right", cell: (r) => <span className="tabular-nums">{money(runTotals(r.id).employerCost)}</span> },
    { key: "status", header: "สถานะ", cell: (r) => <Badge tone={statusTone(r.status)} dot>{r.status}</Badge> },
  ];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented options={STATES} value={tab} onChange={setTab} counts={Object.fromEntries(STATES.map((s) => [s, RUNS.filter((r) => s === "ทั้งหมด" || r.status === s).length]))} />
        <Button className="ml-auto" icon={<Plus size={14} />} onClick={() => setCreating(true)}>
          สร้างรอบเงินเดือน
        </Button>
      </div>
      <DataTable rows={rows} columns={columns} getId={(r) => r.id} onOpen={(r) => open(r.id)} trailing={(r) => <ActionMenu steps={[{ label: "เปิดรอบ", run: () => open(r.id) }]} />} empty="ยังไม่มีรอบเงินเดือน" />
      {creating && (
        <NewRunDialog
          onClose={() => setCreating(false)}
          onDone={(id) => {
            setCreating(false);
            open(id);
          }}
        />
      )}
    </div>
  );
}

/* --------------------------------------------------------- the slips */

export function SlipSection() {
  useData();
  const runs = [...RUNS].sort((a, b) => b.month.localeCompare(a.month));
  const [id, setId] = useState(runs.find((r) => r.status !== "ร่าง")?.id ?? runs[0]?.id ?? "");
  const run = runOf(id);
  const [employee, setEmployee] = useState("");
  const slips = run ? slipsOf(run.id) : [];
  const shown = slips.find((s) => s.employee === employee) ?? slips[0];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-64">
          <Pick value={id} onChange={(v) => (setId(v), setEmployee(""))} options={runs.map((r) => ({ value: r.id, label: `${runName(r)} · ${r.status}` }))} />
        </div>
        <div className="w-72">
          <Pick value={shown?.employee ?? ""} onChange={setEmployee} options={slips.map((s) => ({ value: s.employee, label: `${s.employee} · ${fullName(employeeOf(s.employee)!)}` }))} />
        </div>
        <Button className="ml-auto" icon={<Printer size={14} />} onClick={printDocument} disabled={!shown}>
          พิมพ์สลิป
        </Button>
      </div>
      {run?.status === "ร่าง" && <Note tone="warn">รอบนี้ยังเป็นร่าง ตัวเลขอาจเปลี่ยนจนกว่าจะอนุมัติ</Note>}
      {run && shown ? (
        <div className="mx-auto max-w-3xl">
          <SlipPaper run={run} slip={shown} />
        </div>
      ) : (
        <Note tone="info">ยังไม่มีรอบเงินเดือน</Note>
      )}
      <p className="text-center text-[12px] text-slate-500">ข้อมูลเดือน {run ? thaiMonth(run.month) : "—"} · พิมพ์ทั้งรอบได้จากหน้ารอบเงินเดือน</p>
    </div>
  );
}
