import { useState } from "react";
import type { ReactNode } from "react";
import { Download, Printer } from "lucide-react";
import { Button, Segmented, Select } from "../ui";
import { FormModal, Paper, downloadCsv, money, printDocument, useData } from "../kit";
import { COMPANY, DOCS, PRODUCTS, TODAY, aging, avgCost, collections, contactOf, docTotals, onHand, salesBy, salesDocs, signOf, thaiDate, vatReport } from "./data";
import type { Doc } from "./data";
import { shownStatus } from "./docs";
import type { Open } from "./docs";

/**
 * รายงานขาย — ทุกตัวเลขอ่านจากเอกสารที่ออกจริงในช่วงที่เลือก
 * ใบลดหนี้หักออก ใบเพิ่มหนี้บวกเข้า เอกสารที่ยกเลิกไม่นับ
 */

export type Period = { label: string; from: string; to: string };

const ym = TODAY.slice(0, 7);
const lastDay = (ymStr: string) => {
  const [y, m] = ymStr.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};
const shiftMonth = (ymStr: string, by: number) => {
  const [y, m] = ymStr.split("-").map(Number);
  const d = new Date(Date.UTC(y, m - 1 + by, 1));
  return d.toISOString().slice(0, 7);
};

export const PERIODS: Period[] = [
  { label: "เดือนนี้", from: `${ym}-01`, to: lastDay(ym) },
  { label: "เดือนก่อน", from: `${shiftMonth(ym, -1)}-01`, to: lastDay(shiftMonth(ym, -1)) },
  { label: "3 เดือนล่าสุด", from: `${shiftMonth(ym, -2)}-01`, to: lastDay(ym) },
  { label: "ปีนี้", from: `${TODAY.slice(0, 4)}-01-01`, to: `${TODAY.slice(0, 4)}-12-31` },
];

export const periodOf = (label: string) => PERIODS.find((p) => p.label === label) ?? PERIODS[0];

type Table = { head: string[]; rows: (string | number)[][]; right: number[]; total?: (string | number)[]; open?: (string | undefined)[] };

/** ตารางรายงาน พร้อมส่งออกและพิมพ์ — ตัวเลขชิดขวา แถวที่เป็นเอกสารกดเปิดได้ */
export function ReportTable({ title, period, table, open }: { title: string; period: Period; table: Table; open?: Open }) {
  const [printing, setPrinting] = useState(false);
  const cell = (v: string | number) => (typeof v === "number" ? money(v) : v || "—");
  const body = (forPaper: boolean) => (
    <table className={"w-full text-[13px] " + (forPaper ? "border-collapse" : "")}>
      <thead className={forPaper ? "bg-slate-100 text-[11.5px] text-slate-600" : "bg-slate-50 text-[12px] text-slate-500 dark:bg-slate-800/60"}>
        <tr>
          {table.head.map((h, i) => (
            <th key={h} className={(forPaper ? "border border-slate-300 " : "") + "px-3 py-2 font-medium " + (table.right.includes(i) ? "text-right" : "text-left")}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {table.rows.length === 0 && (
          <tr>
            <td colSpan={table.head.length} className="px-3 py-6 text-center text-slate-400">
              ไม่มีรายการในช่วงนี้
            </td>
          </tr>
        )}
        {table.rows.map((r, k) => (
          <tr key={k} className={forPaper ? "" : "border-t border-slate-100 dark:border-slate-800"}>
            {r.map((v, i) => (
              <td key={i} className={(forPaper ? "border border-slate-300 " : "") + "px-3 py-1.5 " + (table.right.includes(i) ? "text-right tabular-nums" : "")}>
                {!forPaper && i === 1 && table.open?.[k] && open ? (
                  <button type="button" className="font-medium text-sky-600 hover:underline dark:text-sky-400" onClick={() => open({ kind: "view", no: table.open![k]! })}>
                    {v}
                  </button>
                ) : (
                  cell(v)
                )}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
      {table.total && (
        <tfoot>
          <tr className={"font-semibold " + (forPaper ? "" : "border-t-2 border-slate-300 dark:border-slate-600")}>
            {table.total.map((v, i) => (
              <td key={i} className={(forPaper ? "border border-slate-300 " : "") + "px-3 py-2 " + (table.right.includes(i) ? "text-right tabular-nums" : "")}>
                {typeof v === "number" ? money(v) : v}
              </td>
            ))}
          </tr>
        </tfoot>
      )}
    </table>
  );
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-[13px] text-slate-500">
          {title} · {thaiDate(period.from)} – {thaiDate(period.to)} · {table.rows.length} รายการ
        </p>
        <Button className="ml-auto" variant="secondary" icon={<Download size={14} />} onClick={() => downloadCsv(`${title}-${period.from}.csv`, table.head, table.total ? [...table.rows, table.total] : table.rows)}>
          ดาวน์โหลด Excel
        </Button>
        <Button variant="secondary" icon={<Printer size={14} />} onClick={() => setPrinting(true)}>
          พิมพ์รายงาน
        </Button>
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">{body(false)}</div>
      <FormModal open={printing} size="lg" title={`พิมพ์${title}`} onClose={() => setPrinting(false)}>
        <div className="mb-3 flex justify-end">
          <Button icon={<Printer size={14} />} onClick={printDocument}>
            พิมพ์ / บันทึกเป็น PDF
          </Button>
        </div>
        <Paper>
          <p className="text-[16px] font-bold">{COMPANY.name}</p>
          <p className="text-slate-600">
            {title} · {thaiDate(period.from)} – {thaiDate(period.to)}
          </p>
          <div className="mt-4">{body(true)}</div>
          <p className="mt-4 text-[11px] text-slate-400">พิมพ์เมื่อ {thaiDate(TODAY)}</p>
        </Paper>
      </FormModal>
    </div>
  );
}

const name = (code: string) => contactOf(code)?.name ?? "—";
const sum = (rows: (string | number)[][], i: number) => rows.reduce((n, r) => n + (typeof r[i] === "number" ? (r[i] as number) : 0), 0);

export const SALES_REPORTS = ["สรุปยอดขาย", "ยอดขายตามสินค้า", "ยอดขายตามลูกค้า", "ยอดขายตามพนักงานขาย", "ยอดขายตามโปรเจ็ค", "ใบวางบิล", "การเก็บเงิน", "ลูกหนี้ตามเอกสาร", "ภาษีขาย", "สรุปสินค้าคงเหลือ"];

function salesTable(report: string, p: Period): Table {
  if (report === "สรุปยอดขาย") {
    const docs = salesDocs(p.from, p.to).sort((a, b) => a.date.localeCompare(b.date));
    const rows = docs.map((d) => {
      const t = docTotals(d);
      return [thaiDate(d.date), d.no, name(d.contact), signOf(d) * t.vatBase, signOf(d) * t.vat, signOf(d) * t.total, shownStatus(d)];
    });
    return { head: ["วันที่", "เลขที่เอกสาร", "ลูกค้า", "มูลค่าก่อนภาษี", "ภาษีมูลค่าเพิ่ม", "ยอดรวมสุทธิ", "สถานะ"], rows, right: [3, 4, 5], total: ["รวม", "", "", sum(rows, 3), sum(rows, 4), sum(rows, 5), ""], open: docs.map((d) => d.no) };
  }
  if (report === "ยอดขายตามสินค้า" || report === "ยอดขายตามลูกค้า" || report === "ยอดขายตามพนักงานขาย") {
    const key = report === "ยอดขายตามสินค้า" ? (_: Doc, l: { name: string; product: string }) => (l.product ? l.name : "รายการที่ไม่ได้ผูกสินค้า") : report === "ยอดขายตามลูกค้า" ? (d: Doc) => name(d.contact) : (d: Doc) => d.salesperson || "ไม่ระบุ";
    const data = salesBy(p.from, p.to, key);
    const rows = data.map((r) => [r.key, r.qty, r.amount]);
    const head = report === "ยอดขายตามสินค้า" ? "สินค้า/บริการ" : report === "ยอดขายตามลูกค้า" ? "ลูกค้า" : "พนักงานขาย";
    return { head: [head, "จำนวน", "ยอดขายก่อนภาษี"], rows: rows.map((r) => [r[0], Number(r[1]), r[2]]), right: [1, 2], total: ["รวม", "", sum(rows, 2)] };
  }
  if (report === "ยอดขายตามโปรเจ็ค") {
    const rows = salesBy(p.from, p.to, (d) => d.project || "ไม่ระบุโปรเจ็ค").map((r) => [r.key, r.amount]);
    return { head: ["โปรเจ็ค", "ยอดขายก่อนภาษี"], rows, right: [1], total: ["รวม", sum(rows, 1)] };
  }
  if (report === "สรุปสินค้าคงเหลือ") {
    const rows = PRODUCTS.filter((x) => x.type === "นับสต็อก").map((x) => {
      const qty = onHand(x.code);
      return [x.code, x.name, x.unit, qty.toLocaleString("th-TH"), avgCost(x.code), Math.round(qty * avgCost(x.code) * 100) / 100];
    });
    return { head: ["รหัสสินค้า", "สินค้า", "หน่วย", "คงเหลือ ณ วันนี้", "ต้นทุนเฉลี่ย", "มูลค่าคงเหลือ"], rows, right: [3, 4, 5], total: ["รวม", "", "", "", "", sum(rows, 5)] };
  }
  if (report === "ใบวางบิล") {
    const docs = DOCS.filter((d) => d.kind === "BL" && d.date >= p.from && d.date <= p.to);
    const rows = docs.map((d) => [thaiDate(d.date), d.no, name(d.contact), thaiDate(d.dueDate), docTotals(d).total, shownStatus(d)]);
    return { head: ["วันที่", "เลขที่เอกสาร", "ลูกค้า", "ครบกำหนด", "ยอดวางบิล", "สถานะ"], rows, right: [4], total: ["รวม", "", "", "", sum(rows, 4), ""], open: docs.map((d) => d.no) };
  }
  if (report === "การเก็บเงิน") {
    const data = collections(p.from, p.to);
    const rows = data.map((c) => [thaiDate(c.doc.payment!.date), c.doc.no, name(c.doc.contact), c.doc.payment!.method, c.doc.payment!.account, c.amount]);
    return { head: ["วันที่รับเงิน", "เลขที่เอกสาร", "ลูกค้า", "ช่องทาง", "บัญชี", "ยอดรับ"], rows, right: [5], total: ["รวม", "", "", "", "", sum(rows, 5)], open: data.map((c) => c.doc.no) };
  }
  if (report === "ลูกหนี้ตามเอกสาร") {
    const rows = aging(["IV"]).map((a) => [name(a.contact), a.current, a.d30, a.d60, a.d90, a.over, a.total]);
    return { head: ["ลูกค้า", "ยังไม่ครบกำหนด", "เกิน 1–30 วัน", "31–60 วัน", "61–90 วัน", "เกิน 90 วัน", "รวมค้างรับ"], rows, right: [1, 2, 3, 4, 5, 6], total: ["รวม", sum(rows, 1), sum(rows, 2), sum(rows, 3), sum(rows, 4), sum(rows, 5), sum(rows, 6)] };
  }
  const data = vatReport(["IV", "CA", "CN", "DN"], p.from, p.to).sort((a, b) => a.doc.date.localeCompare(b.doc.date));
  const rows = data.map((v) => [thaiDate(v.doc.date), v.doc.no, name(v.doc.contact), contactOf(v.doc.contact)?.taxId ?? "", contactOf(v.doc.contact)?.branch ?? "", v.base, v.vat]);
  return { head: ["วันที่", "เลขที่ใบกำกับภาษี", "ผู้ซื้อ", "เลขประจำตัวผู้เสียภาษี", "สาขา", "มูลค่าสินค้าหรือบริการ", "ภาษีมูลค่าเพิ่ม"], rows, right: [5, 6], total: ["รวม", "", "", "", "", sum(rows, 5), sum(rows, 6)], open: data.map((v) => v.doc.no) };
}

export function SalesReports({ open, extra }: { open: Open; extra?: ReactNode }) {
  useData();
  const [report, setReport] = useState(SALES_REPORTS[0]);
  const [period, setPeriod] = useState(PERIODS[0].label);
  const p = periodOf(period);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented options={SALES_REPORTS} value={report} onChange={setReport} />
        <Select className="ml-auto w-44" value={period} onChange={setPeriod} options={PERIODS.map((x) => x.label)} />
        {extra}
      </div>
      <ReportTable title={`รายงาน${report}`} period={p} table={salesTable(report, p)} open={open} />
    </div>
  );
}
