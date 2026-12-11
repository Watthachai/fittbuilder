import { useState } from "react";
import { AlertTriangle, ArrowLeftRight, ArrowRight, Boxes, ClipboardCheck, Package, Plus, Warehouse as WarehouseIcon } from "lucide-react";
import { Button, Card, Donut, Note, PageHead, StatStrip, swatchFor } from "../ui";
import { DataTable, Field, FormModal, money, notify, useData } from "../kit";
import type { Column } from "../kit";
import { PRODUCTS, TODAY, WAREHOUSES, createWarehouse, lowStock, productOf, stockMoves, thaiDate, warehouseOf } from "../sl/data";
import type { Warehouse } from "../sl/data";
import { Txt, useDesk } from "../sl/docs";
import { stockBalance } from "./data";
import { ProductFormModal, ProductsSection } from "./products";
import { AdjustForm, LowStockSection, MovementsSection, StockDocs, TransferForm } from "./stock";

/**
 * สินค้าและสต๊อก — ทะเบียนสินค้าและบริการ คลังสินค้า โอนระหว่างคลัง ปรับยอดจากการตรวจนับ
 * สินค้าใกล้หมด และบัตรสต๊อก บนสมุดเอกสารเล่มเดียวกับงานขายและงานซื้อ
 */

const TABS = ["สินค้าและบริการ", "คลังสินค้า", "โอนสินค้า", "ปรับยอดสต๊อก", "สินค้าใกล้หมด", "ความเคลื่อนไหวสต๊อก"];

const valueIn = (warehouse: string) => stockBalance().reduce((n, r) => n + (r.byWarehouse[warehouse] ?? 0) * r.avgCost, 0);

function WarehouseForm({ onClose }: { onClose: () => void }) {
  const [w, setW] = useState<Warehouse>({ code: `WH-${String(WAREHOUSES.length + 1).padStart(2, "0")}`, name: "", address: "" });
  const [problem, setProblem] = useState("");
  return (
    <FormModal open title="เพิ่มคลังสินค้า" subtitle="ใช้ได้ทันทีในเอกสารขาย รับสินค้า และการโอน" onClose={onClose}>
      <div className="space-y-3">
        <div className="grid grid-cols-[8rem_1fr] gap-3">
          <Field label="รหัสคลัง">
            <Txt value={w.code} onChange={(v) => setW({ ...w, code: v })} />
          </Field>
          <Field label="ชื่อคลัง">
            <Txt value={w.name} onChange={(v) => setW({ ...w, name: v })} placeholder="เช่น คลังสาขาเชียงใหม่" />
          </Field>
        </div>
        <Field label="ที่อยู่">
          <Txt value={w.address} onChange={(v) => setW({ ...w, address: v })} placeholder="ไม่บังคับ" />
        </Field>
        {problem && <Note tone="bad">{problem}</Note>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button
            onClick={() => {
              try {
                createWarehouse({ code: w.code.trim(), name: w.name.trim(), address: w.address.trim() });
                notify(`เพิ่ม${w.name.trim()}แล้ว`);
                onClose();
              } catch (e) {
                setProblem(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
              }
            }}
          >
            เพิ่มคลังสินค้า
          </Button>
        </div>
      </div>
    </FormModal>
  );
}

function WarehousesSection() {
  useData();
  const [adding, setAdding] = useState(false);
  const [viewing, setViewing] = useState<string | null>(null);
  const balance = stockBalance();
  const columns: Column<Warehouse>[] = [
    { key: "code", header: "รหัสคลัง", cell: (w) => <span className="tabular-nums text-slate-500">{w.code}</span> },
    { key: "name", header: "ชื่อคลัง", cell: (w) => <span className="font-medium">{w.name}</span> },
    { key: "addr", header: "ที่อยู่", cell: (w) => <span className="text-slate-500">{w.address || "—"}</span> },
    { key: "items", header: "สินค้าที่มีของ", align: "right", cell: (w) => <span className="tabular-nums">{balance.filter((r) => (r.byWarehouse[w.code] ?? 0) > 0).length} รายการ</span> },
    { key: "value", header: "มูลค่าคงเหลือ", align: "right", cell: (w) => <span className="tabular-nums">{money(valueIn(w.code))}</span>, sort: (a, b) => valueIn(a.code) - valueIn(b.code) },
  ];
  const shown = viewing ? warehouseOf(viewing) : undefined;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-[13px] text-slate-500">{WAREHOUSES.length} คลัง · สร้างได้สูงสุด 50 คลัง</p>
        <Button className="ml-auto" icon={<Plus size={14} />} onClick={() => setAdding(true)}>
          เพิ่มคลังสินค้า
        </Button>
      </div>
      <DataTable rows={[...WAREHOUSES]} columns={columns} getId={(w) => w.code} onOpen={(w) => setViewing(w.code)} empty="ยังไม่มีคลังสินค้า" />
      {adding && <WarehouseForm onClose={() => setAdding(false)} />}
      <FormModal open={viewing !== null} size="lg" title={shown ? `${shown.code} ${shown.name}` : ""} onClose={() => setViewing(null)}>
        {shown && (
          <div className="space-y-3 text-[13px]">
            {shown.address && <p className="text-slate-500">{shown.address}</p>}
            <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
              <table className="w-full">
                <thead className="bg-slate-50 text-[12px] text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">สินค้า</th>
                    <th className="px-3 py-2 text-right font-medium">คงเหลือ</th>
                    <th className="px-3 py-2 text-right font-medium">ต้นทุนเฉลี่ย</th>
                    <th className="px-3 py-2 text-right font-medium">มูลค่า</th>
                  </tr>
                </thead>
                <tbody>
                  {balance
                    .filter((r) => (r.byWarehouse[shown.code] ?? 0) !== 0)
                    .map((r) => (
                      <tr key={r.product.code} className="border-t border-slate-100 dark:border-slate-800">
                        <td className="px-3 py-1.5">
                          <span className="text-slate-500">{r.product.code}</span> {r.product.name}
                        </td>
                        <td className="px-3 py-1.5 text-right tabular-nums">
                          {r.byWarehouse[shown.code].toLocaleString("th-TH")} {r.product.unit}
                        </td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{money(r.avgCost)}</td>
                        <td className="px-3 py-1.5 text-right tabular-nums">{money(r.byWarehouse[shown.code] * r.avgCost)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <p className="text-right font-semibold">มูลค่ารวม {money(valueIn(shown.code))} บาท</p>
          </div>
        )}
      </FormModal>
    </div>
  );
}

function Overview({ onOpenSection, act, open }: { onOpenSection?: (i: number) => void; act: (a: "transfer" | "adjust" | "product") => void; open: (no: string) => void }) {
  useData();
  const balance = stockBalance();
  const value = balance.reduce((n, r) => n + r.value, 0);
  const low = lowStock();
  const month = TODAY.slice(0, 7);
  const moves = stockMoves()
    .filter((m) => m.kind !== "ยอดยกมา")
    .sort((a, b) => b.date.localeCompare(a.date));
  const go = (tab: string) => onOpenSection?.(TABS.indexOf(tab));
  return (
    <div className="space-y-4">
      <PageHead
        title="สินค้าและสต๊อก"
        meta={`ภาพรวม ณ ${thaiDate(TODAY)} · ${PRODUCTS.filter((p) => p.active !== false).length} สินค้าและบริการ · ${WAREHOUSES.length} คลัง`}
        right={
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon={<ArrowLeftRight size={14} />} onClick={() => act("transfer")}>
              โอนสินค้า
            </Button>
            <Button variant="secondary" icon={<ClipboardCheck size={14} />} onClick={() => act("adjust")}>
              ปรับยอดสต๊อก
            </Button>
            <Button icon={<Plus size={14} />} onClick={() => act("product")}>
              เพิ่มสินค้า
            </Button>
          </div>
        }
      />
      <StatStrip
        title="ตัวเลขสำคัญ"
        icon={<Boxes size={15} />}
        cells={[
          { icon: <Package size={15} />, label: "มูลค่าสต๊อก", value: money(value), sub: "ตามต้นทุนเฉลี่ย" },
          { icon: <Boxes size={15} />, label: "สินค้านับสต็อก", value: String(balance.length), sub: `${balance.filter((r) => r.total > 0).length} รายการมีของ` },
          { icon: <AlertTriangle size={15} />, label: "สินค้าใกล้หมด", value: String(low.length), sub: "เท่ากับหรือต่ำกว่าขั้นต่ำ", tone: low.length ? "bad" : undefined },
          { icon: <ArrowLeftRight size={15} />, label: "ความเคลื่อนไหวเดือนนี้", value: String(moves.filter((m) => m.date.startsWith(month)).length), sub: "รายการเข้าออก" },
        ]}
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="มูลค่าสต๊อกแยกคลัง" subtitle="ต้นทุนเฉลี่ย × คงเหลือ" className="lg:col-span-2">
          <div className="p-4">
            <Donut segments={WAREHOUSES.map((w) => ({ label: w.name, value: valueIn(w.code), swatch: swatchFor(w.code) }))} format={(n) => money(n)} center={<WarehouseIcon size={18} className="text-slate-400" />} />
          </div>
        </Card>
        <Card title="สินค้าใกล้หมด" subtitle="กดเพื่อดูทั้งหมดและสั่งซื้อ">
          <div className="space-y-2 p-4">
            {low.length === 0 && <Note tone="ok">ไม่มีสินค้าใกล้หมด</Note>}
            {low.slice(0, 5).map((r) => (
              <button key={r.product.code} type="button" onClick={() => go("สินค้าใกล้หมด")} className="flex w-full items-center gap-3 rounded-lg border border-slate-200 px-3 py-2 text-left text-[13px] hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/50">
                <span className="flex-1 truncate">{r.product.name}</span>
                <span className="font-semibold tabular-nums text-rose-600">
                  {r.onHand.toLocaleString("th-TH")}/{r.product.minQty.toLocaleString("th-TH")}
                </span>
                <ArrowRight size={14} className="text-slate-400" />
              </button>
            ))}
          </div>
        </Card>
      </div>
      <Card title="ความเคลื่อนไหวล่าสุด" subtitle="ขาย รับเข้า รับคืน โอน และปรับยอด เป็นหน่วยหลัก">
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {moves.slice(0, 8).map((m, i) => (
            <button key={i} type="button" onClick={() => open(m.doc)} className="flex w-full items-center gap-3 px-4 py-2 text-left text-[13px] hover:bg-slate-50 dark:hover:bg-slate-800/50">
              <span className="w-24 tabular-nums text-slate-500">{thaiDate(m.date)}</span>
              <span className="w-40 font-medium tabular-nums">{m.doc}</span>
              <span className="w-20 text-slate-500">{m.kind}</span>
              <span className="flex-1 truncate">{productOf(m.product)?.name}</span>
              <span className="w-32 truncate text-slate-500">{warehouseOf(m.warehouse)?.name}</span>
              <span className={"w-24 text-right tabular-nums " + (m.qty < 0 ? "text-rose-600" : "text-emerald-600")}>
                {m.qty > 0 ? "+" : ""}
                {m.qty.toLocaleString("th-TH")} {productOf(m.product)?.unit}
              </span>
            </button>
          ))}
        </div>
      </Card>
    </div>
  );
}

export default function IvScreen({ section, onOpenSection }: { section?: string; onOpenSection?: (index: number) => void }) {
  useData();
  const tab = section && TABS.includes(section) ? section : undefined;
  const desk = useDesk();
  const [dialog, setDialog] = useState<"transfer" | "adjust" | "product" | null>(null);
  const [card, setCard] = useState<string | null>(null);
  const done = (no: string) => {
    setDialog(null);
    desk.open({ kind: "view", no });
  };
  const doors = (
    <div hidden data-fitt-index>
      <button data-fitt-screen="ภาพรวมสินค้าและสต๊อก" />
      <button data-fitt-screen="โอนสินค้า" data-fitt-modal onClick={() => setDialog("transfer")} />
      <button data-fitt-screen="ปรับยอดสต๊อก" data-fitt-modal onClick={() => setDialog("adjust")} />
      <button data-fitt-screen="เพิ่มสินค้า" data-fitt-modal onClick={() => setDialog("product")} />
    </div>
  );
  const dialogs = (
    <>
      {dialog === "transfer" && <TransferForm onClose={() => setDialog(null)} onDone={done} />}
      {dialog === "adjust" && <AdjustForm onClose={() => setDialog(null)} onDone={done} />}
      {dialog === "product" && <ProductFormModal onClose={() => setDialog(null)} onSaved={() => setDialog(null)} />}
      <FormModal open={card !== null} size="xl" title="บัตรสต๊อก" onClose={() => setCard(null)}>
        {card && (
          <MovementsSection
            product={card}
            open={(a) => {
              setCard(null);
              desk.open(a);
            }}
          />
        )}
      </FormModal>
      {desk.panels}
      {doors}
    </>
  );
  if (!tab) {
    return (
      <>
        <Overview onOpenSection={onOpenSection} act={setDialog} open={(no) => desk.open({ kind: "view", no })} />
        {dialogs}
      </>
    );
  }
  const meta: Record<string, string> = {
    สินค้าและบริการ: "ทะเบียนสินค้าที่เอกสารขายและซื้อเลือกใช้ ราคา หน่วย จำนวนขั้นต่ำ และยอดยกมา",
    คลังสินค้า: "คลังที่เก็บสินค้า พร้อมสินค้าคงเหลือและมูลค่าในแต่ละคลัง",
    โอนสินค้า: "ย้ายสินค้าระหว่างคลัง ตัดคลังต้นทางและเพิ่มคลังปลายทาง",
    ปรับยอดสต๊อก: "ปรับยอดในระบบให้ตรงกับของจริงจากการตรวจนับ พร้อมเหตุผล",
    สินค้าใกล้หมด: "สินค้าที่คงเหลือเท่ากับหรือต่ำกว่าจำนวนขั้นต่ำ และสร้างใบสั่งซื้อเติมได้ทันที",
    ความเคลื่อนไหวสต๊อก: "บัตรสต๊อกรายสินค้า รับเข้า จ่ายออก และคงเหลือสะสม แยกคลังได้",
  };
  return (
    <div>
      <PageHead title={tab} meta={meta[tab]} />
      {tab === "สินค้าและบริการ" && <ProductsSection open={desk.open} onCard={setCard} />}
      {tab === "คลังสินค้า" && <WarehousesSection />}
      {tab === "โอนสินค้า" && <StockDocs kind="TR" open={desk.open} onNew={() => setDialog("transfer")} />}
      {tab === "ปรับยอดสต๊อก" && <StockDocs kind="ADJ" open={desk.open} onNew={() => setDialog("adjust")} />}
      {tab === "สินค้าใกล้หมด" && <LowStockSection open={desk.open} />}
      {tab === "ความเคลื่อนไหวสต๊อก" && <MovementsSection open={desk.open} />}
      {dialogs}
    </div>
  );
}
