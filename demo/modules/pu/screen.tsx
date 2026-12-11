import { useState } from "react";
import {
  AlarmClock,
  ArrowRight,
  Banknote,
  ClipboardList,
  Plus,
  Receipt,
  ScanText,
  Wallet,
} from "lucide-react";
import {
  Button,
  Card,
  Donut,
  Note,
  PageHead,
  Segmented,
  Select,
  StatStrip,
  swatchFor,
} from "../ui";
import { money, useData } from "../kit";
import {
  CONTACTS,
  DOCS,
  KIND_LABEL,
  TODAY,
  aging,
  contactOf,
  docTotals,
  docsOf,
  outstanding,
  payState,
  productOf,
  thaiDate,
  vatReport,
} from "../sl/data";
import type { Doc, DocKind } from "../sl/data";
import {
  DocList,
  NewButton,
  StatusBadge,
  shownStatus,
  useDesk,
} from "../sl/docs";
import type { Open } from "../sl/docs";
import { PERIODS, ReportTable, periodOf } from "../sl/reports";
import type { Period } from "../sl/reports";
import { WHT_CERTS, expensesByCategory, pendingWht } from "./data";
import { WhtSection } from "./wht";
import { AssetsSection } from "./assets";
import { BillImport } from "./bills";
import { billReader } from "./reader";
import type { BillReader } from "./reader";

/**
 * ซื้อและค่าใช้จ่าย — ใบสั่งซื้อ → ใบรับสินค้า → ใบสำคัญจ่าย, บันทึกค่าใช้จ่ายตามหมวด,
 * หัก ณ ที่จ่ายพร้อมหนังสือรับรอง 50 ทวิ, ทะเบียนสินทรัพย์ และรายงานซื้อและภาษี
 */

const TABS = [
  "ใบสั่งซื้อ",
  "ใบรับสินค้า",
  "ค่าใช้จ่าย",
  "หัก ณ ที่จ่าย",
  "ใบสำคัญจ่าย",
  "ทะเบียนสินทรัพย์",
  "รายงานซื้อและภาษี",
];
const KIND_OF: Record<string, DocKind> = {
  ใบสั่งซื้อ: "PO",
  ใบรับสินค้า: "RI",
  ค่าใช้จ่าย: "EXP",
  ใบสำคัญจ่าย: "PAY",
};

const name = (code: string) => contactOf(code)?.name ?? "—";
const sum = (rows: (string | number)[][], i: number) =>
  rows.reduce(
    (n, r) => n + (typeof r[i] === "number" ? (r[i] as number) : 0),
    0,
  );
const within = (d: Doc, p: Period) => d.date >= p.from && d.date <= p.to;

const REPORTS = [
  "ใบสั่งซื้อ",
  "ใบรับสินค้า",
  "ใบรับสินค้าตามสินค้า",
  "สรุปค่าใช้จ่าย",
  "การชำระเงิน",
  "เจ้าหนี้ตามเอกสาร",
  "ภาษีซื้อ",
  "ภาษีหัก ณ ที่จ่าย",
];

function reportTable(report: string, p: Period) {
  if (report === "ใบสั่งซื้อ" || report === "ใบรับสินค้า") {
    const kind: DocKind = report === "ใบสั่งซื้อ" ? "PO" : "RI";
    const docs = docsOf(kind).filter((d) => within(d, p));
    const rows = docs.map((d) => [
      thaiDate(d.date),
      d.no,
      name(d.contact),
      thaiDate(d.dueDate),
      docTotals(d).total,
      shownStatus(d),
    ]);
    return {
      head: ["วันที่", "เลขที่เอกสาร", "ผู้จำหน่าย", "ครบกำหนด", "ยอดรวมสุทธิ", "สถานะ"],
      rows,
      right: [4],
      total: ["รวม", "", "", "", sum(rows, 4), ""],
      open: docs.map((d) => d.no),
    };
  }
  if (report === "ใบรับสินค้าตามสินค้า") {
    const m = new Map<string, { qty: number; amount: number; unit: string }>();
    for (const d of docsOf("RI").filter(
      (x) => x.status !== "ยกเลิก" && within(x, p),
    )) {
      for (const l of d.lines) {
        const key = l.product ? (productOf(l.product)?.name ?? l.name) : l.name;
        const row = m.get(key) ?? { qty: 0, amount: 0, unit: l.unit };
        row.qty += l.qty;
        row.amount += l.qty * l.price;
        m.set(key, row);
      }
    }
    const rows = [...m.entries()].map(([k, v]) => [
      k,
      `${v.qty.toLocaleString("th-TH")} ${v.unit}`,
      v.amount,
    ]);
    return {
      head: ["สินค้า", "จำนวนรับ", "มูลค่าก่อนภาษี"],
      rows,
      right: [2],
      total: ["รวม", "", sum(rows, 2)],
    };
  }
  if (report === "สรุปค่าใช้จ่าย") {
    const rows = expensesByCategory(p.from, p.to).map((r) => [
      r.category,
      r.count,
      r.amount,
    ]);
    return {
      head: ["หมวดหมู่", "จำนวนรายการ", "ยอดก่อนภาษี"],
      rows: rows.map((r) => [r[0], String(r[1]), r[2]]),
      right: [1, 2],
      total: ["รวม", "", sum(rows, 2)],
    };
  }
  if (report === "การชำระเงิน") {
    const docs = DOCS.filter(
      (d) =>
        d.status !== "ยกเลิก" &&
        d.payment &&
        (d.kind === "PAY" || d.kind === "EXP") &&
        d.payment.date >= p.from &&
        d.payment.date <= p.to,
    );
    const rows = docs.map((d) => [
      thaiDate(d.payment!.date),
      d.no,
      name(d.contact),
      d.payment!.method,
      d.payment!.account,
      d.kind === "PAY"
        ? d.refs.reduce((n, r) => n + r.amount, 0)
        : docTotals(d).payable,
    ]);
    return {
      head: ["วันที่จ่าย", "เลขที่เอกสาร", "ผู้รับเงิน", "ช่องทาง", "บัญชี", "ยอดจ่าย"],
      rows,
      right: [5],
      total: ["รวม", "", "", "", "", sum(rows, 5)],
      open: docs.map((d) => d.no),
    };
  }
  if (report === "เจ้าหนี้ตามเอกสาร") {
    const rows = aging(["RI", "EXP"]).map((a) => [
      name(a.contact),
      a.current,
      a.d30,
      a.d60,
      a.d90,
      a.over,
      a.total,
    ]);
    return {
      head: [
        "ผู้จำหน่าย",
        "ยังไม่ครบกำหนด",
        "เกิน 1–30 วัน",
        "31–60 วัน",
        "61–90 วัน",
        "เกิน 90 วัน",
        "รวมค้างจ่าย",
      ],
      rows,
      right: [1, 2, 3, 4, 5, 6],
      total: [
        "รวม",
        sum(rows, 1),
        sum(rows, 2),
        sum(rows, 3),
        sum(rows, 4),
        sum(rows, 5),
        sum(rows, 6),
      ],
    };
  }
  if (report === "ภาษีซื้อ") {
    const data = vatReport(["RI", "EXP"], p.from, p.to).sort((a, b) =>
      a.doc.date.localeCompare(b.doc.date),
    );
    const rows = data.map((v) => [
      thaiDate(v.doc.date),
      v.doc.no,
      name(v.doc.contact),
      contactOf(v.doc.contact)?.taxId ?? "",
      contactOf(v.doc.contact)?.branch ?? "",
      v.base,
      v.vat,
    ]);
    return {
      head: [
        "วันที่",
        "เลขที่เอกสาร",
        "ผู้ขาย",
        "เลขประจำตัวผู้เสียภาษี",
        "สาขา",
        "มูลค่าสินค้าหรือบริการ",
        "ภาษีมูลค่าเพิ่ม",
      ],
      rows,
      right: [5, 6],
      total: ["รวม", "", "", "", "", sum(rows, 5), sum(rows, 6)],
      open: data.map((v) => v.doc.no),
    };
  }
  const certs = WHT_CERTS.filter(
    (c) => c.status !== "ยกเลิก" && c.date >= p.from && c.date <= p.to,
  );
  const rows = certs.map((c) => [
    thaiDate(c.date),
    c.no,
    name(c.contact),
    c.form,
    `${c.income} ${c.rate}%`,
    c.base,
    c.tax,
  ]);
  return {
    head: ["วันที่", "เลขที่", "ผู้ถูกหัก", "แบบ", "ประเภทเงินได้", "เงินได้ที่จ่าย", "ภาษีที่หัก"],
    rows,
    right: [5, 6],
    total: ["รวม", "", "", "", "", sum(rows, 5), sum(rows, 6)],
  };
}

function PurchaseReports({ open }: { open: Open }) {
  useData();
  const [report, setReport] = useState(REPORTS[0]);
  const [period, setPeriod] = useState(PERIODS[0].label);
  const p = periodOf(period);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented options={REPORTS} value={report} onChange={setReport} />
        <Select
          className="ml-auto w-44"
          value={period}
          onChange={setPeriod}
          options={PERIODS.map((x) => x.label)}
        />
      </div>
      <ReportTable
        title={`รายงาน${report}`}
        period={p}
        table={reportTable(report, p)}
        open={open}
      />
    </div>
  );
}

function Overview({
  open,
  onOpenSection,
}: {
  open: Open;
  onOpenSection?: (i: number) => void;
}) {
  useData();
  const month = PERIODS[0];
  const byCat = expensesByCategory(month.from, month.to);
  const spent = byCat.reduce((n, r) => n + r.amount, 0);
  const paidOut = DOCS.filter(
    (d) =>
      d.status !== "ยกเลิก" &&
      d.payment &&
      (d.kind === "PAY" || d.kind === "EXP") &&
      d.payment.date >= month.from &&
      d.payment.date <= month.to,
  ).reduce(
    (n, d) =>
      n +
      (d.kind === "PAY"
        ? d.refs.reduce((m, r) => m + r.amount, 0)
        : docTotals(d).payable),
    0,
  );
  const owing = DOCS.filter(
    (d) => (d.kind === "RI" || d.kind === "EXP") && d.status !== "ยกเลิก",
  );
  const payable = owing.reduce((n, d) => n + outstanding(d.no), 0);
  const late = owing.filter((d) => payState(d.no) === "เกินกำหนด");
  const go = (tab: string) => onOpenSection?.(TABS.indexOf(tab));
  const todo = [
    {
      label: "ใบสั่งซื้อรออนุมัติ",
      count: docsOf("PO").filter((d) => d.status === "รออนุมัติ").length,
      tab: "ใบสั่งซื้อ",
    },
    {
      label: "ใบสั่งซื้อรอรับสินค้า",
      count: docsOf("PO").filter((d) => d.status === "อนุมัติแล้ว").length,
      tab: "ใบสั่งซื้อ",
    },
    {
      label: "ใบสำคัญจ่ายรอจ่ายเงิน",
      count: docsOf("PAY").filter((d) => d.status === "รอดำเนินการ").length,
      tab: "ใบสำคัญจ่าย",
    },
    {
      label: "หัก ณ ที่จ่ายรอออกหนังสือรับรอง",
      count: pendingWht().length,
      tab: "หัก ณ ที่จ่าย",
    },
  ];
  return (
    <div className="space-y-4">
      <PageHead
        title="ซื้อและค่าใช้จ่าย"
        meta={`ภาพรวม ณ ${thaiDate(TODAY)} · ${CONTACTS.filter((c) => c.kind !== "ลูกค้า").length} ผู้จำหน่าย`}
        right={
          <div className="flex flex-wrap gap-2">
            <NewButton kind="PO" open={open} />
            <NewButton kind="EXP" open={open} label="บันทึกค่าใช้จ่าย" />
          </div>
        }
      />
      <StatStrip
        title="ตัวเลขสำคัญ"
        icon={<Banknote size={15} />}
        cells={[
          {
            icon: <Receipt size={15} />,
            label: "ค่าใช้จ่ายเดือนนี้",
            value: money(spent),
            sub: "ก่อนภาษี",
          },
          {
            icon: <Wallet size={15} />,
            label: "จ่ายเงินเดือนนี้",
            value: money(paidOut),
            sub: "ใบสำคัญจ่ายและค่าใช้จ่าย",
          },
          {
            icon: <ClipboardList size={15} />,
            label: "ยอดค้างจ่าย",
            value: money(payable),
            sub: `${owing.filter((d) => outstanding(d.no) > 0).length} เอกสาร`,
          },
          {
            icon: <AlarmClock size={15} />,
            label: "เกินกำหนดชำระ",
            value: money(late.reduce((n, d) => n + outstanding(d.no), 0)),
            sub: `${late.length} เอกสาร`,
            tone: late.length ? "bad" : undefined,
          },
        ]}
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card
          title="ค่าใช้จ่ายตามหมวดหมู่"
          subtitle="เดือนนี้ ก่อนภาษี"
          className="lg:col-span-2"
        >
          <div className="p-4">
            {byCat.length ? (
              <Donut
                segments={byCat
                  .slice(0, 6)
                  .map((r) => ({
                    label: r.category,
                    value: r.amount,
                    swatch: swatchFor(r.category),
                  }))}
                format={(n) => money(n)}
                center={
                  <span className="text-[12px] text-slate-500">
                    {money(spent)}
                  </span>
                }
              />
            ) : (
              <Note tone="info">ยังไม่มีค่าใช้จ่ายเดือนนี้</Note>
            )}
          </div>
        </Card>
        <Card title="งานที่ต้องทำ" subtitle="กดเพื่อเปิดเมนูนั้น">
          <div className="space-y-2 p-4">
            {todo.map((t) => (
              <button
                key={t.label}
                type="button"
                onClick={() => go(t.tab)}
                className="flex w-full items-center gap-3 rounded-lg border border-slate-200 px-3 py-2 text-left text-[13px] hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/50"
              >
                <span className="flex-1">{t.label}</span>
                <span className="font-semibold tabular-nums">{t.count}</span>
                <ArrowRight size={14} className="text-slate-400" />
              </button>
            ))}
          </div>
        </Card>
      </div>
      <Card
        title="เจ้าหนี้ที่ต้องจ่าย"
        subtitle="ใบรับสินค้าและค่าใช้จ่ายที่ยังค้าง เรียงตามครบกำหนด"
        action={
          <Button
            variant="ghost"
            icon={<Plus size={14} />}
            onClick={() => open({ kind: "voucher" })}
          >
            สร้างใบสำคัญจ่าย
          </Button>
        }
      >
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {owing
            .filter((d) => outstanding(d.no) > 0)
            .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
            .slice(0, 8)
            .map((d) => (
              <button
                key={d.no}
                type="button"
                onClick={() => open({ kind: "view", no: d.no })}
                className="flex w-full items-center gap-3 px-4 py-2 text-left text-[13px] hover:bg-slate-50 dark:hover:bg-slate-800/50"
              >
                <span className="w-28 tabular-nums text-slate-500">
                  ครบ {thaiDate(d.dueDate)}
                </span>
                <span className="w-40 font-medium tabular-nums">{d.no}</span>
                <span className="flex-1 truncate">{name(d.contact)}</span>
                <span className="tabular-nums">{money(outstanding(d.no))}</span>
                <StatusBadge d={d} />
              </button>
            ))}
        </div>
      </Card>
    </div>
  );
}

export default function PuScreen({
  section,
  onOpenSection,
  readReceipt,
}: {
  section?: string;
  onOpenSection?: (index: number) => void;
  /** อ่านใบเสร็จผ่าน FITT Builder — /erp ส่งตัวที่ใช้ origin เดียวกัน พรีวิวของโปรเจกต์ใช้ของโมดูล */
  readReceipt?: BillReader;
}) {
  useData();
  const [bills, setBills] = useState(false);
  const tab = section && TABS.includes(section) ? section : undefined;
  const desk = useDesk();
  const open = desk.open;
  const kind = tab ? KIND_OF[tab] : undefined;
  const firstPo = docsOf("PO")[0];
  const doors = (
    <div hidden data-fitt-index>
      <button data-fitt-screen="ภาพรวมซื้อและค่าใช้จ่าย" />
      <button
        data-fitt-screen="สร้างใบสั่งซื้อ"
        data-fitt-modal
        onClick={() => open({ kind: "form", docKind: "PO" })}
      />
      <button
        data-fitt-screen="บันทึกค่าใช้จ่าย"
        data-fitt-modal
        onClick={() => open({ kind: "form", docKind: "EXP" })}
      />
      <button
        data-fitt-screen="สร้างใบสำคัญจ่าย"
        data-fitt-modal
        onClick={() => open({ kind: "voucher" })}
      />
      {firstPo && (
        <button
          data-fitt-screen="ใบสั่งซื้อ (เอกสาร)"
          data-fitt-modal
          onClick={() => open({ kind: "view", no: firstPo.no })}
        />
      )}
    </div>
  );
  if (!tab) {
    return (
      <>
        <Overview open={open} onOpenSection={onOpenSection} />
        {desk.panels}
        {doors}
      </>
    );
  }
  const create =
    kind === "PAY" ? (
      <Button
        icon={<Plus size={14} />}
        onClick={() => open({ kind: "voucher" })}
      >
        สร้างใบสำคัญจ่าย
      </Button>
    ) : kind === "EXP" ? (
      <>
        <Button variant="secondary" icon={<ScanText size={14} />} onClick={() => setBills(true)}>
          นำเข้าบิลและใบเสร็จ
        </Button>
        <NewButton kind={kind} open={open} label="บันทึกค่าใช้จ่าย" />
      </>
    ) : kind ? (
      <NewButton kind={kind} open={open} />
    ) : null;
  const docs = kind ? docsOf(kind).filter((d) => d.status !== "ยกเลิก") : [];
  return (
    <div>
      <PageHead
        title={tab}
        meta={
          kind
            ? `${docs.length} ใบที่ใช้งานอยู่ · ยอดรวม ${money(docs.reduce((n, d) => n + docTotals(d).total, 0))} บาท${kind === "RI" || kind === "EXP" ? ` · ค้างจ่าย ${money(docs.reduce((n, d) => n + outstanding(d.no), 0))} บาท` : ""}`
            : tab === "หัก ณ ที่จ่าย"
              ? "หนังสือรับรองการหักภาษี ณ ที่จ่าย (50 ทวิ) และยอดยื่น ภ.ง.ด.3 / ภ.ง.ด.53"
              : tab === "ทะเบียนสินทรัพย์"
                ? "สินทรัพย์ ค่าเสื่อมราคาแบบเส้นตรง และมูลค่าตามบัญชี"
                : `รายงานจากเอกสารซื้อที่ออกจริง · ${KIND_LABEL.PO} ${KIND_LABEL.RI} ${KIND_LABEL.EXP}`
        }
      />
      {kind && <DocList kind={kind} open={open} extra={create} />}
      {tab === "หัก ณ ที่จ่าย" && <WhtSection open={open} />}
      {tab === "ทะเบียนสินทรัพย์" && <AssetsSection open={open} />}
      {tab === "รายงานซื้อและภาษี" && <PurchaseReports open={open} />}
      {bills && <BillImport read={readReceipt ?? billReader} open={open} onClose={() => setBills(false)} />}
      {desk.panels}
      {doors}
    </div>
  );
}
