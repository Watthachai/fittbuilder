import { useState } from "react";
import { Download, Printer } from "lucide-react";
import { Badge, Button, Card, Note, Segmented } from "../ui";
import { FormModal, Paper, bahtText, downloadCsv, money, printDocument, useData } from "../kit";
import { COMPANY, EMPLOYEES, employeeOf, fullName, thaiDate, thaiMonth } from "../pe/data";
import { Pick } from "../pe/inputs";
import { RUNS, SETTINGS, TODAY, cert50, kt20k, pnd1, sso110 } from "./data";

/**
 * ภ.ง.ด.1 และ 50 ทวิ · ประกันสังคมและกองทุน — ตัวเลขจากรอบเงินเดือนที่อนุมัติแล้วเท่านั้น
 * แบบฟอร์มที่พิมพ์ออกเป็นใบแนบสรุปของบริษัท ใช้กรอกลงแบบของกรมสรรพากรและสำนักงานประกันสังคม
 */

const closedMonths = () => [...new Set(RUNS.filter((r) => r.status !== "ร่าง").map((r) => r.month))].sort().reverse();
const years = () => [...new Set(RUNS.map((r) => r.month.slice(0, 4)))].sort().reverse();
const dueDate = (month: string, day: number) => {
  const [y, m] = month.split("-").map(Number);
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
  return `${next}-${String(day).padStart(2, "0")}`;
};

function Table({ head, rows, right, total }: { head: string[]; rows: (string | number)[][]; right: number[]; total?: (string | number)[] }) {
  const cell = (v: string | number) => (typeof v === "number" ? money(v) : v);
  return (
    <table className="w-full border-collapse text-[12.5px]">
      <thead className="bg-slate-50 text-[12px] text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
        <tr>
          {head.map((h, i) => (
            <th key={h} className={"px-3 py-2 font-medium " + (right.includes(i) ? "text-right" : "text-left")}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-t border-slate-100 dark:border-slate-800">
            {r.map((v, j) => (
              <td key={j} className={"px-3 py-1.5 " + (right.includes(j) ? "text-right tabular-nums" : "")}>
                {cell(v)}
              </td>
            ))}
          </tr>
        ))}
        {total && (
          <tr className="border-t-2 border-slate-300 font-semibold dark:border-slate-600">
            {total.map((v, j) => (
              <td key={j} className={"px-3 py-2 " + (right.includes(j) ? "text-right tabular-nums" : "")}>
                {cell(v)}
              </td>
            ))}
          </tr>
        )}
      </tbody>
    </table>
  );
}

function PrintBox({ title, sub, children, onClose }: { title: string; sub: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <FormModal open size="lg" title={title} onClose={onClose}>
      <div className="mb-3 flex justify-end">
        <Button icon={<Printer size={14} />} onClick={printDocument}>
          พิมพ์ / บันทึกเป็น PDF
        </Button>
      </div>
      <Paper>
        <div className="flex items-start justify-between">
          <div>
            <p className="font-semibold">{COMPANY.name}</p>
            <p className="text-slate-600">เลขประจำตัวผู้เสียภาษีอากร {COMPANY.taxId} · {COMPANY.branch}</p>
          </div>
          <div className="text-right">
            <p className="text-[15px] font-bold">{title}</p>
            <p className="text-slate-600">{sub}</p>
          </div>
        </div>
        <div className="mt-4">{children}</div>
      </Paper>
    </FormModal>
  );
}

/* --------------------------------------------------- ภ.ง.ด.1 · 50 ทวิ */

function Cert50Paper({ year, employee }: { year: string; employee: string }) {
  const e = employeeOf(employee)!;
  const c = cert50(year, employee);
  const condition = ["หัก ณ ที่จ่าย", "ออกให้ตลอดไป", "ออกให้ครั้งเดียว"].indexOf(c.condition) + 1;
  return (
    <Paper>
      <p className="text-center text-[16px] font-bold">หนังสือรับรองการหักภาษี ณ ที่จ่าย</p>
      <p className="text-center text-slate-600">ตามมาตรา 50 ทวิ แห่งประมวลรัษฎากร · ปีภาษี {Number(year) + 543}</p>
      <div className="mt-4 space-y-3">
        <div className="rounded-md border border-slate-300 p-3">
          <p className="text-[11px] text-slate-500">ผู้มีหน้าที่หักภาษี ณ ที่จ่าย</p>
          <p className="font-semibold">{COMPANY.name}</p>
          <p className="text-slate-600">{COMPANY.address}</p>
          <p className="text-slate-600">เลขประจำตัวผู้เสียภาษีอากร {COMPANY.taxId}</p>
        </div>
        <div className="rounded-md border border-slate-300 p-3">
          <p className="text-[11px] text-slate-500">ผู้ถูกหักภาษี ณ ที่จ่าย</p>
          <p className="font-semibold">{fullName(e)}</p>
          <p className="text-slate-600">{e.address || "—"}</p>
          <p className="text-slate-600">เลขประจำตัวผู้เสียภาษีอากร {e.idCard}</p>
        </div>
        <p>
          ลำดับที่ในแบบ: <span className="font-semibold">ภ.ง.ด.1ก</span>
        </p>
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-slate-100 text-[11.5px] text-slate-600">
              <th className="border border-slate-300 px-2 py-1.5 text-left font-medium">ประเภทเงินได้พึงประเมินที่จ่าย</th>
              <th className="border border-slate-300 px-2 py-1.5 font-medium">ปีภาษีที่จ่าย</th>
              <th className="border border-slate-300 px-2 py-1.5 text-right font-medium">จำนวนเงินที่จ่าย</th>
              <th className="border border-slate-300 px-2 py-1.5 text-right font-medium">ภาษีที่หักและนำส่งไว้</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border border-slate-300 px-2 py-1.5">1. เงินเดือน ค่าจ้าง เบี้ยเลี้ยง โบนัส ฯลฯ ตามมาตรา 40 (1)</td>
              <td className="border border-slate-300 px-2 py-1.5 text-center">{Number(year) + 543}</td>
              <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{money(c.income)}</td>
              <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{money(c.tax)}</td>
            </tr>
          </tbody>
        </table>
        <p className="rounded-md bg-slate-100 px-3 py-2">ภาษีที่หักนำส่ง (ตัวอักษร) ({bahtText(c.tax)})</p>
        <p className="text-slate-600">
          เงินสมทบกองทุนประกันสังคม {money(c.sso)} บาท{c.pvd ? ` · เงินสะสมกองทุนสำรองเลี้ยงชีพ ${money(c.pvd)} บาท` : ""}
        </p>
        <p className="text-slate-600">
          ผู้จ่ายเงิน: {[1, 2, 3].map((n) => `(${n === condition ? "✓" : " "}) ${["หัก ณ ที่จ่าย", "ออกให้ตลอดไป", "ออกให้ครั้งเดียว"][n - 1]}`).join("   ")}
        </p>
      </div>
      <div className="mt-12 text-center">
        <div className="mx-auto h-10 w-56 border-b border-dotted border-slate-500" />
        <p className="mt-1.5 text-slate-600">ผู้มีหน้าที่หักภาษี ณ ที่จ่าย</p>
        <p className="text-[11px] text-slate-400">วันที่ {thaiDate(TODAY)}</p>
      </div>
    </Paper>
  );
}

export function TaxSection() {
  useData();
  const [view, setView] = useState("ภ.ง.ด.1");
  const months = closedMonths();
  const [month, setMonth] = useState(months[0] ?? TODAY.slice(0, 7));
  const [year, setYear] = useState(years()[0] ?? TODAY.slice(0, 4));
  const [printing, setPrinting] = useState(false);
  const [cert, setCert] = useState<string | null>(null);
  const rows = pnd1(month);
  const total = { income: rows.reduce((n, r) => n + r.income, 0), tax: rows.reduce((n, r) => n + r.tax, 0) };
  const paidIn = EMPLOYEES.filter((e) => cert50(year, e.code).months > 0);
  const head = ["ลำดับ", "เลขประจำตัวผู้เสียภาษี", "ชื่อผู้มีเงินได้", "วันที่จ่าย", "เงินได้ 40(1)", "ภาษีที่หัก", "เงื่อนไข"];
  const body = rows.map((r, i) => [String(i + 1), r.idCard, r.name, thaiDate(r.payDate), r.income, r.tax, `(${["หัก ณ ที่จ่าย", "ออกให้ตลอดไป", "ออกให้ครั้งเดียว"].indexOf(r.condition) + 1})`]);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented options={["ภ.ง.ด.1", "50 ทวิ"]} value={view} onChange={setView} />
        {view === "ภ.ง.ด.1" ? (
          <div className="ml-auto flex flex-wrap gap-2">
            <div className="w-48">
              <Pick value={month} onChange={setMonth} options={months.map((m) => ({ value: m, label: thaiMonth(m) }))} />
            </div>
            <Button variant="secondary" icon={<Download size={14} />} onClick={() => downloadCsv(`ภงด1-${month}.csv`, head, body)}>
              ส่งออก Excel
            </Button>
            <Button variant="secondary" icon={<Printer size={14} />} onClick={() => setPrinting(true)} disabled={!rows.length}>
              พิมพ์ใบแนบ
            </Button>
          </div>
        ) : (
          <div className="ml-auto w-40">
            <Pick value={year} onChange={setYear} options={years().map((y) => ({ value: y, label: `ปีภาษี ${Number(y) + 543}` }))} />
          </div>
        )}
      </div>
      {view === "ภ.ง.ด.1" ? (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Card title="ผู้มีเงินได้">
              <p className="px-4 py-3 text-[20px] font-semibold tabular-nums">{rows.length} ราย</p>
            </Card>
            <Card title="เงินได้รวม">
              <p className="px-4 py-3 text-[20px] font-semibold tabular-nums">{money(total.income)}</p>
            </Card>
            <Card title="ภาษีที่นำส่ง">
              <p className="px-4 py-3 text-[20px] font-semibold tabular-nums">{money(total.tax)}</p>
            </Card>
          </div>
          <Note tone="info">
            ยื่น ภ.ง.ด.1 เดือน{thaiMonth(month)} ภายใน {thaiDate(dueDate(month, 7))} (ยื่นออนไลน์ได้ถึง {thaiDate(dueDate(month, 15))}) · นับเฉพาะรอบที่อนุมัติแล้ว
          </Note>
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
            <Table head={head} rows={body} right={[4, 5]} total={["", "", "รวม", "", total.income, total.tax, ""]} />
          </div>
          {printing && (
            <PrintBox title="ใบแนบ ภ.ง.ด.1" sub={`เดือนที่จ่ายเงินได้ ${thaiMonth(month)}`} onClose={() => setPrinting(false)}>
              <Table head={head} rows={body} right={[4, 5]} total={["", "", "รวม", "", total.income, total.tax, ""]} />
            </PrintBox>
          )}
        </>
      ) : (
        <>
          <Note tone="info">ออกให้พนักงานทุกคนที่มีเงินได้ในปี ภายในเดือนกุมภาพันธ์ของปีถัดไป และเมื่อพนักงานลาออก</Note>
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 text-[13px] dark:divide-slate-800 dark:border-slate-700">
            {paidIn.map((e) => {
              const c = cert50(year, e.code);
              return (
                <div key={e.code} className="flex flex-wrap items-center gap-3 px-4 py-2">
                  <span className="w-20 tabular-nums text-slate-500">{e.code}</span>
                  <span className="flex-1">{fullName(e)}</span>
                  {e.status === "ลาออก" && <Badge tone="idle">ลาออก</Badge>}
                  <span className="w-20 text-right text-slate-500">{c.months} เดือน</span>
                  <span className="w-32 text-right tabular-nums">{money(c.income)}</span>
                  <span className="w-28 text-right tabular-nums">ภาษี {money(c.tax)}</span>
                  <Button variant="ghost" icon={<Printer size={14} />} onClick={() => setCert(e.code)}>
                    50 ทวิ
                  </Button>
                </div>
              );
            })}
          </div>
          {cert && (
            <FormModal open size="lg" title={`50 ทวิ · ${fullName(employeeOf(cert)!)}`} onClose={() => setCert(null)}>
              <div className="mb-3 flex justify-end">
                <Button icon={<Printer size={14} />} onClick={printDocument}>
                  พิมพ์ / บันทึกเป็น PDF
                </Button>
              </div>
              <Cert50Paper year={year} employee={cert} />
            </FormModal>
          )}
        </>
      )}
    </div>
  );
}

/* ---------------------------------------------- ประกันสังคมและกองทุน */

export function SsoSection() {
  useData();
  const [view, setView] = useState("สปส.1-10");
  const months = closedMonths();
  const [month, setMonth] = useState(months[0] ?? TODAY.slice(0, 7));
  const [year, setYear] = useState(years()[0] ?? TODAY.slice(0, 4));
  const [printing, setPrinting] = useState(false);
  const rows = sso110(month);
  const wage = rows.reduce((n, r) => n + r.wage, 0);
  const mine = rows.reduce((n, r) => n + r.contribution, 0);
  const theirs = rows.reduce((n, r) => n + r.employer, 0);
  const head = ["ลำดับ", "เลขประจำตัวประชาชน", "ชื่อ-นามสกุล", "ค่าจ้างที่ใช้คำนวณ", "เงินสมทบลูกจ้าง", "เงินสมทบนายจ้าง"];
  const body = rows.map((r, i) => [String(i + 1), r.idCard, r.name, r.wage, r.contribution, r.employer]);
  const k = kt20k(year);
  const welfareStarted = TODAY >= SETTINGS.welfareStart;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented options={["สปส.1-10", "กองทุนสงเคราะห์ลูกจ้าง", "กท.20ก"]} value={view} onChange={setView} />
        {view === "สปส.1-10" && (
          <div className="ml-auto flex flex-wrap gap-2">
            <div className="w-48">
              <Pick value={month} onChange={setMonth} options={months.map((m) => ({ value: m, label: thaiMonth(m) }))} />
            </div>
            <Button variant="secondary" icon={<Download size={14} />} onClick={() => downloadCsv(`สปส1-10-${month}.csv`, head, body)}>
              ส่งออก Excel
            </Button>
            <Button variant="secondary" icon={<Printer size={14} />} onClick={() => setPrinting(true)} disabled={!rows.length}>
              พิมพ์แบบรายงาน
            </Button>
          </div>
        )}
        {view === "กท.20ก" && (
          <div className="ml-auto w-40">
            <Pick value={year} onChange={setYear} options={years().map((y) => ({ value: y, label: `ปี ${Number(y) + 543}` }))} />
          </div>
        )}
      </div>
      {view === "สปส.1-10" && (
        <>
          <div className="grid gap-3 sm:grid-cols-4">
            {[
              ["ผู้ประกันตน", `${rows.length} คน`],
              ["ค่าจ้างที่ใช้คำนวณ", money(wage)],
              ["เงินสมทบลูกจ้าง", money(mine)],
              ["เงินสมทบนายจ้าง", money(theirs)],
            ].map(([l, v]) => (
              <Card key={l} title={l}>
                <p className="px-4 py-3 text-[20px] font-semibold tabular-nums">{v}</p>
              </Card>
            ))}
          </div>
          <Note tone="info">
            นำส่งเงินสมทบเดือน{thaiMonth(month)} รวม {money(mine + theirs)} บาท ภายใน {thaiDate(dueDate(month, 15))} · บัญชีนายจ้าง {SETTINGS.ssoAccount} สาขา {SETTINGS.ssoBranch} · อัตรา {SETTINGS.ssoRate}% ค่าจ้าง {money(SETTINGS.ssoMinWage)}–{money(SETTINGS.ssoMaxWage)}
          </Note>
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
            <Table head={head} rows={body} right={[3, 4, 5]} total={["", "", "รวม", wage, mine, theirs]} />
          </div>
          {printing && (
            <PrintBox title="แบบรายการแสดงการส่งเงินสมทบ (สปส.1-10)" sub={`ค่าจ้างเดือน ${thaiMonth(month)} · บัญชีนายจ้าง ${SETTINGS.ssoAccount}`} onClose={() => setPrinting(false)}>
              <Table head={head} rows={body} right={[3, 4, 5]} total={["", "", "รวม", wage, mine, theirs]} />
              <p className="mt-3">รวมเงินสมทบทั้งสิ้น {money(mine + theirs)} บาท ({bahtText(mine + theirs)})</p>
            </PrintBox>
          )}
        </>
      )}
      {view === "กองทุนสงเคราะห์ลูกจ้าง" && (
        <Card title="กองทุนสงเคราะห์ลูกจ้าง (สกล.3)" subtitle="สำหรับพนักงานที่ไม่ได้เป็นสมาชิกกองทุนสำรองเลี้ยงชีพ">
          <div className="space-y-3 p-4 text-[13px]">
            <div className="flex items-center gap-2">
              <Badge tone={welfareStarted ? "ok" : "warn"} dot>
                {welfareStarted ? "เริ่มหักแล้ว" : "ยังไม่เริ่ม"}
              </Badge>
              <span>
                เริ่มหัก {thaiDate(SETTINGS.welfareStart)} · ลูกจ้างและนายจ้างฝ่ายละ {SETTINGS.welfareRate}% ของค่าจ้าง
              </span>
            </div>
            <p className="text-slate-600">
              พนักงานที่อยู่ในเกณฑ์ตอนนี้ {EMPLOYEES.filter((e) => e.status === "ทำงานอยู่" && !e.pvdRate).length} คน · สมาชิกกองทุนสำรองเลี้ยงชีพ{" "}
              {EMPLOYEES.filter((e) => e.status === "ทำงานอยู่" && e.pvdRate).length} คนไม่ต้องจ่าย
            </p>
            <Note tone="info">รอบเงินเดือนตั้งแต่เดือนที่เริ่มหักคำนวณเงินสะสมให้อัตโนมัติ ปรับวันเริ่มและอัตราได้ที่ตั้งค่าเงินเดือน ตรวจกับประกาศล่าสุดก่อนใช้จริง</Note>
          </div>
        </Card>
      )}
      {view === "กท.20ก" && (
        <>
          <Note tone="info">แบบแสดงเงินค่าจ้างประจำปีเพื่อคำนวณเงินสมทบกองทุนเงินทดแทน ยื่นภายในวันที่ 28 กุมภาพันธ์ของปีถัดไป · ค่าจ้างต่อคนนับไม่เกิน 240,000 บาทต่อปี</Note>
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
            <Table
              head={["เดือน", "จำนวนลูกจ้าง", "ค่าจ้าง"]}
              rows={k.map((x) => [thaiMonth(x.month), `${x.people} คน`, x.wages])}
              right={[1, 2]}
              total={["รวมทั้งปี", "", k.reduce((n, x) => n + x.wages, 0)]}
            />
          </div>
          <div className="grid gap-2 rounded-xl border border-slate-200 p-3 text-[13px] sm:grid-cols-2 dark:border-slate-700">
            <p>
              สำนักงาน <span className="font-medium">{SETTINGS.wcOffice || "—"}</span>
            </p>
            <p>
              รหัสกิจการ <span className="font-medium">{SETTINGS.wcCode || "ยังไม่ได้ตั้งค่า"}</span>
            </p>
            <p>
              อัตราเงินสมทบ <span className="font-medium">{SETTINGS.wcRate}%</span>
            </p>
            <p>
              เงินสมทบโดยประมาณ <span className="font-semibold tabular-nums">{money((k.reduce((n, x) => n + x.wages, 0) * SETTINGS.wcRate) / 100)} บาท</span>
            </p>
          </div>
        </>
      )}
    </div>
  );
}
