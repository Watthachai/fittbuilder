import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Download, Ellipsis, FilePlus2, Plus, Printer, Trash2 } from "lucide-react";
import { Badge, Button, FIELD, Note, Overlay, Segmented } from "../ui";
import type { Tone } from "../ui";
import { ConfirmDialog, DataTable, Field, FormModal, Paper, bahtText, downloadCsv, money, notify, printDocument, useData } from "../kit";
import type { Column } from "../kit";
import {
  ACCOUNTS, COMPANY, CONTACTS, DOCS, EXPENSE_CATEGORIES, KIND_LABEL, PAY_METHODS, PRODUCTS, SALESPEOPLE, TODAY, TRADE_SETTINGS, WAREHOUSES, WHT_RATES,
  addDays, approve, available, collect, combinedBilling, contactOf, convert, counted, createDoc, createPaymentVoucher, createReceipt,
  creditNote, debitNote, deposit, docErrors, docOf, docTitle, docTotals, dependantsOf, duplicateDoc, findDoc, inputOf, instalment, isCustomer,
  isSupplier, markBilled, newDocDefaults, outstanding, pay, payExpense, payState, productOf, quotedBilledPct, receiptFromBilling, reject, resetApproval,
  thaiDate, unitFactor, updateDoc, voidDoc, whtRateOf, DOC_LEVEL,
} from "./data";
import type { Doc, DocInput, DocKind, LineInput, LineMode, PayMethod, Payment } from "./data";

/**
 * The document desk every trade screen shares: a list per kind, the form, the
 * record with its next steps, the printed paper, and the dialogs those steps
 * open. Purchasing renders the same desk over its own kinds, so a purchase order
 * and a quotation are keyed, printed and voided the same way.
 */

/* --------------------------------------------------------------- inputs */

/** The shared field style, stretched to fill its cell or column. */
const INPUT = FIELD + " w-full";

export function Txt({ value, onChange, placeholder, error, type = "text" }: { value: string; onChange: (v: string) => void; placeholder?: string; error?: boolean; type?: string }) {
  return (
    <input
      type={type}
      className={INPUT + (error ? " border-rose-400 dark:border-rose-500" : "")}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

export function Num({ value, onChange, error, step = "any", min }: { value: number; onChange: (v: number) => void; error?: boolean; step?: string; min?: number }) {
  return (
    <input
      type="number"
      step={step}
      min={min}
      className={INPUT + " text-right tabular-nums" + (error ? " border-rose-400 dark:border-rose-500" : "")}
      value={Number.isFinite(value) ? value : 0}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  );
}

export function Pick({ value, onChange, options, error }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; error?: boolean }) {
  return (
    <select className={INPUT + (error ? " border-rose-400 dark:border-rose-500" : "")} value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Area({ value, onChange, placeholder, rows = 3 }: { value: string; onChange: (v: string) => void; placeholder?: string; rows?: number }) {
  return <textarea className={INPUT} rows={rows} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />;
}

export const has = (e: Record<string, string>) => Object.keys(e).length > 0;

/* --------------------------------------------------------------- status */

export const PURCHASE_SIDE: DocKind[] = ["PO", "RI", "EXP", "PAY"];
const isPurchase = (k: DocKind) => PURCHASE_SIDE.includes(k);
const owes = (k: DocKind) => k === "IV" || k === "RI" || k === "EXP";

/** สถานะที่คนเห็น: ใบที่ตั้งหนี้บอกสถานะการชำระ ใบอื่นบอกสถานะของเอกสาร */
export const shownStatus = (d: Doc) => (owes(d.kind) ? payState(d.no) : d.status);

export const STATUS_OPTIONS: Record<DocKind, string[]> = {
  QT: ["รออนุมัติ", "อนุมัติแล้ว", "ไม่อนุมัติ", "ดำเนินการแล้ว", "ยกเลิก"],
  BL: ["รอวางบิล", "วางบิลแล้ว", "เปิดบิลแล้ว", "เปิดใบเสร็จแล้ว", "ยกเลิก"],
  IV: ["ค้างชำระ", "ชำระบางส่วน", "เกินกำหนด", "ชำระแล้ว", "ยกเลิก"],
  RE: ["รอดำเนินการ", "เก็บเงินแล้ว", "ยกเลิก"],
  CA: ["เก็บเงินแล้ว", "ยกเลิก"],
  CN: ["ดำเนินการแล้ว", "ยกเลิก"],
  DN: ["ดำเนินการแล้ว", "ยกเลิก"],
  PO: ["รออนุมัติ", "อนุมัติแล้ว", "ไม่อนุมัติ", "รับสินค้าแล้ว", "ยกเลิก"],
  RI: ["ค้างชำระ", "ชำระบางส่วน", "เกินกำหนด", "ชำระแล้ว", "ยกเลิก"],
  EXP: ["ค้างชำระ", "ชำระบางส่วน", "เกินกำหนด", "ชำระแล้ว", "ยกเลิก"],
  PAY: ["รอดำเนินการ", "ชำระเงินแล้ว", "ยกเลิก"],
  TR: ["โอนแล้ว", "ยกเลิก"],
  ADJ: ["ปรับแล้ว", "ยกเลิก"],
};

export function toneOf(status: string): Tone {
  if (["ยกเลิก"].includes(status)) return "idle";
  if (["ไม่อนุมัติ", "เกินกำหนด"].includes(status)) return "bad";
  if (["รออนุมัติ", "รอวางบิล", "รอดำเนินการ", "ค้างชำระ", "ชำระบางส่วน"].includes(status)) return "warn";
  if (["อนุมัติแล้ว", "วางบิลแล้ว"].includes(status)) return "info";
  return "ok";
}

export function StatusBadge({ d }: { d: Doc }) {
  const s = shownStatus(d);
  return (
    <Badge tone={toneOf(s)} dot>
      {s}
    </Badge>
  );
}

/* ---------------------------------------------------------------- acts */

export type Act =
  | { kind: "view"; no: string }
  | { kind: "form"; docKind: DocKind; no?: string; initial?: DocInput }
  | { kind: "print"; no: string }
  | { kind: "convert"; no: string; to: DocKind }
  | { kind: "part"; no: string; mode: "instalment" | "deposit" }
  | { kind: "receipt"; invoice: string }
  | { kind: "collect"; no: string }
  | { kind: "pay"; no: string }
  | { kind: "pay-expense"; no: string }
  | { kind: "note"; invoice: string; noteKind: "CN" | "DN" }
  | { kind: "void"; no: string }
  | { kind: "reject"; no: string }
  | { kind: "billing"; contact?: string }
  | { kind: "voucher"; contact?: string; docs?: string[] };

export type Open = (a: Act) => void;

export type Step = { label: string; run: () => void; danger?: boolean };

const doNow = (f: () => Doc | void, said: string) => () => {
  try {
    f();
    notify(said);
  } catch (e) {
    notify(e instanceof Error ? e.message : "ทำรายการไม่สำเร็จ", "bad");
  }
};

/** ขั้นถัดไปของเอกสาร — สิ่งเดียวกับที่เมนูสถานะของแต่ละแถวเสนอ */
export function nextSteps(d: Doc, open: Open): Step[] {
  if (d.status === "ยกเลิก") return [];
  const out: Step[] = [];
  const go = (to: DocKind) => () => open({ kind: "convert", no: d.no, to });
  if (d.kind === "QT" || d.kind === "PO") {
    if (d.status === "รออนุมัติ") {
      out.push({ label: "อนุมัติ", run: doNow(() => approve(d.no), `อนุมัติ ${d.no} แล้ว`) });
      out.push({ label: "ไม่อนุมัติ", run: () => open({ kind: "reject", no: d.no }), danger: true });
    }
    if (d.status === "อนุมัติแล้ว" && d.kind === "QT") {
      const billed = quotedBilledPct(d.no) > 0;
      if (!billed) {
        out.push({ label: "สร้างใบวางบิล", run: go("BL") });
        out.push({ label: "สร้างใบแจ้งหนี้/ใบกำกับภาษี", run: go("IV") });
        out.push({ label: "สร้างใบกำกับภาษี/ใบเสร็จรับเงิน (เงินสด)", run: go("CA") });
        out.push({ label: "สร้างใบสั่งซื้อ", run: go("PO") });
      }
      out.push({ label: billed ? `แบ่งจ่ายงวดถัดไป (เหลือ ${100 - quotedBilledPct(d.no)}%)` : "แบ่งจ่าย", run: () => open({ kind: "part", no: d.no, mode: "instalment" }) });
      if (!billed) out.push({ label: "รับมัดจำ", run: () => open({ kind: "part", no: d.no, mode: "deposit" }) });
    }
    if (d.status === "อนุมัติแล้ว" && d.kind === "PO") out.push({ label: "สร้างใบรับสินค้า", run: go("RI") });
    if (["อนุมัติแล้ว", "ไม่อนุมัติ", "ดำเนินการแล้ว"].includes(d.status) && dependantsOf(d.no).length === 0) {
      out.push({ label: "รีเซ็ตเป็นรออนุมัติ", run: doNow(() => resetApproval(d.no), `รีเซ็ต ${d.no} เป็นรออนุมัติแล้ว`) });
    }
  }
  if (d.kind === "BL") {
    if (d.status === "รอวางบิล") out.push({ label: "วางบิลแล้ว", run: doNow(() => markBilled(d.no), `บันทึกวางบิล ${d.no} แล้ว`) });
    if (d.refs.length && ["รอวางบิล", "วางบิลแล้ว"].includes(d.status) && d.refs.some((r) => available(r.doc) > 0)) {
      out.push({ label: "สร้างใบเสร็จรวม", run: doNow(() => open({ kind: "view", no: receiptFromBilling(d.no).no }), "สร้างใบเสร็จรวมแล้ว — บันทึกเก็บเงินได้ในใบเสร็จ") });
    }
    if (!d.refs.length && ["รอวางบิล", "วางบิลแล้ว"].includes(d.status)) out.push({ label: "สร้างใบแจ้งหนี้/ใบกำกับภาษี", run: go("IV") });
  }
  if (d.kind === "IV") {
    if (available(d.no) > 0) out.push({ label: "รับชำระเงิน", run: () => open({ kind: "receipt", invoice: d.no }) });
    out.push({ label: "สร้างใบลดหนี้", run: () => open({ kind: "note", invoice: d.no, noteKind: "CN" }) });
    out.push({ label: "สร้างใบเพิ่มหนี้", run: () => open({ kind: "note", invoice: d.no, noteKind: "DN" }) });
  }
  if (d.kind === "RE" && d.status === "รอดำเนินการ") out.push({ label: "เก็บเงิน", run: () => open({ kind: "collect", no: d.no }) });
  if (d.kind === "PAY" && d.status === "รอดำเนินการ") out.push({ label: "บันทึกการจ่ายเงิน", run: () => open({ kind: "pay", no: d.no }) });
  if ((d.kind === "RI" || d.kind === "EXP") && available(d.no) > 0) {
    if (d.kind === "EXP" && outstanding(d.no) === docTotals(d).payable) out.push({ label: "บันทึกจ่ายเงิน", run: () => open({ kind: "pay-expense", no: d.no }) });
    out.push({ label: "สร้างใบสำคัญจ่าย", run: () => open({ kind: "voucher", contact: d.contact, docs: [d.no] }) });
  }
  return out;
}

const EDITABLE: DocKind[] = ["QT", "BL", "IV", "CA", "PO", "RI", "EXP"];
export const canEdit = (d: Doc) => EDITABLE.includes(d.kind) && d.status !== "ยกเลิก" && dependantsOf(d.no).length === 0 && !(d.kind === "BL" && d.refs.length) && !(d.kind === "EXP" && d.payment) && !d.part;

/** คำสั่งทั่วไปของเอกสาร: แก้ไข พิมพ์ สร้างซ้ำ ยกเลิก */
export function moreSteps(d: Doc, open: Open): Step[] {
  const out: Step[] = [];
  if (canEdit(d)) out.push({ label: "แก้ไข", run: () => open({ kind: "form", docKind: d.kind, no: d.no }) });
  out.push({ label: "พิมพ์", run: () => open({ kind: "print", no: d.no }) });
  if (!["RE", "PAY", "TR", "ADJ", "CN", "DN"].includes(d.kind) && !d.part) {
    out.push({ label: "สร้างซ้ำ", run: doNow(() => open({ kind: "view", no: duplicateDoc(d.no).no }), `สร้างสำเนา ${d.no} เป็นเอกสารใหม่แล้ว`) });
  }
  if (d.status !== "ยกเลิก") out.push({ label: "ยกเลิกเอกสาร", run: () => open({ kind: "void", no: d.no }), danger: true });
  return out;
}

/** เมนู ⋯ ของแถว — กดแล้วไม่เปิดเอกสาร เปิดเหนือทุกอย่างจึงไม่ถูกขอบตารางตัด */
export function ActionMenu({ steps, label = "คำสั่ง" }: { steps: Step[]; label?: string }) {
  const [at, setAt] = useState<{ top: number; right: number; up: boolean } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!at) return;
    const close = (e: Event) => {
      const t = e.target as Node;
      if (menu.current?.contains(t) || button.current?.contains(t)) return;
      setAt(null);
    };
    const shut = () => setAt(null);
    document.addEventListener("mousedown", close);
    window.addEventListener("scroll", shut, true);
    window.addEventListener("resize", shut);
    return () => {
      document.removeEventListener("mousedown", close);
      window.removeEventListener("scroll", shut, true);
      window.removeEventListener("resize", shut);
    };
  }, [at]);
  if (!steps.length) return null;
  const toggle = () => {
    if (at) return setAt(null);
    const r = button.current!.getBoundingClientRect();
    const up = window.innerHeight - r.bottom < Math.min(360, steps.length * 36 + 16);
    setAt({ top: up ? r.top - 4 : r.bottom + 4, right: window.innerWidth - r.right, up });
  };
  return (
    <div onClick={(e) => e.stopPropagation()}>
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-expanded={at !== null}
        onClick={toggle}
        className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
      >
        <Ellipsis size={16} />
      </button>
      {at && (
        <Overlay>
          <div
            ref={menu}
            role="menu"
            style={{ position: "fixed", right: at.right, ...(at.up ? { bottom: window.innerHeight - at.top } : { top: at.top }) }}
            className="z-[80] max-h-[360px] min-w-56 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 text-[13px] shadow-xl dark:border-slate-700 dark:bg-slate-900"
          >
            {steps.map((s) => (
              <button
                key={s.label}
                type="button"
                role="menuitem"
                onClick={() => {
                  setAt(null);
                  s.run();
                }}
                className={
                  "block w-full rounded-lg px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 " +
                  (s.danger ? "text-rose-600 dark:text-rose-400" : "text-slate-700 dark:text-slate-200")
                }
              >
                {s.label}
              </button>
            ))}
          </div>
        </Overlay>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------- list */

const nameOf = (code: string) => contactOf(code)?.name ?? "—";

export function DocList({ kind, open, extra }: { kind: DocKind; open: Open; extra?: ReactNode }) {
  useData();
  const [state, setState] = useState("ทั้งหมด");
  const [q, setQ] = useState("");
  const all = DOCS.filter((d) => d.kind === kind).sort((a, b) => (a.date === b.date ? b.no.localeCompare(a.no) : b.date.localeCompare(a.date)));
  const counts = Object.fromEntries(STATUS_OPTIONS[kind].map((s) => [s, all.filter((d) => shownStatus(d) === s).length]));
  const needle = q.trim().toLowerCase();
  const rows = all.filter(
    (d) =>
      (state === "ทั้งหมด" || shownStatus(d) === state) &&
      (!needle || [d.no, nameOf(d.contact), d.project, d.reference].some((t) => t.toLowerCase().includes(needle))),
  );
  const showDue = ["BL", "IV", "PO", "RI", "EXP"].includes(kind);
  const showOut = owes(kind);
  const columns: Column<Doc>[] = [
    { key: "date", header: "วันที่", cell: (d) => thaiDate(d.date), sort: (a, b) => a.date.localeCompare(b.date) },
    { key: "no", header: "เลขที่เอกสาร", cell: (d) => <span className="font-medium tabular-nums">{d.no}</span>, sort: (a, b) => a.no.localeCompare(b.no) },
    {
      key: "contact",
      header: isPurchase(kind) ? "ชื่อผู้จำหน่าย/ชื่อโปรเจ็ค" : "ชื่อลูกค้า/ชื่อโปรเจ็ค",
      cell: (d) => (
        <div className="min-w-0">
          <p className="truncate">{nameOf(d.contact)}</p>
          {d.project && <p className="truncate text-[11.5px] text-slate-400">{d.project}</p>}
        </div>
      ),
      sort: (a, b) => nameOf(a.contact).localeCompare(nameOf(b.contact)),
    },
    ...(showDue ? [{ key: "due", header: "วันครบกำหนด", cell: (d: Doc) => thaiDate(d.dueDate), sort: (a: Doc, b: Doc) => a.dueDate.localeCompare(b.dueDate) }] : []),
    { key: "total", header: "ยอดรวมสุทธิ", align: "right", cell: (d) => <span className="tabular-nums">{money(docTotals(d).total)}</span>, sort: (a, b) => docTotals(a).total - docTotals(b).total },
    ...(showOut ? [{ key: "out", header: "ค้างชำระ", align: "right" as const, cell: (d: Doc) => <span className="tabular-nums">{money(outstanding(d.no))}</span>, sort: (a: Doc, b: Doc) => outstanding(a.no) - outstanding(b.no) }] : []),
    { key: "status", header: "สถานะ", cell: (d) => <StatusBadge d={d} /> },
  ];
  const exportCsv = () =>
    downloadCsv(
      `${KIND_LABEL[kind]}-${TODAY}.csv`,
      ["วันที่", "เลขที่", isPurchase(kind) ? "ผู้จำหน่าย" : "ลูกค้า", "โปรเจ็ค", "ครบกำหนด", "ก่อนภาษี", "ภาษี", "ยอดรวมสุทธิ", "หัก ณ ที่จ่าย", "ค้างชำระ", "สถานะ"],
      rows.map((d) => {
        const t = docTotals(d);
        return [d.date, d.no, nameOf(d.contact), d.project, d.dueDate, t.vatBase, t.vat, t.total, t.wht, owes(kind) ? outstanding(d.no) : 0, shownStatus(d)];
      }),
    );
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented options={["ทั้งหมด", ...STATUS_OPTIONS[kind]]} value={state} onChange={setState} counts={{ ทั้งหมด: all.length, ...counts }} />
        <input className={INPUT + " ml-auto max-w-64"} placeholder="ค้นหาเลขที่ ชื่อ โปรเจ็ค" value={q} onChange={(e) => setQ(e.target.value)} />
        <Button variant="secondary" icon={<Download size={14} />} onClick={exportCsv}>
          ส่งออก Excel
        </Button>
        {extra}
      </div>
      <DataTable
        rows={rows}
        columns={columns}
        getId={(d) => d.no}
        onOpen={(d) => open({ kind: "view", no: d.no })}
        trailing={(d) => <ActionMenu steps={[...nextSteps(d, open), ...moreSteps(d, open)]} />}
        empty={`ยังไม่มี${KIND_LABEL[kind]}ที่ตรงกับเงื่อนไข`}
      />
    </div>
  );
}

/* ---------------------------------------------------------------- form */

const PARTY = (k: DocKind) => (isPurchase(k) ? "ผู้จำหน่าย" : "ลูกค้า");
const blankLine = (): LineInput => ({ product: "", name: "", qty: 1, unit: "", price: 0 });

export function blankInput(kind: DocKind): DocInput {
  const start = newDocDefaults(kind);
  return {
    kind,
    date: TODAY,
    contact: "",
    creditDays: 0,
    salesperson: isPurchase(kind) ? "" : SALESPEOPLE[0],
    project: "",
    reference: "",
    warehouse: start.warehouse,
    priceMode: start.priceMode,
    vat: true,
    discount: { type: "%", value: 0 },
    whtRate: 0,
    lines: [blankLine(), blankLine(), blankLine()],
    note: start.note,
    lineMode: start.lineMode,
    payment: kind === "CA" ? { date: TODAY, method: "เงินสด", account: ACCOUNTS[0], fee: 0 } : undefined,
  };
}

function LinesEditor({ kind, lines, onChange, error, mode = DOC_LEVEL, noWht = false }: { kind: DocKind; lines: LineInput[]; onChange: (l: LineInput[]) => void; error?: string; mode?: LineMode; noWht?: boolean }) {
  const purchase = isPurchase(kind);
  const lineWht = mode.wht && !noWht;
  const expense = kind === "EXP";
  const set = (i: number, patch: Partial<LineInput>) => onChange(lines.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const pickProduct = (i: number, code: string) => {
    const p = productOf(code);
    if (!p) return set(i, { product: "", name: "", unit: "", price: 0 });
    set(i, { product: p.code, name: p.name, unit: p.unit, price: purchase ? p.buyPrice : p.salePrice });
  };
  return (
    <div>
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
        <table className="w-full min-w-[860px] text-[13px]">
          <thead className="bg-slate-50 text-[12px] text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
            <tr>
              <th className="w-10 px-2 py-2 text-center font-medium">ลำดับ</th>
              {!expense && <th className="w-44 px-2 py-2 text-left font-medium">สินค้า/บริการ</th>}
              <th className="min-w-48 px-2 py-2 text-left font-medium">{expense ? "รายละเอียด" : "ชื่อสินค้า/รายละเอียด"}</th>
              {expense && <th className="w-52 px-2 py-2 text-left font-medium">หมวดหมู่</th>}
              <th className="w-24 px-2 py-2 text-right font-medium">จำนวน</th>
              <th className="w-24 px-2 py-2 text-left font-medium">หน่วย</th>
              <th className="w-32 px-2 py-2 text-right font-medium">ราคาต่อหน่วย</th>
              {mode.discount && <th className="w-28 px-2 py-2 text-right font-medium">ส่วนลด (บาท)</th>}
              {mode.vat && <th className="w-24 px-2 py-2 text-left font-medium">VAT</th>}
              {lineWht && <th className="w-24 px-2 py-2 text-left font-medium">หัก ณ ที่จ่าย</th>}
              <th className="w-32 px-2 py-2 text-right font-medium">ราคารวม</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => {
              const p = productOf(l.product);
              const units = p ? [p.unit, ...p.units.map((u) => u.unit)] : [];
              return (
                <tr key={i} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="px-2 py-1.5 text-center tabular-nums text-slate-400">{i + 1}</td>
                  {!expense && (
                    <td className="px-2 py-1.5">
                      <select className={INPUT + " py-1.5"} value={l.product} onChange={(e) => pickProduct(i, e.target.value)}>
                        <option value="">— พิมพ์เอง —</option>
                        {PRODUCTS.filter((x) => x.active !== false).map((x) => (
                          <option key={x.code} value={x.code}>
                            {x.code} · {x.name}
                          </option>
                        ))}
                      </select>
                    </td>
                  )}
                  <td className="px-2 py-1.5">
                    <input className={INPUT + " py-1.5"} value={l.name} placeholder="รายละเอียด" onChange={(e) => set(i, { name: e.target.value })} />
                  </td>
                  {expense && (
                    <td className="px-2 py-1.5">
                      <select className={INPUT + " py-1.5"} value={l.category ?? ""} onChange={(e) => set(i, { category: e.target.value })}>
                        <option value="">— เลือกหมวดหมู่ —</option>
                        {(["ค่าใช้จ่าย", "ต้นทุน", "สินทรัพย์"] as const).map((g) => (
                          <optgroup key={g} label={g}>
                            {EXPENSE_CATEGORIES.filter((c) => c.group === g).map((c) => (
                              <option key={c.name} value={c.name}>
                                {c.name}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                    </td>
                  )}
                  <td className="px-2 py-1.5">
                    <input type="number" step="any" className={INPUT + " py-1.5 text-right tabular-nums"} value={l.qty} onChange={(e) => set(i, { qty: Number(e.target.value) })} />
                  </td>
                  <td className="px-2 py-1.5">
                    {units.length > 1 ? (
                      <select className={INPUT + " py-1.5"} value={l.unit} onChange={(e) => set(i, { unit: e.target.value, price: p ? (purchase ? p.buyPrice : p.salePrice) * unitFactor(p.code, e.target.value) : l.price })}>
                        {units.map((u) => (
                          <option key={u} value={u}>
                            {u}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input className={INPUT + " py-1.5"} value={l.unit} onChange={(e) => set(i, { unit: e.target.value })} />
                    )}
                  </td>
                  <td className="px-2 py-1.5">
                    <input type="number" step="any" className={INPUT + " py-1.5 text-right tabular-nums"} value={l.price} onChange={(e) => set(i, { price: Number(e.target.value) })} />
                  </td>
                  {mode.discount && (
                    <td className="px-2 py-1.5">
                      <input type="number" step="any" min={0} className={INPUT + " py-1.5 text-right tabular-nums"} value={l.discount ?? 0} onChange={(e) => set(i, { discount: Number(e.target.value) })} />
                    </td>
                  )}
                  {mode.vat && (
                    <td className="px-2 py-1.5">
                      <select className={INPUT + " py-1.5"} value={l.vat === false ? "0" : "7"} onChange={(e) => set(i, { vat: e.target.value === "7" })}>
                        <option value="7">7%</option>
                        <option value="0">ไม่มี/ยกเว้น</option>
                      </select>
                    </td>
                  )}
                  {lineWht && (
                    <td className="px-2 py-1.5">
                      <select className={INPUT + " py-1.5"} value={String(l.wht ?? 0)} onChange={(e) => set(i, { wht: Number(e.target.value) })}>
                        {WHT_RATES.map((r) => (
                          <option key={r} value={String(r)}>
                            {r ? `${r}%` : "ไม่หัก"}
                          </option>
                        ))}
                      </select>
                    </td>
                  )}
                  <td className="px-2 py-1.5 text-right tabular-nums">{money(l.qty * l.price - (mode.discount ? (l.discount ?? 0) : 0))}</td>
                  <td className="px-1 py-1.5 text-center">
                    <button type="button" aria-label="ลบแถว" className="text-slate-400 hover:text-rose-500" onClick={() => onChange(lines.filter((_, j) => j !== i))}>
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {error && <p className="mt-1.5 text-[12px] text-rose-600">{error}</p>}
      <Button variant="ghost" icon={<Plus size={14} />} onClick={() => onChange([...lines, blankLine()])} className="mt-2">
        เพิ่มแถวรายการ
      </Button>
    </div>
  );
}

function TotalsBox({ input }: { input: Pick<DocInput, "lines" | "priceMode" | "vat" | "discount" | "whtRate" | "lineMode"> }) {
  const t = docTotals({ ...input, lines: input.lines.filter((l) => l.name.trim() && l.qty) });
  const row = (label: string, value: number, strong = false) => (
    <div className={"flex justify-between gap-6 " + (strong ? "border-t border-slate-300 pt-1.5 font-semibold text-slate-900 dark:border-slate-600 dark:text-white" : "text-slate-600 dark:text-slate-300")}>
      <span>{label}</span>
      <span className="tabular-nums">{money(value)}</span>
    </div>
  );
  return (
    <div className="space-y-1 rounded-xl bg-slate-50 p-4 text-[13px] dark:bg-slate-800/50">
      {row("รวมเป็นเงิน", t.subtotal)}
      {t.discount !== 0 && row("ส่วนลด", t.discount)}
      {t.discount !== 0 && row("ราคาหลังหักส่วนลด", t.afterDiscount)}
      {t.exempt !== 0 && t.taxable !== 0 && row("มูลค่าที่ไม่มี/ยกเว้นภาษี", t.exempt)}
      {t.taxable !== 0 && (input.priceMode === "รวมภาษี" || t.exempt !== 0) && row("มูลค่าที่คำนวณภาษี", t.taxable)}
      {t.taxable !== 0 && row("ภาษีมูลค่าเพิ่ม 7%", t.vat)}
      {row("จำนวนเงินรวมทั้งสิ้น", t.total, true)}
      {t.wht > 0 && row(`หักภาษี ณ ที่จ่าย ${whtRateOf(input) ? `${whtRateOf(input)}%` : "ตามรายการ"}`, t.wht)}
      {t.wht > 0 && row("ยอดชำระ", t.payable, true)}
      <p className="pt-1 text-[11.5px] text-slate-400">({bahtText(t.total)})</p>
    </div>
  );
}

function PaymentFields({ value, onChange, word = "รับ" }: { value: Payment; onChange: (p: Payment) => void; word?: string }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={`วันที่${word}เงิน`}>
        <Txt type="date" value={value.date} onChange={(v) => onChange({ ...value, date: v })} />
      </Field>
      <Field label="ช่องทาง">
        <Pick value={value.method} onChange={(v) => onChange({ ...value, method: v as PayMethod, account: v === "เงินสด" ? "เงินสด" : value.account === "เงินสด" ? ACCOUNTS[1] : value.account })} options={PAY_METHODS.map((m) => ({ value: m, label: m }))} />
      </Field>
      <Field label={`บัญชีที่${word}เงิน`}>
        <Pick value={value.account} onChange={(v) => onChange({ ...value, account: v })} options={ACCOUNTS.map((a) => ({ value: a, label: a }))} />
      </Field>
      <Field label="ค่าธรรมเนียม (บาท)">
        <Num value={value.fee} onChange={(v) => onChange({ ...value, fee: v })} min={0} />
      </Field>
      {value.method === "เช็ค" && (
        <Field label="เลขที่เช็ค">
          <Txt value={value.chequeNo ?? ""} onChange={(v) => onChange({ ...value, chequeNo: v })} />
        </Field>
      )}
    </div>
  );
}

export function DocFormModal({ docKind, no, initial, onClose, onSaved }: { docKind: DocKind; no?: string; initial?: DocInput; onClose: () => void; onSaved: (no: string) => void }) {
  const was = no ? docOf(no) : undefined;
  const [f, setF] = useState<DocInput>(() => initial ?? (was ? { ...inputOf(was), lines: [...inputOf(was).lines] } : blankInput(docKind)));
  const [paid, setPaid] = useState(docKind === "EXP" && Boolean(f.payment));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState("");
  const set = (patch: Partial<DocInput>) => setF((x) => ({ ...x, ...patch }));
  const contacts = CONTACTS.filter((c) => (isPurchase(docKind) ? isSupplier(c) : isCustomer(c)));
  const party = contactOf(f.contact);
  const stockKind = ["IV", "CA", "RI", "PO", "QT"].includes(docKind) && f.lines.some((l) => counted(l.product));
  const payment: Payment = f.payment ?? { date: f.date, method: "โอนเงิน", account: ACCOUNTS[1], fee: 0 };

  const save = () => {
    const input = { ...f, payment: docKind === "CA" ? f.payment : docKind === "EXP" ? (paid ? payment : undefined) : f.payment };
    const e = docErrors(input);
    setErrors(e);
    setProblem("");
    if (has(e)) return;
    try {
      const d = was ? updateDoc(was.no, input) : createDoc(input);
      notify(`${was ? "บันทึกการแก้ไข" : "บันทึก"}${KIND_LABEL[docKind]} ${d.no} แล้ว`);
      onSaved(d.no);
    } catch (err) {
      setProblem(err instanceof Error ? err.message : "บันทึกไม่สำเร็จ");
    }
  };

  return (
    <FormModal open size="xl" title={was ? `แก้ไข${docTitle(docKind)} ${was.no}` : `สร้าง${docTitle(docKind)}`} subtitle={was ? undefined : "เลขที่เอกสารออกให้เมื่อบันทึก"} onClose={onClose}>
      <div className="space-y-4">
        <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
          <div className="space-y-3">
            <Field label={`ชื่อ${PARTY(docKind)}`} error={errors.contact}>
              <Pick
                value={f.contact}
                error={!!errors.contact}
                onChange={(v) => set({ contact: v, creditDays: contactOf(v)?.creditDays ?? f.creditDays })}
                options={[{ value: "", label: `— เลือก${PARTY(docKind)} —` }, ...contacts.map((c) => ({ value: c.code, label: `${c.code} · ${c.name}` }))]}
              />
            </Field>
            {party && (
              <div className="rounded-xl border border-slate-200 p-3 text-[12.5px] leading-relaxed text-slate-600 dark:border-slate-700 dark:text-slate-300">
                <p>{party.address}</p>
                <p>
                  เลขประจำตัวผู้เสียภาษี {party.taxId || "—"} · {party.branch}
                </p>
                {party.contactName && (
                  <p>
                    ผู้ติดต่อ {party.contactName} · {party.phone}
                  </p>
                )}
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="โปรเจ็ค">
                <Txt value={f.project} onChange={(v) => set({ project: v })} placeholder="ไม่ระบุ" />
              </Field>
              <Field label="เลขที่อ้างอิง">
                <Txt value={f.reference} onChange={(v) => set({ reference: v })} placeholder="เช่น เลขที่ใบสั่งซื้อของลูกค้า" />
              </Field>
              <Field label="ราคาสินค้า">
                <Pick value={f.priceMode} onChange={(v) => set({ priceMode: v as DocInput["priceMode"] })} options={[{ value: "ไม่รวมภาษี", label: "ราคาไม่รวมภาษี" }, { value: "รวมภาษี", label: "ราคารวมภาษี" }]} />
              </Field>
            </div>
          </div>
          <div className="space-y-3">
            <Field label="วันที่" error={errors.date}>
              <Txt type="date" value={f.date} onChange={(v) => set({ date: v })} />
            </Field>
            {docKind !== "CA" && (
              <Field label="เครดิต (วัน)" hint={`ครบกำหนด ${thaiDate(addDays(f.date, f.creditDays))}`} error={errors.creditDays}>
                <Num value={f.creditDays} onChange={(v) => set({ creditDays: v })} min={0} step="1" />
              </Field>
            )}
            {!isPurchase(docKind) && (
              <Field label="พนักงานขาย">
                <Pick value={f.salesperson} onChange={(v) => set({ salesperson: v })} options={SALESPEOPLE.map((s) => ({ value: s, label: s }))} />
              </Field>
            )}
            {(stockKind || ["IV", "CA", "RI"].includes(docKind)) && TRADE_SETTINGS.showWarehouse && (
              <Field label="คลังสินค้า" error={errors.warehouse}>
                <Pick value={f.warehouse} onChange={(v) => set({ warehouse: v })} options={[...(f.warehouse ? [] : [{ value: "", label: "— เลือกคลังสินค้า —" }]), ...WAREHOUSES.map((w) => ({ value: w.code, label: w.name }))]} />
              </Field>
            )}
          </div>
        </div>

        <LinesEditor kind={docKind} lines={f.lines} onChange={(lines) => set({ lines })} error={errors.lines} mode={f.lineMode ?? DOC_LEVEL} />

        <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-3">
              {!f.lineMode?.discount && (
              <Field label="ส่วนลดทั้งเอกสาร" error={errors.discount}>
                <div className="flex gap-2">
                  <Num value={f.discount.value} onChange={(v) => set({ discount: { ...f.discount, value: v } })} min={0} />
                  <select className={INPUT + " w-20"} value={f.discount.type} onChange={(e) => set({ discount: { ...f.discount, type: e.target.value as "%" | "บาท" } })}>
                    <option value="%">%</option>
                    <option value="บาท">บาท</option>
                  </select>
                </div>
              </Field>
              )}
              {!f.lineMode?.vat && (
              <Field label="ภาษีมูลค่าเพิ่ม">
                <label className="flex h-10 items-center gap-2 text-[13px]">
                  <input type="checkbox" checked={f.vat} onChange={(e) => set({ vat: e.target.checked })} /> คิดภาษี 7%
                </label>
              </Field>
              )}
              {!f.lineMode?.wht && (
              <Field label="หักภาษี ณ ที่จ่าย" error={errors.whtRate}>
                <Pick value={String(f.whtRate)} onChange={(v) => set({ whtRate: Number(v) })} options={WHT_RATES.map((r) => ({ value: String(r), label: r ? `${r}%` : "ไม่หัก" }))} />
              </Field>
              )}
            </div>
            {f.lineMode && (f.lineMode.vat || f.lineMode.discount || f.lineMode.wht) && (
              <p className="text-[12px] text-slate-500">
                ตั้งแยกรายการ: {[f.lineMode.vat && "ภาษีมูลค่าเพิ่ม", f.lineMode.discount && "ส่วนลด", f.lineMode.wht && "หัก ณ ที่จ่าย"].filter(Boolean).join(" ")} — ใส่ในตารางรายการด้านบน
              </p>
            )}
            <Field label="หมายเหตุ">
              <Area value={f.note} onChange={(v) => set({ note: v })} placeholder="เงื่อนไขการชำระเงิน การส่งของ หรือข้อความที่พิมพ์ลงเอกสาร" />
            </Field>
            {docKind === "CA" && f.payment && (
              <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                <p className="mb-2 text-[12.5px] font-medium">การรับเงิน</p>
                <PaymentFields value={f.payment} onChange={(p) => set({ payment: p })} />
              </div>
            )}
            {docKind === "EXP" && (
              <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                <label className="flex items-center gap-2 text-[13px]">
                  <input type="checkbox" checked={paid} onChange={(e) => setPaid(e.target.checked)} /> ชำระเงินแล้ว
                </label>
                {paid && (
                  <div className="mt-3">
                    <PaymentFields value={payment} onChange={(p) => set({ payment: p })} word="จ่าย" />
                  </div>
                )}
              </div>
            )}
          </div>
          <TotalsBox input={f} />
        </div>

        {problem && <Note tone="bad">{problem}</Note>}
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          <Button variant="secondary" onClick={onClose}>
            ปิดหน้าต่าง
          </Button>
          <Button onClick={save} icon={<FilePlus2 size={14} />}>
            บันทึกเอกสาร
          </Button>
        </div>
      </div>
    </FormModal>
  );
}

/* --------------------------------------------------------------- record */

function Related({ no, open }: { no: string; open: Open }) {
  return (
    <button type="button" className="font-medium text-sky-600 hover:underline dark:text-sky-400" onClick={() => open({ kind: "view", no })}>
      {no}
    </button>
  );
}

export function DocRecord({ no, open }: { no: string; open: Open }) {
  useData();
  const d = findDoc(no);
  if (!d) return <Note tone="warn">ไม่พบเอกสาร {no}</Note>;
  const t = docTotals(d);
  const party = contactOf(d.contact);
  const deps = DOCS.filter((x) => x.no !== d.no && (x.source === d.no || x.refs.some((r) => r.doc === d.no)));
  const steps = nextSteps(d, open);
  return (
    <div className="space-y-4 text-[13px]">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[12px] text-slate-500">{docTitle(d.kind)}</p>
          <p className="text-[18px] font-semibold tabular-nums">{d.no}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <StatusBadge d={d} />
            {d.part && <Badge tone="accent">{d.part.kind === "deposit" ? "เงินมัดจำ" : `งวดที่ ${d.part.n} (${d.part.pct}%)`}</Badge>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {steps.slice(0, 3).map((s) => (
            <Button key={s.label} variant={s.danger ? "danger" : "primary"} onClick={s.run}>
              {s.label}
            </Button>
          ))}
          <Button variant="secondary" icon={<Printer size={14} />} onClick={() => open({ kind: "print", no: d.no })}>
            พิมพ์
          </Button>
          <ActionMenu steps={[...steps.slice(3), ...moreSteps(d, open).filter((s) => s.label !== "พิมพ์")]} />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          {d.kind === "TR" || d.kind === "ADJ" ? (
            <>
              <p className="text-[11.5px] text-slate-500">{d.kind === "TR" ? "โอนจากคลัง → ไปคลัง" : "คลังสินค้า"}</p>
              <p className="font-medium">
                {WAREHOUSES.find((w) => w.code === d.warehouse)?.name}
                {d.toWarehouse && ` → ${WAREHOUSES.find((w) => w.code === d.toWarehouse)?.name}`}
              </p>
            </>
          ) : (
            <>
              <p className="text-[11.5px] text-slate-500">{PARTY(d.kind)}</p>
              <p className="font-medium">{party?.name ?? "—"}</p>
              <p className="text-slate-500">{party?.address}</p>
              <p className="text-slate-500">
                เลขประจำตัวผู้เสียภาษี {party?.taxId || "—"} · {party?.branch}
              </p>
            </>
          )}
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <dt className="text-slate-500">วันที่</dt>
          <dd>{thaiDate(d.date)}</dd>
          {owes(d.kind) || d.kind === "BL" || d.kind === "PO" ? (
            <>
              <dt className="text-slate-500">ครบกำหนด</dt>
              <dd>{thaiDate(d.dueDate)}</dd>
            </>
          ) : null}
          {d.salesperson && (
            <>
              <dt className="text-slate-500">พนักงานขาย</dt>
              <dd>{d.salesperson}</dd>
            </>
          )}
          {d.project && (
            <>
              <dt className="text-slate-500">โปรเจ็ค</dt>
              <dd>{d.project}</dd>
            </>
          )}
          {d.source && (
            <>
              <dt className="text-slate-500">สร้างจาก</dt>
              <dd>
                <Related no={d.source} open={open} />
              </dd>
            </>
          )}
          {owes(d.kind) && (
            <>
              <dt className="text-slate-500">ค้างชำระ</dt>
              <dd className="font-semibold tabular-nums">{money(outstanding(d.no))} บาท</dd>
            </>
          )}
        </dl>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
        <table className="w-full text-[13px]">
          <thead className="bg-slate-50 text-[12px] text-slate-500 dark:bg-slate-800/60">
            <tr>
              <th className="px-3 py-2 text-left font-medium">รายการ</th>
              {d.kind === "EXP" && <th className="px-3 py-2 text-left font-medium">หมวดหมู่</th>}
              <th className="px-3 py-2 text-right font-medium">จำนวน</th>
              <th className="px-3 py-2 text-left font-medium">หน่วย</th>
              {d.kind !== "TR" && d.kind !== "ADJ" && <th className="px-3 py-2 text-right font-medium">ราคาต่อหน่วย</th>}
              {d.kind !== "TR" && d.kind !== "ADJ" && <th className="px-3 py-2 text-right font-medium">ราคารวม</th>}
            </tr>
          </thead>
          <tbody>
            {d.lines.map((l) => (
              <tr key={l.key} className="border-t border-slate-100 dark:border-slate-800">
                <td className="px-3 py-2">
                  {d.refs.length && findDoc(l.name.split(" ").at(-1) ?? "") ? (
                    <>
                      {l.name.split(" ").slice(0, -1).join(" ")} <Related no={l.name.split(" ").at(-1)!} open={open} />
                    </>
                  ) : (
                    l.name
                  )}
                </td>
                {d.kind === "EXP" && <td className="px-3 py-2 text-slate-500">{l.category ?? "—"}</td>}
                <td className="px-3 py-2 text-right tabular-nums">{l.qty.toLocaleString("th-TH")}</td>
                <td className="px-3 py-2">{l.unit}</td>
                {d.kind !== "TR" && d.kind !== "ADJ" && <td className="px-3 py-2 text-right tabular-nums">{money(l.price)}</td>}
                {d.kind !== "TR" && d.kind !== "ADJ" && <td className="px-3 py-2 text-right tabular-nums">{money(l.qty * l.price)}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {d.kind !== "TR" && d.kind !== "ADJ" && (
        <div className="grid gap-4 sm:grid-cols-[1fr_300px]">
          <div className="space-y-2">
            {d.note && <p className="whitespace-pre-line rounded-xl bg-slate-50 p-3 text-slate-600 dark:bg-slate-800/50 dark:text-slate-300">{d.note}</p>}
            {d.payment && (
              <Note tone="ok">
                {d.kind === "PAY" || d.kind === "EXP" ? "จ่ายเงิน" : "รับเงิน"} {thaiDate(d.payment.date)} · {d.payment.method} · {d.payment.account}
                {d.payment.chequeNo ? ` · เช็คเลขที่ ${d.payment.chequeNo}` : ""}
                {d.payment.fee ? ` · ค่าธรรมเนียม ${money(d.payment.fee)} บาท` : ""}
              </Note>
            )}
            {d.reason && d.status === "ยกเลิก" && <Note tone="idle">ยกเลิก: {d.reason}</Note>}
          </div>
          <TotalsBox input={d} />
        </div>
      )}
      {(d.kind === "TR" || d.kind === "ADJ") && d.note && <Note tone="info">{d.note}</Note>}

      {deps.length > 0 && (
        <div className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <p className="mb-1.5 text-[12px] text-slate-500">เอกสารที่เกี่ยวข้อง</p>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {deps.map((x) => (
              <span key={x.no} className="inline-flex items-center gap-1.5">
                {KIND_LABEL[x.kind]} <Related no={x.no} open={open} /> <StatusBadge d={x} />
              </span>
            ))}
          </div>
        </div>
      )}

      <div>
        <p className="mb-1.5 text-[12px] text-slate-500">ประวัติเอกสาร</p>
        <ol className="space-y-1 border-l border-slate-200 pl-4 dark:border-slate-700">
          {d.history.map((h, i) => (
            <li key={i} className="text-slate-600 dark:text-slate-300">
              <span className="tabular-nums text-slate-400">{thaiDate(h.at)}</span> · {h.text}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- paper */

/** ข้อมูลการรับชำระที่พิมพ์ท้ายเอกสารที่ลูกค้าต้องจ่ายตาม */
function PayDetail() {
  const s = TRADE_SETTINGS;
  if (!s.cashNote && !s.transferNote && !s.chequeNote && s.banks.length === 0) return null;
  return (
    <div className="mt-3 rounded-md border border-slate-300 p-3 text-[11.5px] leading-relaxed text-slate-600">
      <p className="mb-1 font-semibold text-slate-800">ช่องทางการชำระเงิน</p>
      {s.cashNote && <p className="whitespace-pre-line">เงินสด: {s.cashNote}</p>}
      {(s.transferNote || s.banks.length > 0) && (
        <div>
          {s.transferNote && <p className="whitespace-pre-line">โอนเงิน: {s.transferNote}</p>}
          {s.banks.map((b) => (
            <p key={b.number} className="tabular-nums">
              ธ.{b.bank} เลขที่ {b.number}
              {b.branch ? ` สาขา${b.branch}` : ""} ชื่อบัญชี {b.name}
              {b.online ? " (รับชำระออนไลน์)" : ""}
            </p>
          ))}
        </div>
      )}
      {s.chequeNote && <p className="whitespace-pre-line">เช็ค: {s.chequeNote}</p>}
    </div>
  );
}

export function DocPaper({ d, copy }: { d: Doc; copy: "ต้นฉบับ" | "สำเนา" }) {
  const t = docTotals(d);
  const party = contactOf(d.contact);
  const priced = d.kind !== "TR" && d.kind !== "ADJ";
  const m = d.lineMode ?? DOC_LEVEL;
  const color = TRADE_SETTINGS.color;
  const signs = [d.kind === "PO" ? "ผู้สั่งซื้อ" : isPurchase(d.kind) ? "ผู้รับของ/ผู้จ่ายเงิน" : TRADE_SETTINGS.signLeft, TRADE_SETTINGS.signRight];
  return (
    <Paper>
      <div className="flex flex-wrap items-start justify-between gap-6 border-b-2 pb-4" style={{ borderColor: color }}>
        <div className="min-w-0">
          {TRADE_SETTINGS.logo && <img src={TRADE_SETTINGS.logo} alt="โลโก้" className="mb-2 max-h-14 max-w-60 object-contain" />}
          <p className="text-[16px] font-bold text-slate-900">{COMPANY.name}</p>
          <p className="mt-1 max-w-sm leading-relaxed text-slate-600">{COMPANY.address}</p>
          <p className="text-slate-600">
            เลขประจำตัวผู้เสียภาษี {COMPANY.taxId} · {COMPANY.branch}
          </p>
          <p className="text-slate-600">โทร {COMPANY.phone}</p>
        </div>
        <div className="text-right">
          <p className="text-[18px] font-bold" style={{ color }}>
            {docTitle(d.kind)}
          </p>
          <p className="mt-0.5 text-[11.5px] text-slate-500">{copy}</p>
          {d.status === "ยกเลิก" && <p className="mt-1 text-[13px] font-bold text-rose-600">ยกเลิกแล้ว</p>}
        </div>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_auto]">
        <div className="rounded-md border border-slate-300 p-3">
          <p className="text-[11px] text-slate-500">{d.kind === "TR" || d.kind === "ADJ" ? "คลังสินค้า" : PARTY(d.kind)}</p>
          {d.kind === "TR" || d.kind === "ADJ" ? (
            <p className="font-semibold text-slate-900">
              {WAREHOUSES.find((w) => w.code === d.warehouse)?.name}
              {d.toWarehouse && ` → ${WAREHOUSES.find((w) => w.code === d.toWarehouse)?.name}`}
            </p>
          ) : (
            <>
              <p className="font-semibold text-slate-900">{party?.name}</p>
              <p className="leading-relaxed text-slate-600">{party?.address}</p>
              <p className="text-slate-600">
                เลขประจำตัวผู้เสียภาษี {party?.taxId || "—"} · {party?.branch}
              </p>
            </>
          )}
        </div>
        <dl className="grid min-w-52 grid-cols-[auto_1fr] content-start gap-x-4 gap-y-1 rounded-md border border-slate-300 p-3">
          <dt className="text-slate-500">เลขที่</dt>
          <dd className="text-right font-semibold tabular-nums text-slate-900">{d.no}</dd>
          <dt className="text-slate-500">วันที่</dt>
          <dd className="text-right tabular-nums">{thaiDate(d.date)}</dd>
          {(owes(d.kind) || d.kind === "BL" || d.kind === "PO") && (
            <>
              <dt className="text-slate-500">ครบกำหนด</dt>
              <dd className="text-right tabular-nums">{thaiDate(d.dueDate)}</dd>
            </>
          )}
          {d.salesperson && (
            <>
              <dt className="text-slate-500">พนักงานขาย</dt>
              <dd className="text-right">{d.salesperson}</dd>
            </>
          )}
          {(d.reference || d.source) && (
            <>
              <dt className="text-slate-500">อ้างอิง</dt>
              <dd className="text-right tabular-nums">{d.reference || d.source}</dd>
            </>
          )}
        </dl>
      </div>
      <table className="mt-4 w-full border-collapse">
        <thead>
          <tr className="text-[11.5px] text-white" style={{ background: color }}>
            <th className="border border-slate-300 px-2 py-1.5 text-center font-medium">ลำดับ</th>
            <th className="border border-slate-300 px-2 py-1.5 text-left font-medium">รายการ</th>
            <th className="border border-slate-300 px-2 py-1.5 text-right font-medium">จำนวน</th>
            <th className="border border-slate-300 px-2 py-1.5 text-left font-medium">หน่วย</th>
            {priced && <th className="border border-slate-300 px-2 py-1.5 text-right font-medium">ราคาต่อหน่วย</th>}
            {priced && m.discount && <th className="border border-slate-300 px-2 py-1.5 text-right font-medium">ส่วนลด</th>}
            {priced && m.vat && <th className="border border-slate-300 px-2 py-1.5 text-center font-medium">VAT</th>}
            {priced && m.wht && <th className="border border-slate-300 px-2 py-1.5 text-center font-medium">หัก ณ ที่จ่าย</th>}
            {priced && <th className="border border-slate-300 px-2 py-1.5 text-right font-medium">จำนวนเงิน</th>}
          </tr>
        </thead>
        <tbody>
          {d.lines.map((l, i) => (
            <tr key={l.key}>
              <td className="border border-slate-300 px-2 py-1.5 text-center tabular-nums">{i + 1}</td>
              <td className="border border-slate-300 px-2 py-1.5">{l.name}</td>
              <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{l.qty.toLocaleString("th-TH")}</td>
              <td className="border border-slate-300 px-2 py-1.5">{l.unit}</td>
              {priced && <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{money(l.price)}</td>}
              {priced && m.discount && <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{l.discount ? money(l.discount) : "—"}</td>}
              {priced && m.vat && <td className="border border-slate-300 px-2 py-1.5 text-center">{l.vat === false ? "ไม่มี" : "7%"}</td>}
              {priced && m.wht && <td className="border border-slate-300 px-2 py-1.5 text-center">{l.wht ? `${l.wht}%` : "—"}</td>}
              {priced && <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{money(l.qty * l.price - (m.discount ? (l.discount ?? 0) : 0))}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      {priced && (
        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="rounded-md bg-slate-100 px-3 py-2 font-medium text-slate-800">({bahtText(t.total)})</p>
            {d.note && <p className="mt-2 whitespace-pre-line leading-relaxed text-slate-600">{d.note}</p>}
            {(d.kind === "QT" || d.kind === "BL" || d.kind === "IV") && <PayDetail />}
            {d.payment && (
              <p className="mt-2 text-slate-600">
                ชำระโดย {d.payment.method} · {d.payment.account}
                {d.payment.chequeNo ? ` · เช็คเลขที่ ${d.payment.chequeNo}` : ""} · วันที่ {thaiDate(d.payment.date)}
              </p>
            )}
          </div>
          <dl className="grid min-w-60 grid-cols-[1fr_auto] gap-x-6 gap-y-1">
            <dt className="text-slate-600">รวมเป็นเงิน</dt>
            <dd className="text-right tabular-nums">{money(t.subtotal)}</dd>
            {t.discount !== 0 && (
              <>
                <dt className="text-slate-600">ส่วนลด</dt>
                <dd className="text-right tabular-nums">{money(t.discount)}</dd>
              </>
            )}
            {t.exempt !== 0 && t.taxable !== 0 && (
              <>
                <dt className="text-slate-600">มูลค่าที่ไม่มี/ยกเว้นภาษี</dt>
                <dd className="text-right tabular-nums">{money(t.exempt)}</dd>
              </>
            )}
            {t.taxable !== 0 && (
              <>
                <dt className="text-slate-600">มูลค่าที่คำนวณภาษี</dt>
                <dd className="text-right tabular-nums">{money(t.taxable)}</dd>
                <dt className="text-slate-600">ภาษีมูลค่าเพิ่ม 7%</dt>
                <dd className="text-right tabular-nums">{money(t.vat)}</dd>
              </>
            )}
            <dt className="border-t border-slate-800 pt-1 font-bold text-slate-900">จำนวนเงินรวมทั้งสิ้น</dt>
            <dd className="border-t border-slate-800 pt-1 text-right font-bold tabular-nums text-slate-900">{money(t.total)}</dd>
            {t.wht > 0 && (
              <>
                <dt className="text-slate-600">หักภาษี ณ ที่จ่าย {whtRateOf(d) ? `${whtRateOf(d)}%` : "ตามรายการ"}</dt>
                <dd className="text-right tabular-nums">{money(t.wht)}</dd>
                <dt className="font-semibold text-slate-900">ยอดชำระ</dt>
                <dd className="text-right font-semibold tabular-nums text-slate-900">{money(t.payable)}</dd>
              </>
            )}
          </dl>
        </div>
      )}
      <div className="mt-12 grid grid-cols-2 gap-8">
        {signs.map((s, i) => (
          <div key={i} className="relative text-center">
            {i === 1 && TRADE_SETTINGS.stamp && <img src={TRADE_SETTINGS.stamp} alt="ตรายาง" className="absolute -top-10 left-1/2 h-20 -translate-x-1/2 object-contain opacity-90" />}
            <div className="mx-auto h-10 w-40 border-b border-dotted border-slate-500" />
            <p className="mt-1.5 text-slate-600">{s}</p>
            <p className="text-[11px] text-slate-400">วันที่ ____/____/______</p>
          </div>
        ))}
      </div>
    </Paper>
  );
}

export function PrintModal({ no, onClose }: { no: string; onClose: () => void }) {
  const [copy, setCopy] = useState<"ต้นฉบับ" | "สำเนา">("ต้นฉบับ");
  const d = docOf(no);
  return (
    <FormModal open size="lg" title={`พิมพ์${KIND_LABEL[d.kind]} ${d.no}`} onClose={onClose}>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented options={["ต้นฉบับ", "สำเนา"]} value={copy} onChange={(v) => setCopy(v as "ต้นฉบับ" | "สำเนา")} />
        <Button className="ml-auto" icon={<Printer size={14} />} onClick={printDocument}>
          พิมพ์ / บันทึกเป็น PDF
        </Button>
      </div>
      <DocPaper d={d} copy={copy} />
    </FormModal>
  );
}

/* -------------------------------------------------------------- dialogs */

export function ConvertDialog({ no, to, onClose, onDone }: { no: string; to: DocKind; onClose: () => void; onDone: (no: string) => void }) {
  const src = docOf(no);
  const [date, setDate] = useState(src.date > TODAY ? src.date : TODAY);
  const [supplier, setSupplier] = useState("");
  const [warehouse, setWarehouse] = useState(src.warehouse || WAREHOUSES[0].code);
  const [payment, setPayment] = useState<Payment>({ date, method: "เงินสด", account: ACCOUNTS[0], fee: 0 });
  const [problem, setProblem] = useState("");
  const run = () => {
    try {
      const d = convert(no, to, { date, contact: to === "PO" ? supplier : undefined, payment: to === "CA" ? { ...payment, date } : undefined, warehouse });
      notify(`สร้าง${KIND_LABEL[to]} ${d.no} จาก ${no} แล้ว`);
      onDone(d.no);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "สร้างไม่สำเร็จ");
    }
  };
  return (
    <FormModal open title={`สร้าง${KIND_LABEL[to]}จาก ${no}`} subtitle={`รายการและยอดเงินตาม${KIND_LABEL[src.kind]} แก้ไขต่อได้ภายหลัง`} onClose={onClose}>
      <div className="space-y-3">
        <Field label="วันที่เอกสาร">
          <Txt type="date" value={date} onChange={setDate} />
        </Field>
        {to === "PO" && (
          <Field label="ผู้จำหน่าย">
            <Pick value={supplier} onChange={setSupplier} options={[{ value: "", label: "— เลือกผู้จำหน่าย —" }, ...CONTACTS.filter(isSupplier).map((c) => ({ value: c.code, label: c.name }))]} />
          </Field>
        )}
        {["IV", "CA", "RI"].includes(to) && TRADE_SETTINGS.showWarehouse && (
          <Field label="คลังสินค้า" hint={to === "RI" ? "รับสินค้าเข้าคลังนี้" : "ตัดสต๊อกจากคลังนี้"}>
            <Pick value={warehouse} onChange={setWarehouse} options={WAREHOUSES.map((w) => ({ value: w.code, label: w.name }))} />
          </Field>
        )}
        {to === "CA" && <PaymentFields value={payment} onChange={setPayment} />}
        {problem && <Note tone="bad">{problem}</Note>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button onClick={run}>สร้าง{KIND_LABEL[to]}</Button>
        </div>
      </div>
    </FormModal>
  );
}

export function PartDialog({ no, mode, onClose, onDone }: { no: string; mode: "instalment" | "deposit"; onClose: () => void; onDone: (no: string) => void }) {
  const src = docOf(no);
  const t = docTotals(src);
  const left = 100 - quotedBilledPct(no);
  const [kind, setKind] = useState<"BL" | "IV" | "CA">("IV");
  const [pct, setPct] = useState(Math.min(50, left));
  const [amount, setAmount] = useState(Math.round(t.afterDiscount * 0.3));
  const [problem, setProblem] = useState("");
  const run = () => {
    try {
      const d = mode === "instalment" ? instalment(no, kind, pct) : deposit(no, kind, amount);
      notify(`สร้าง${KIND_LABEL[kind]} ${d.no} แล้ว`);
      onDone(d.no);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "สร้างไม่สำเร็จ");
    }
  };
  return (
    <FormModal open title={mode === "instalment" ? `แบ่งจ่าย ${no}` : `รับมัดจำ ${no}`} subtitle={`ยอดก่อนภาษีของใบเสนอราคา ${money(t.afterDiscount)} บาท`} onClose={onClose}>
      <div className="space-y-3">
        <Field label="ออกเป็น">
          <Pick value={kind} onChange={(v) => setKind(v as "BL" | "IV" | "CA")} options={(["BL", "IV", "CA"] as const).map((k) => ({ value: k, label: KIND_LABEL[k] }))} />
        </Field>
        {mode === "instalment" ? (
          <Field label="งวดนี้ (%)" hint={`แบ่งจ่ายไปแล้ว ${quotedBilledPct(no)}% · เหลือ ${left}% · งวดนี้ ${money((t.afterDiscount * pct) / 100)} บาทก่อนภาษี`}>
            <Num value={pct} onChange={setPct} min={1} />
          </Field>
        ) : (
          <Field label="เงินมัดจำ (บาท ก่อนภาษี)" hint="หักคืนในเอกสารใบสุดท้ายที่สร้างจากใบเสนอราคานี้">
            <Num value={amount} onChange={setAmount} min={1} />
          </Field>
        )}
        {problem && <Note tone="bad">{problem}</Note>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button onClick={run}>สร้าง{KIND_LABEL[kind]}</Button>
        </div>
      </div>
    </FormModal>
  );
}

export function ReceiptDialog({ invoice, onClose, onDone }: { invoice: string; onClose: () => void; onDone: (no: string) => void }) {
  const iv = docOf(invoice);
  const [amount, setAmount] = useState(available(invoice));
  const [now, setNow] = useState(true);
  const [payment, setPayment] = useState<Payment>({ date: TODAY > iv.date ? TODAY : iv.date, method: "โอนเงิน", account: ACCOUNTS[1], fee: 0 });
  const [problem, setProblem] = useState("");
  const run = () => {
    try {
      const re = createReceipt({ contact: iv.contact, date: payment.date, allocations: [{ doc: invoice, amount }] });
      if (now) collect(re.no, payment);
      notify(now ? `รับชำระ ${money(amount)} บาท ออกใบเสร็จ ${re.no} แล้ว` : `ออกใบเสร็จ ${re.no} รอเก็บเงิน`);
      onDone(re.no);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "รับชำระไม่สำเร็จ");
    }
  };
  return (
    <FormModal open title={`รับชำระ ${invoice}`} subtitle={`${contactOf(iv.contact)?.name} · ค้างรับ ${money(available(invoice))} บาท`} onClose={onClose}>
      <div className="space-y-3">
        <Field label="ยอดรับชำระ (บาท)">
          <Num value={amount} onChange={setAmount} min={0} />
        </Field>
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" checked={now} onChange={(e) => setNow(e.target.checked)} /> ได้รับเงินแล้ว (บันทึกเก็บเงินทันที)
        </label>
        <PaymentFields value={payment} onChange={setPayment} />
        {problem && <Note tone="bad">{problem}</Note>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button onClick={run}>ออกใบเสร็จรับเงิน</Button>
        </div>
      </div>
    </FormModal>
  );
}

export function PaymentDialog({ no, mode, onClose }: { no: string; mode: "collect" | "pay" | "pay-expense"; onClose: () => void }) {
  const d = docOf(no);
  const [payment, setPayment] = useState<Payment>({ date: TODAY > d.date ? TODAY : d.date, method: "โอนเงิน", account: ACCOUNTS[1], fee: 0 });
  const [problem, setProblem] = useState("");
  const amount = mode === "pay-expense" ? docTotals(d).payable : d.refs.reduce((n, r) => n + r.amount, 0);
  const word = mode === "collect" ? "รับ" : "จ่าย";
  const run = () => {
    try {
      if (mode === "collect") collect(no, payment);
      else if (mode === "pay") pay(no, payment);
      else payExpense(no, payment);
      notify(`บันทึก${word}เงิน ${money(amount)} บาท ตาม ${no} แล้ว`);
      onClose();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
    }
  };
  return (
    <FormModal open title={mode === "collect" ? `เก็บเงินตาม ${no}` : `บันทึกการจ่ายเงิน ${no}`} subtitle={`${contactOf(d.contact)?.name} · ${money(amount)} บาท`} onClose={onClose}>
      <div className="space-y-3">
        <PaymentFields value={payment} onChange={setPayment} word={word} />
        {problem && <Note tone="bad">{problem}</Note>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button onClick={run}>บันทึก{word}เงิน</Button>
        </div>
      </div>
    </FormModal>
  );
}

export function NoteDialog({ invoice, noteKind, onClose, onDone }: { invoice: string; noteKind: "CN" | "DN"; onClose: () => void; onDone: (no: string) => void }) {
  const iv = docOf(invoice);
  const [lines, setLines] = useState<LineInput[]>(
    noteKind === "CN" ? iv.lines.map((l) => ({ product: l.product, name: l.name, qty: l.qty, unit: l.unit, price: l.price })) : [{ product: "", name: "", qty: 1, unit: "", price: 0 }],
  );
  const [reason, setReason] = useState("");
  const [returnStock, setReturnStock] = useState(false);
  const [problem, setProblem] = useState("");
  const run = () => {
    try {
      const d = noteKind === "CN" ? creditNote(invoice, { reason, returnStock, lines }) : debitNote(invoice, { reason, lines });
      notify(`ออก${KIND_LABEL[noteKind]} ${d.no} อ้างถึง ${invoice} แล้ว`);
      onDone(d.no);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
    }
  };
  return (
    <FormModal open size="xl" title={`${KIND_LABEL[noteKind]}ของ ${invoice}`} subtitle={`${contactOf(iv.contact)?.name} · ยอดเดิม ${money(docTotals(iv).total)} บาท`} onClose={onClose}>
      <div className="space-y-3">
        <Field label={noteKind === "CN" ? "เหตุผลที่ลดหนี้" : "เหตุผลที่เพิ่มหนี้"}>
          <Txt value={reason} onChange={setReason} placeholder={noteKind === "CN" ? "เช่น รับคืนสินค้าชำรุด ลดราคา" : "เช่น ค่าขนส่งเพิ่มเติม"} />
        </Field>
        <LinesEditor kind={noteKind} lines={lines} onChange={setLines} mode={iv.lineMode ?? DOC_LEVEL} noWht />
        {noteKind === "CN" && (
          <label className="flex items-center gap-2 text-[13px]">
            <input type="checkbox" checked={returnStock} onChange={(e) => setReturnStock(e.target.checked)} /> รับสินค้าคืนเข้าคลัง ({WAREHOUSES.find((w) => w.code === iv.warehouse)?.name})
          </label>
        )}
        <TotalsBox input={{ lines: lines.map((l) => ({ ...l, wht: 0 })), priceMode: iv.priceMode, vat: iv.vat, discount: { type: "%", value: 0 }, whtRate: 0, lineMode: iv.lineMode }} />
        {problem && <Note tone="bad">{problem}</Note>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button onClick={run}>บันทึก{KIND_LABEL[noteKind]}</Button>
        </div>
      </div>
    </FormModal>
  );
}

export function ReasonDialog({ no, mode, onClose }: { no: string; mode: "void" | "reject"; onClose: () => void }) {
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState("");
  const d = docOf(no);
  const deps = mode === "void" ? dependantsOf(no) : [];
  return (
    <ConfirmDialog
      open
      title={mode === "void" ? `ยกเลิก ${no}` : `ไม่อนุมัติ ${no}`}
      subject={`${KIND_LABEL[d.kind]} · ${contactOf(d.contact)?.name ?? ""} · ${money(docTotals(d).total)} บาท`}
      body={
        deps.length ? (
          <Note tone="bad">ยกเลิกไม่ได้: {deps.join(", ")} อ้างถึงเอกสารนี้ ให้ยกเลิกใบนั้นก่อน</Note>
        ) : mode === "void" ? (
          "เอกสารที่ยกเลิกยังอยู่ในระบบพร้อมเหตุผล ไม่นับในยอดขาย ยอดค้าง และสต๊อก"
        ) : (
          "ใบนี้จะสร้างเอกสารต่อไม่ได้จนกว่าจะรีเซ็ตเป็นรออนุมัติ"
        )
      }
      fields={
        <div className="space-y-2">
          <Txt value={reason} onChange={setReason} placeholder="เหตุผล" />
          {problem && <p className="text-[12px] text-rose-600">{problem}</p>}
        </div>
      }
      confirmLabel={mode === "void" ? "ยกเลิกเอกสาร" : "ไม่อนุมัติ"}
      disabled={deps.length > 0 || !reason.trim()}
      onConfirm={() => {
        try {
          if (mode === "void") voidDoc(no, reason);
          else reject(no, reason);
          notify(mode === "void" ? `ยกเลิก ${no} แล้ว` : `ไม่อนุมัติ ${no}`, mode === "void" ? "warn" : "ok");
          onClose();
        } catch (e) {
          setProblem(e instanceof Error ? e.message : "ทำรายการไม่สำเร็จ");
        }
      }}
      onCancel={onClose}
    />
  );
}

/** เลือกเอกสารค้างของคู่ค้ารายเดียว — ใช้ทั้งใบวางบิลรวมและใบสำคัญจ่าย */
function PickOpenDocs({ kinds, contact, setContact, picked, setPicked, partyWord }: { kinds: DocKind[]; contact: string; setContact: (v: string) => void; picked: Set<string>; setPicked: (s: Set<string>) => void; partyWord: string }) {
  const open = DOCS.filter((d) => kinds.includes(d.kind) && d.contact === contact && available(d.no) > 0);
  const parties = CONTACTS.filter((c) => DOCS.some((d) => kinds.includes(d.kind) && d.contact === c.code && available(d.no) > 0));
  return (
    <div className="space-y-3">
      <Field label={partyWord}>
        <Pick
          value={contact}
          onChange={(v) => {
            setContact(v);
            setPicked(new Set());
          }}
          options={[{ value: "", label: `— เลือก${partyWord} —` }, ...parties.map((c) => ({ value: c.code, label: c.name }))]}
        />
      </Field>
      {contact && (
        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
          {open.length === 0 && <p className="p-3 text-slate-500">ไม่มีเอกสารค้าง</p>}
          {open.map((d) => (
            <label key={d.no} className="flex cursor-pointer items-center gap-3 px-3 py-2 text-[13px]">
              <input
                type="checkbox"
                checked={picked.has(d.no)}
                onChange={(e) => {
                  const next = new Set(picked);
                  if (e.target.checked) next.add(d.no);
                  else next.delete(d.no);
                  setPicked(next);
                }}
              />
              <span className="font-medium tabular-nums">{d.no}</span>
              <span className="text-slate-500">ครบกำหนด {thaiDate(d.dueDate)}</span>
              <Badge tone={toneOf(payState(d.no))}>{payState(d.no)}</Badge>
              <span className="ml-auto tabular-nums">{money(available(d.no))}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

export function BillingDialog({ contact: start, onClose, onDone }: { contact?: string; onClose: () => void; onDone: (no: string) => void }) {
  const [contact, setContact] = useState(start ?? "");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [date, setDate] = useState(TODAY);
  const [problem, setProblem] = useState("");
  const total = [...picked].reduce((n, no) => n + available(no), 0);
  return (
    <FormModal open title="สร้างใบวางบิลรวม" subtitle="รวมใบแจ้งหนี้ที่ยังค้างของลูกค้ารายเดียวไว้ในใบวางบิลใบเดียว" onClose={onClose}>
      <div className="space-y-3">
        <PickOpenDocs kinds={["IV"]} contact={contact} setContact={setContact} picked={picked} setPicked={setPicked} partyWord="ลูกค้า" />
        <Field label="วันที่วางบิล">
          <Txt type="date" value={date} onChange={setDate} />
        </Field>
        {problem && <Note tone="bad">{problem}</Note>}
        <div className="flex items-center justify-end gap-2">
          <span className="mr-auto text-[13px] text-slate-500">
            {picked.size} ใบ · {money(total)} บาท
          </span>
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button
            disabled={!picked.size}
            onClick={() => {
              try {
                const d = combinedBilling(contact, [...picked], date);
                notify(`สร้างใบวางบิลรวม ${d.no} แล้ว`);
                onDone(d.no);
              } catch (e) {
                setProblem(e instanceof Error ? e.message : "สร้างไม่สำเร็จ");
              }
            }}
          >
            สร้างใบวางบิลรวม
          </Button>
        </div>
      </div>
    </FormModal>
  );
}

export function VoucherDialog({ contact: start, docs, onClose, onDone }: { contact?: string; docs?: string[]; onClose: () => void; onDone: (no: string) => void }) {
  const [contact, setContact] = useState(start ?? "");
  const [picked, setPicked] = useState<Set<string>>(new Set(docs ?? []));
  const [date, setDate] = useState(TODAY);
  const [payNow, setPayNow] = useState(false);
  const [payment, setPayment] = useState<Payment>({ date: TODAY, method: "โอนเงิน", account: ACCOUNTS[1], fee: 0 });
  const [problem, setProblem] = useState("");
  const total = [...picked].reduce((n, no) => n + available(no), 0);
  return (
    <FormModal open title="สร้างใบสำคัญจ่าย" subtitle="จ่ายใบรับสินค้าและค่าใช้จ่ายของผู้จำหน่ายรายเดียวในครั้งเดียว" onClose={onClose}>
      <div className="space-y-3">
        <PickOpenDocs kinds={["RI", "EXP"]} contact={contact} setContact={setContact} picked={picked} setPicked={setPicked} partyWord="ผู้จำหน่าย" />
        <Field label="วันที่เอกสาร">
          <Txt type="date" value={date} onChange={setDate} />
        </Field>
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" checked={payNow} onChange={(e) => setPayNow(e.target.checked)} /> จ่ายเงินแล้ว (บันทึกการจ่ายทันที)
        </label>
        {payNow && <PaymentFields value={payment} onChange={setPayment} word="จ่าย" />}
        {problem && <Note tone="bad">{problem}</Note>}
        <div className="flex items-center justify-end gap-2">
          <span className="mr-auto text-[13px] text-slate-500">
            {picked.size} ใบ · {money(total)} บาท
          </span>
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button
            disabled={!picked.size}
            onClick={() => {
              try {
                const d = createPaymentVoucher({ contact, date, allocations: [...picked].map((no) => ({ doc: no, amount: available(no) })) });
                if (payNow) pay(d.no, payment);
                notify(`สร้างใบสำคัญจ่าย ${d.no}${payNow ? " และบันทึกจ่ายเงินแล้ว" : ""}`);
                onDone(d.no);
              } catch (e) {
                setProblem(e instanceof Error ? e.message : "สร้างไม่สำเร็จ");
              }
            }}
          >
            สร้างใบสำคัญจ่าย
          </Button>
        </div>
      </div>
    </FormModal>
  );
}

/* ---------------------------------------------------------------- desk */

/**
 * เจ้าของหน้าต่างทั้งหมดของเอกสาร: แฟ้มเอกสาร ฟอร์ม และกล่องโต้ตอบ
 * หน้าจอใดก็เรียก open() ได้ เอกสารที่สร้างใหม่เปิดแฟ้มของมันต่อทันที
 */
export function useDesk() {
  const [view, setView] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Act | null>(null);
  const open: Open = (a) => {
    if (a.kind === "view") {
      setDialog(null);
      setView(a.no);
    } else setDialog(a);
  };
  const close = () => setDialog(null);
  const show = (no: string) => {
    setDialog(null);
    setView(no);
  };
  const panels = (
    <>
      <FormModal open={view !== null} size="lg" title={view ? `${KIND_LABEL[docOf(view).kind]} ${view}` : ""} onClose={() => setView(null)}>
        {view && <DocRecord no={view} open={open} />}
      </FormModal>
      {dialog?.kind === "form" && <DocFormModal docKind={dialog.docKind} no={dialog.no} initial={dialog.initial} onClose={close} onSaved={show} />}
      {dialog?.kind === "print" && <PrintModal no={dialog.no} onClose={close} />}
      {dialog?.kind === "convert" && <ConvertDialog no={dialog.no} to={dialog.to} onClose={close} onDone={show} />}
      {dialog?.kind === "part" && <PartDialog no={dialog.no} mode={dialog.mode} onClose={close} onDone={show} />}
      {dialog?.kind === "receipt" && <ReceiptDialog invoice={dialog.invoice} onClose={close} onDone={show} />}
      {dialog?.kind === "collect" && <PaymentDialog no={dialog.no} mode="collect" onClose={close} />}
      {dialog?.kind === "pay" && <PaymentDialog no={dialog.no} mode="pay" onClose={close} />}
      {dialog?.kind === "pay-expense" && <PaymentDialog no={dialog.no} mode="pay-expense" onClose={close} />}
      {dialog?.kind === "note" && <NoteDialog invoice={dialog.invoice} noteKind={dialog.noteKind} onClose={close} onDone={show} />}
      {(dialog?.kind === "void" || dialog?.kind === "reject") && <ReasonDialog no={dialog.no} mode={dialog.kind} onClose={close} />}
      {dialog?.kind === "billing" && <BillingDialog contact={dialog.contact} onClose={close} onDone={show} />}
      {dialog?.kind === "voucher" && <VoucherDialog contact={dialog.contact} docs={dialog.docs} onClose={close} onDone={show} />}
    </>
  );
  return { open, panels, view };
}

/** ปุ่มสร้างเอกสาร */
export function NewButton({ kind, open, label }: { kind: DocKind; open: Open; label?: string }) {
  return (
    <Button icon={<Plus size={14} />} onClick={() => open({ kind: "form", docKind: kind })}>
      {label ?? `สร้าง${KIND_LABEL[kind]}`}
    </Button>
  );
}

/** ยอดรวมที่ตัวกรองเห็น — ใช้หัวรายการ */
export function useTotals(kind: DocKind) {
  const v = useData();
  return useMemo(() => {
    const docs = DOCS.filter((d) => d.kind === kind && d.status !== "ยกเลิก");
    return { count: docs.length, total: docs.reduce((n, d) => n + docTotals(d).total, 0), out: owes(kind) ? docs.reduce((n, d) => n + outstanding(d.no), 0) : 0 };
    // v is the data version: the arrays are mutated in place
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, v]);
}
