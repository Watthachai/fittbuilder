import { useState } from "react";
import { Download, Plus, Printer, ShoppingCart, Trash2 } from "lucide-react";
import { Badge, Button, FIELD, Note, Segmented } from "../ui";
import { DataTable, Field, FormModal, Paper, downloadCsv, money, notify, printDocument, useData } from "../kit";
import type { Column } from "../kit";
import { COMPANY, PRODUCTS, TODAY, TRADE_SETTINGS, WAREHOUSES, adjustStock, avgCost, docsOf, lowStock, onHand, productOf, thaiDate, transferStock, warehouseOf } from "../sl/data";
import type { Doc, DocInput } from "../sl/data";
import { ActionMenu, Num, Pick, Txt } from "../sl/docs";
import type { Open } from "../sl/docs";
import { countToAdjust, stockCard } from "./data";

/**
 * โอนสินค้า ปรับยอดสต๊อก สินค้าใกล้หมด และความเคลื่อนไหวสต๊อก — ทุกตัวเลขคิดจากเอกสาร
 * ในสมุดเล่มเดียว จำนวนเป็นหน่วยหลักของสินค้า
 */

const countedProducts = () => PRODUCTS.filter((p) => p.type === "นับสต็อก" && p.active !== false);
const unitOf = (code: string) => productOf(code)?.unit ?? "";
const qty = (n: number, code: string) => `${n.toLocaleString("th-TH")} ${unitOf(code)}`;

type Row = { product: string; qty: number };

function LinesPicker({ rows, onChange, warehouse, signed }: { rows: Row[]; onChange: (r: Row[]) => void; warehouse: string; signed?: boolean }) {
  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
        <table className="w-full min-w-[560px] text-[13px]">
          <thead className="bg-slate-50 text-[12px] text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
            <tr>
              <th className="px-2 py-2 text-left font-medium">สินค้า</th>
              <th className="w-36 px-2 py-2 text-right font-medium">คงเหลือในคลัง</th>
              <th className="w-36 px-2 py-2 text-right font-medium">{signed ? "ปรับ (+ เพิ่ม / − ลด)" : "จำนวน"}</th>
              <th className="w-10" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-slate-100 dark:border-slate-800">
                <td className="px-2 py-1.5">
                  <select className={FIELD + " w-full py-1.5"} value={r.product} onChange={(e) => onChange(rows.map((x, j) => (j === i ? { ...x, product: e.target.value } : x)))}>
                    <option value="">— เลือกสินค้า —</option>
                    {countedProducts().map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.code} · {p.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-2 py-1.5 text-right tabular-nums text-slate-500">{r.product ? qty(onHand(r.product, warehouse), r.product) : "—"}</td>
                <td className="px-2 py-1.5">
                  <input type="number" step="any" className={FIELD + " w-full py-1.5 text-right tabular-nums"} value={r.qty} onChange={(e) => onChange(rows.map((x, j) => (j === i ? { ...x, qty: Number(e.target.value) } : x)))} />
                </td>
                <td className="px-1 text-center">
                  <button type="button" aria-label="ลบแถว" className="text-slate-400 hover:text-rose-500" onClick={() => onChange(rows.filter((_, j) => j !== i))}>
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Button variant="ghost" icon={<Plus size={14} />} onClick={() => onChange([...rows, { product: "", qty: 0 }])}>
        เพิ่มแถวรายการ
      </Button>
    </div>
  );
}

export function TransferForm({ onClose, onDone }: { onClose: () => void; onDone: (no: string) => void }) {
  const [date, setDate] = useState(TODAY);
  const [from, setFrom] = useState(WAREHOUSES[0].code);
  const [to, setTo] = useState(WAREHOUSES[1]?.code ?? "");
  const [rows, setRows] = useState<Row[]>([{ product: "", qty: 0 }]);
  const [note, setNote] = useState("");
  const [problem, setProblem] = useState("");
  return (
    <FormModal open size="lg" title="โอนสินค้าระหว่างคลัง" subtitle="ตัดออกจากคลังต้นทางและเพิ่มเข้าคลังปลายทางในวันเดียวกัน โอนเกินของที่มีไม่ได้" onClose={onClose}>
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="วันที่">
            <Txt type="date" value={date} onChange={setDate} />
          </Field>
          <Field label="จากคลัง">
            <Pick value={from} onChange={setFrom} options={WAREHOUSES.map((w) => ({ value: w.code, label: w.name }))} />
          </Field>
          <Field label="ไปคลัง">
            <Pick value={to} onChange={setTo} options={WAREHOUSES.map((w) => ({ value: w.code, label: w.name }))} />
          </Field>
        </div>
        <LinesPicker rows={rows} onChange={setRows} warehouse={from} />
        <Field label="หมายเหตุ">
          <Txt value={note} onChange={setNote} placeholder="เช่น เติมของหน้าร้าน" />
        </Field>
        {problem && <Note tone="bad">{problem}</Note>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button
            onClick={() => {
              try {
                const d = transferStock({ date, from, to, lines: rows, note });
                notify(`โอนสินค้า ${d.no} แล้ว`);
                onDone(d.no);
              } catch (e) {
                setProblem(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
              }
            }}
          >
            บันทึกการโอน
          </Button>
        </div>
      </div>
    </FormModal>
  );
}

export function AdjustForm({ onClose, onDone }: { onClose: () => void; onDone: (no: string) => void }) {
  const [mode, setMode] = useState("ตรวจนับ");
  const [date, setDate] = useState(TODAY);
  const [warehouse, setWarehouse] = useState(WAREHOUSES[0].code);
  const [reason, setReason] = useState("");
  const [rows, setRows] = useState<Row[]>([{ product: "", qty: 0 }]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [problem, setProblem] = useState("");
  const inWarehouse = countedProducts().filter((p) => onHand(p.code, warehouse) !== 0 || counts[p.code] !== undefined);
  const counted = mode === "ตรวจนับ" ? countToAdjust(warehouse, Object.entries(counts).map(([product, n]) => ({ product, counted: n }))) : rows;
  return (
    <FormModal open size="lg" title="ปรับยอดสต๊อก" subtitle="ใส่ยอดที่นับได้ ระบบคำนวณส่วนต่างให้ หรือใส่จำนวนที่ต้องการเพิ่มหรือลดเอง" onClose={onClose}>
      <div className="space-y-3">
        <Segmented options={["ตรวจนับ", "ปรับจำนวน"]} value={mode} onChange={setMode} />
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="วันที่">
            <Txt type="date" value={date} onChange={setDate} />
          </Field>
          <Field label="คลังสินค้า">
            <Pick
              value={warehouse}
              onChange={(v) => {
                setWarehouse(v);
                setCounts({});
              }}
              options={WAREHOUSES.map((w) => ({ value: w.code, label: w.name }))}
            />
          </Field>
          <Field label="เหตุผล">
            <Txt value={reason} onChange={setReason} placeholder="เช่น ตรวจนับประจำเดือน" />
          </Field>
        </div>
        {mode === "ตรวจนับ" ? (
          <div className="max-h-80 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700">
            <table className="w-full text-[13px]">
              <thead className="sticky top-0 bg-slate-50 text-[12px] text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">สินค้า</th>
                  <th className="w-32 px-3 py-2 text-right font-medium">ในระบบ</th>
                  <th className="w-36 px-3 py-2 text-right font-medium">นับได้</th>
                  <th className="w-28 px-3 py-2 text-right font-medium">ส่วนต่าง</th>
                </tr>
              </thead>
              <tbody>
                {inWarehouse.map((p) => {
                  const system = onHand(p.code, warehouse);
                  const n = counts[p.code];
                  const diff = n === undefined ? 0 : Math.round((n - system) * 100) / 100;
                  return (
                    <tr key={p.code} className="border-t border-slate-100 dark:border-slate-800">
                      <td className="px-3 py-1.5">
                        {p.code} · {p.name}
                      </td>
                      <td className="px-3 py-1.5 text-right tabular-nums">{qty(system, p.code)}</td>
                      <td className="px-3 py-1.5">
                        <input
                          type="number"
                          min={0}
                          step="any"
                          placeholder={String(system)}
                          className={FIELD + " w-full py-1.5 text-right tabular-nums"}
                          value={n ?? ""}
                          onChange={(e) => {
                            const v = e.target.value;
                            setCounts((c) => {
                              const next = { ...c };
                              if (v === "") delete next[p.code];
                              else next[p.code] = Number(v);
                              return next;
                            });
                          }}
                        />
                      </td>
                      <td className={"px-3 py-1.5 text-right tabular-nums " + (diff < 0 ? "text-rose-600" : diff > 0 ? "text-emerald-600" : "text-slate-400")}>{diff > 0 ? `+${diff}` : diff}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <LinesPicker rows={rows} onChange={setRows} warehouse={warehouse} signed />
        )}
        <Note tone="info">
          {counted.filter((l) => l.product && l.qty).length
            ? `จะปรับ ${counted.filter((l) => l.product && l.qty).length} รายการ: ${counted
                .filter((l) => l.product && l.qty)
                .map((l) => `${productOf(l.product)?.name} ${l.qty > 0 ? "+" : ""}${l.qty}`)
                .join(" · ")}`
            : "ยังไม่มีรายการที่ต้องปรับ — ช่องที่เว้นว่างถือว่าตรงกับในระบบ"}
        </Note>
        {problem && <Note tone="bad">{problem}</Note>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button
            onClick={() => {
              try {
                const d = adjustStock({ date, warehouse, reason, lines: counted });
                notify(`ปรับยอดสต๊อก ${d.no} แล้ว`);
                onDone(d.no);
              } catch (e) {
                setProblem(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
              }
            }}
          >
            บันทึกการปรับยอด
          </Button>
        </div>
      </div>
    </FormModal>
  );
}

/** รายการใบโอนหรือใบปรับยอด */
export function StockDocs({ kind, open, onNew }: { kind: "TR" | "ADJ"; open: Open; onNew: () => void }) {
  useData();
  const [tab, setTab] = useState("ใช้งานอยู่");
  const all = docsOf(kind);
  const rows = all.filter((d) => (tab === "ทั้งหมด" ? true : tab === "ยกเลิก" ? d.status === "ยกเลิก" : d.status !== "ยกเลิก")).sort((a, b) => (a.date === b.date ? b.no.localeCompare(a.no) : b.date.localeCompare(a.date)));
  const where = (d: Doc) => (kind === "TR" ? `${warehouseOf(d.warehouse)?.name} → ${warehouseOf(d.toWarehouse ?? "")?.name}` : warehouseOf(d.warehouse)?.name);
  const columns: Column<Doc>[] = [
    { key: "date", header: "วันที่", cell: (d) => thaiDate(d.date), sort: (a, b) => a.date.localeCompare(b.date) },
    { key: "no", header: "เลขที่เอกสาร", cell: (d) => <span className="font-medium tabular-nums">{d.no}</span> },
    { key: "where", header: kind === "TR" ? "จากคลัง → ไปคลัง" : "คลังสินค้า", cell: where },
    { key: "items", header: "รายการ", cell: (d) => d.lines.map((l) => `${l.name} ${l.qty > 0 && kind === "ADJ" ? "+" : ""}${l.qty.toLocaleString("th-TH")} ${l.unit}`).join(" · ") },
    { key: "note", header: kind === "TR" ? "หมายเหตุ" : "เหตุผล", cell: (d) => <span className="text-slate-500">{d.note || "—"}</span> },
    { key: "status", header: "สถานะ", cell: (d) => <Badge tone={d.status === "ยกเลิก" ? "idle" : "ok"} dot>{d.status === "ยกเลิก" ? "ยกเลิก" : "ดำเนินการแล้ว"}</Badge> },
  ];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented
          options={["ใช้งานอยู่", "ยกเลิก", "ทั้งหมด"]}
          value={tab}
          onChange={setTab}
          counts={{ ใช้งานอยู่: all.filter((d) => d.status !== "ยกเลิก").length, ยกเลิก: all.filter((d) => d.status === "ยกเลิก").length, ทั้งหมด: all.length }}
        />
        <Button
          className="ml-auto"
          variant="secondary"
          icon={<Download size={14} />}
          onClick={() =>
            downloadCsv(
              `${kind === "TR" ? "โอนสินค้า" : "ปรับยอดสต๊อก"}-${TODAY}.csv`,
              ["วันที่", "เลขที่เอกสาร", "คลัง", "รหัสสินค้า", "ชื่อสินค้า", "จำนวน", "หน่วย", kind === "TR" ? "หมายเหตุ" : "เหตุผล", "สถานะ"],
              rows.flatMap((d) => d.lines.map((l) => [d.date, d.no, where(d) ?? "", l.product, l.name, l.qty, l.unit, d.note, d.status])),
            )
          }
        >
          ส่งออก Excel
        </Button>
        <Button icon={<Plus size={14} />} onClick={onNew}>
          {kind === "TR" ? "โอนสินค้า" : "ปรับยอดสต๊อก"}
        </Button>
      </div>
      <DataTable
        rows={rows}
        columns={columns}
        getId={(d) => d.no}
        onOpen={(d) => open({ kind: "view", no: d.no })}
        trailing={(d) => (
          <ActionMenu
            steps={[
              { label: "ดูรายละเอียด", run: () => open({ kind: "view", no: d.no }) },
              { label: "พิมพ์", run: () => open({ kind: "print", no: d.no }) },
              ...(d.status !== "ยกเลิก" ? [{ label: "ยกเลิกเอกสาร", run: () => open({ kind: "void", no: d.no }), danger: true }] : []),
            ]}
          />
        )}
        empty={kind === "TR" ? "ยังไม่มีการโอนสินค้า" : "ยังไม่มีการปรับยอดสต๊อก"}
      />
    </div>
  );
}

export function LowStockSection({ open }: { open: Open }) {
  useData();
  const rows = lowStock();
  /** สั่งให้กลับไปเท่ากับสองเท่าของจำนวนขั้นต่ำ */
  const suggest = (code: string, min: number) => Math.max(0, Math.ceil(min * 2 - onHand(code)));
  const order = () => {
    const initial: DocInput = {
      kind: "PO", date: TODAY, contact: "", creditDays: 0, salesperson: "", project: "", reference: "", warehouse: WAREHOUSES[0].code,
      priceMode: "ไม่รวมภาษี", vat: true, discount: { type: "%", value: 0 }, whtRate: 0, note: "เติมสินค้าใกล้หมด",
      lines: rows.map((r) => ({ product: r.product.code, name: r.product.name, qty: suggest(r.product.code, r.product.minQty), unit: r.product.unit, price: r.product.buyPrice })),
    };
    open({ kind: "form", docKind: "PO", initial });
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-[13px] text-slate-500">สินค้าที่คงเหลือรวมทุกคลังเท่ากับหรือต่ำกว่าจำนวนขั้นต่ำที่ตั้งไว้ · จำนวนที่แนะนำเติมให้กลับไปที่สองเท่าของขั้นต่ำ</p>
        {rows.length > 0 && (
          <Button className="ml-auto" icon={<ShoppingCart size={14} />} onClick={order}>
            สร้างใบสั่งซื้อจากรายการนี้
          </Button>
        )}
      </div>
      {rows.length === 0 ? (
        <Note tone={TRADE_SETTINGS.showLowStock ? "ok" : "info"}>{TRADE_SETTINGS.showLowStock ? "ไม่มีสินค้าใกล้หมด ทุกตัวคงเหลือมากกว่าจำนวนขั้นต่ำ" : "ปิดการแสดงสินค้าใกล้หมดไว้ เปิดได้ที่งานขาย → ตั้งค่าเอกสาร → ตั้งค่าสินค้า"}</Note>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
          <table className="w-full text-[13px]">
            <thead className="bg-slate-50 text-[12px] text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
              <tr>
                <th className="px-3 py-2 text-left font-medium">สินค้า</th>
                {WAREHOUSES.map((w) => (
                  <th key={w.code} className="px-3 py-2 text-right font-medium">
                    {w.name}
                  </th>
                ))}
                <th className="px-3 py-2 text-right font-medium">คงเหลือรวม</th>
                <th className="px-3 py-2 text-right font-medium">ขั้นต่ำ</th>
                <th className="px-3 py-2 text-right font-medium">แนะนำสั่งเพิ่ม</th>
                <th className="px-3 py-2 text-right font-medium">มูลค่าโดยประมาณ</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.product.code} className="border-t border-slate-100 dark:border-slate-800">
                  <td className="px-3 py-2">
                    <span className="text-slate-500">{r.product.code}</span> {r.product.name}
                  </td>
                  {WAREHOUSES.map((w) => (
                    <td key={w.code} className="px-3 py-2 text-right tabular-nums">
                      {onHand(r.product.code, w.code).toLocaleString("th-TH")}
                    </td>
                  ))}
                  <td className="px-3 py-2 text-right font-semibold tabular-nums text-rose-600">{qty(r.onHand, r.product.code)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.product.minQty.toLocaleString("th-TH")}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{qty(suggest(r.product.code, r.product.minQty), r.product.code)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{money(suggest(r.product.code, r.product.minQty) * r.product.buyPrice)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function MovementsSection({ open, product: start }: { open: Open; product?: string }) {
  useData();
  const products = PRODUCTS.filter((p) => p.type === "นับสต็อก");
  const [product, setProduct] = useState(start ?? products[0]?.code ?? "");
  const [warehouse, setWarehouse] = useState("");
  const [printing, setPrinting] = useState(false);
  const p = productOf(product);
  const rows = product ? stockCard(product, warehouse || undefined) : [];
  const whName = warehouse ? warehouseOf(warehouse)?.name : "ทุกคลัง";
  const table = (paper: boolean) => (
    <table className={"w-full border-collapse " + (paper ? "text-[11.5px]" : "text-[13px]")}>
      <thead className={paper ? "bg-slate-100 text-slate-600" : "bg-slate-50 text-[12px] text-slate-500 dark:bg-slate-800/60 dark:text-slate-400"}>
        <tr>
          <th className="px-3 py-2 text-left font-medium">วันที่</th>
          <th className="px-3 py-2 text-left font-medium">เอกสาร</th>
          <th className="px-3 py-2 text-left font-medium">รายการ</th>
          {!warehouse && <th className="px-3 py-2 text-left font-medium">คลัง</th>}
          <th className="px-3 py-2 text-right font-medium">รับเข้า</th>
          <th className="px-3 py-2 text-right font-medium">จ่ายออก</th>
          <th className="px-3 py-2 text-right font-medium">คงเหลือ</th>
          <th className="px-3 py-2 text-right font-medium">ต้นทุนต่อหน่วย</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="border-t border-slate-100 dark:border-slate-800">
            <td className="px-3 py-1.5 tabular-nums">{r.date ? thaiDate(r.date) : "—"}</td>
            <td className="px-3 py-1.5 tabular-nums">
              {r.doc !== "ยอดยกมา" && !paper ? (
                <button type="button" className="text-sky-600 hover:underline" onClick={() => open({ kind: "view", no: r.doc })}>
                  {r.doc}
                </button>
              ) : (
                r.doc
              )}
            </td>
            <td className="px-3 py-1.5">{r.kind}</td>
            {!warehouse && <td className="px-3 py-1.5">{warehouseOf(r.warehouse)?.name}</td>}
            <td className="px-3 py-1.5 text-right tabular-nums">{r.in ? r.in.toLocaleString("th-TH") : ""}</td>
            <td className="px-3 py-1.5 text-right tabular-nums">{r.out ? r.out.toLocaleString("th-TH") : ""}</td>
            <td className="px-3 py-1.5 text-right font-medium tabular-nums">{r.balance.toLocaleString("th-TH")}</td>
            <td className="px-3 py-1.5 text-right tabular-nums text-slate-500">{r.cost !== undefined ? money(r.cost) : ""}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-80">
          <Pick value={product} onChange={setProduct} options={products.map((x) => ({ value: x.code, label: `${x.code} · ${x.name}` }))} />
        </div>
        <div className="w-48">
          <Pick value={warehouse} onChange={setWarehouse} options={[{ value: "", label: "ทุกคลัง" }, ...WAREHOUSES.map((w) => ({ value: w.code, label: w.name }))]} />
        </div>
        <Button
          className="ml-auto"
          variant="secondary"
          icon={<Download size={14} />}
          disabled={!p}
          onClick={() =>
            downloadCsv(
              `บัตรสต๊อก-${product}-${TODAY}.csv`,
              ["วันที่", "เอกสาร", "รายการ", "คลัง", "รับเข้า", "จ่ายออก", "คงเหลือ", "ต้นทุนต่อหน่วย"],
              rows.map((r) => [r.date, r.doc, r.kind, warehouseOf(r.warehouse)?.name ?? "", r.in, r.out, r.balance, r.cost ?? ""]),
            )
          }
        >
          ส่งออก Excel
        </Button>
        <Button variant="secondary" icon={<Printer size={14} />} disabled={!p} onClick={() => setPrinting(true)}>
          พิมพ์บัตรสต๊อก
        </Button>
      </div>
      {p && (
        <div className="flex flex-wrap gap-6 rounded-xl border border-slate-200 px-4 py-3 text-[13px] dark:border-slate-700">
          <span>
            คงเหลือ{whName} <span className="font-semibold tabular-nums">{qty(onHand(product, warehouse || undefined), product)}</span>
          </span>
          <span>
            ต้นทุนเฉลี่ย <span className="font-semibold tabular-nums">{money(avgCost(product))}</span>
          </span>
          <span>
            มูลค่าคงเหลือ <span className="font-semibold tabular-nums">{money(onHand(product, warehouse || undefined) * avgCost(product))}</span>
          </span>
        </div>
      )}
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">{table(false)}</div>
      <FormModal open={printing} size="lg" title={`พิมพ์บัตรสต๊อก ${product}`} onClose={() => setPrinting(false)}>
        <div className="mb-3 flex justify-end">
          <Button icon={<Printer size={14} />} onClick={printDocument}>
            พิมพ์ / บันทึกเป็น PDF
          </Button>
        </div>
        <Paper>
          <div className="flex items-start justify-between">
            <div>
              <p className="font-semibold">{COMPANY.name}</p>
              <p className="text-slate-500">พิมพ์เมื่อ {thaiDate(TODAY)}</p>
            </div>
            <div className="text-right">
              <p className="text-[16px] font-bold">บัตรสต๊อก</p>
              <p>
                {p?.code} {p?.name}
              </p>
              <p className="text-slate-500">
                {whName} · หน่วย {p?.unit}
              </p>
            </div>
          </div>
          <div className="mt-4">{table(true)}</div>
        </Paper>
      </FormModal>
    </div>
  );
}
