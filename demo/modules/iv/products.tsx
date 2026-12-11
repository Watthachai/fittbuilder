import { useState } from "react";
import { Download, FileUp, Plus, Trash2 } from "lucide-react";
import { Badge, Button, FIELD, Note, Segmented } from "../ui";
import { DataTable, Field, FormModal, downloadCsv, money, notify, useData } from "../kit";
import type { Column } from "../kit";
import { DOCS, KIND_LABEL, PRODUCTS, PRODUCT_TYPES, TODAY, WAREHOUSES, avgCost, createProduct, onHand, productErrors, productOf, thaiDate, updateProduct, warehouseOf } from "../sl/data";
import type { Product, ProductType } from "../sl/data";
import { ActionMenu, Num, Pick, Txt, has } from "../sl/docs";
import type { Open } from "../sl/docs";
import { ImportWizard } from "../sl/importer";
import { PRODUCT_FIELDS, importProducts, nextProductCode, previewProducts } from "./data";

/** แบบฟอร์มนำเข้าสินค้า: หัวตารางตามช่องข้อมูล และตัวอย่างสามแถว */
const PRODUCT_SAMPLE: string[][] = [
  PRODUCT_FIELDS.map((f) => f.label),
  ["", "สายไฟ VCT 2x1.5 ตัวอย่าง", "นับสต็อก", "อุปกรณ์ไฟฟ้า", "ม้วน", "1,450", "1,100", "", "5", "20", "1,080", "ม้วนละ 100 เมตร"],
  ["", "ถุงมือผ้าตัวอย่าง", "ไม่นับสต็อก", "วัสดุสิ้นเปลือง", "โหล", "120", "85", "", "", "", "", ""],
  ["", "ค่าบริการตรวจเช็กระบบไฟ", "บริการ", "บริการ", "ครั้ง", "2,500", "", "", "", "", "", ""],
];

/**
 * สินค้าและบริการ — ทะเบียนสินค้าที่ทุกเอกสารซื้อขายเลือกใช้: ประเภท (นับสต็อก ไม่นับสต็อก บริการ)
 * หน่วยหลักและหน่วยเพิ่ม ราคาขาย ราคาซื้อ จำนวนขั้นต่ำ และยอดยกมาแต่ละคลัง
 */

const blank = (type: ProductType): Product => ({
  code: nextProductCode(type),
  name: "",
  type,
  category: "",
  unit: "",
  units: [],
  barcode: "",
  salePrice: 0,
  buyPrice: 0,
  minQty: 0,
  opening: [],
  description: "",
  active: true,
});

const usedIn = (code: string) => DOCS.filter((d) => d.lines.some((l) => l.product === code));

export function ProductFormModal({ code, onClose, onSaved }: { code?: string; onClose: () => void; onSaved: (code: string) => void }) {
  const was = code ? productOf(code) : undefined;
  const [p, setP] = useState<Product>(was ? { ...was, units: was.units.map((u) => ({ ...u })), opening: was.opening.map((o) => ({ ...o })) } : blank("นับสต็อก"));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (patch: Partial<Product>) => setP((x) => ({ ...x, ...patch }));
  // ยอดยกมาแก้ได้จนกว่าจะมีเอกสารใช้สินค้านี้ — หลังจากนั้นปรับด้วยใบปรับยอดสต๊อก
  const openingLocked = was ? usedIn(was.code).length > 0 : false;
  const categories = [...new Set(PRODUCTS.map((x) => x.category).filter(Boolean))];
  const save = () => {
    const e = productErrors(p, was?.code);
    setErrors(e);
    if (has(e)) return;
    try {
      const saved = was ? updateProduct(was.code, p) : createProduct(p);
      notify(was ? `บันทึก ${saved.code} แล้ว` : `เพิ่มสินค้า ${saved.code} ${saved.name} แล้ว`);
      onSaved(saved.code);
    } catch (err) {
      setErrors({ code: err instanceof Error ? err.message : "บันทึกไม่สำเร็จ" });
    }
  };
  return (
    <FormModal open size="lg" title={was ? `แก้ไขสินค้า ${was.code}` : "เพิ่มสินค้าหรือบริการ"} subtitle="สินค้าที่นับสต็อกตัดและเพิ่มตามเอกสารขาย รับเข้า โอน และปรับยอด" onClose={onClose}>
      <div className="space-y-4">
        <Field label="ประเภท" error={errors.type}>
          <Segmented
            options={PRODUCT_TYPES}
            value={p.type}
            onChange={(v) => {
              const type = v as ProductType;
              set({ type, code: was ? p.code : nextProductCode(type), opening: type === "นับสต็อก" ? p.opening : [], minQty: type === "นับสต็อก" ? p.minQty : 0 });
            }}
          />
        </Field>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="รหัสสินค้า" error={errors.code}>
            <Txt value={p.code} onChange={(v) => set({ code: v })} error={!!errors.code} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="ชื่อสินค้า" error={errors.name}>
              <Txt value={p.name} onChange={(v) => set({ name: v })} error={!!errors.name} placeholder="ชื่อที่พิมพ์ลงเอกสาร" />
            </Field>
          </div>
          <Field label="หมวดหมู่">
            <input className={FIELD + " w-full"} list="iv-categories" value={p.category} onChange={(e) => set({ category: e.target.value })} placeholder="เช่น วัสดุสิ้นเปลือง" />
            <datalist id="iv-categories">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
          <Field label="หน่วยหลัก" error={errors.unit} hint={p.type === "นับสต็อก" ? "สต๊อกนับเป็นหน่วยนี้" : undefined}>
            <Txt value={p.unit} onChange={(v) => set({ unit: v })} error={!!errors.unit} placeholder="เช่น ชิ้น" />
          </Field>
          <Field label="บาร์โค้ด">
            <Txt value={p.barcode} onChange={(v) => set({ barcode: v })} placeholder="ไม่บังคับ" />
          </Field>
          <Field label="ราคาขาย (บาท)" error={errors.salePrice}>
            <Num value={p.salePrice} onChange={(v) => set({ salePrice: v })} min={0} />
          </Field>
          <Field label="ราคาซื้อ (บาท)">
            <Num value={p.buyPrice} onChange={(v) => set({ buyPrice: v })} min={0} />
          </Field>
          {p.type === "นับสต็อก" && (
            <Field label="จำนวนขั้นต่ำ" hint="ต่ำกว่านี้ขึ้นในสินค้าใกล้หมด (0 = ไม่เตือน)">
              <Num value={p.minQty} onChange={(v) => set({ minQty: v })} min={0} step="1" />
            </Field>
          )}
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <p className="text-[12.5px] font-medium text-slate-600 dark:text-slate-300">หน่วยเพิ่มเติม</p>
            <Button variant="ghost" icon={<Plus size={14} />} onClick={() => set({ units: [...p.units, { unit: "", factor: 2 }] })}>
              เพิ่มหน่วย
            </Button>
          </div>
          {p.units.length === 0 && <p className="text-[12px] text-slate-400">ขายเป็นหน่วยหลักอย่างเดียว เช่น เพิ่ม “กล่อง = 10 {p.unit || "ชิ้น"}” เพื่อขายยกกล่อง</p>}
          <div className="space-y-2">
            {p.units.map((u, i) => (
              <div key={i} className="grid grid-cols-[1fr_auto_1fr_auto] items-center gap-2 text-[13px]">
                <Txt value={u.unit} onChange={(v) => set({ units: p.units.map((x, j) => (j === i ? { ...x, unit: v } : x)) })} placeholder="ชื่อหน่วย เช่น กล่อง" />
                <span className="text-slate-500">=</span>
                <Num value={u.factor} onChange={(v) => set({ units: p.units.map((x, j) => (j === i ? { ...x, factor: v } : x)) })} min={2} step="1" />
                <button type="button" aria-label="ลบหน่วย" className="text-slate-400 hover:text-rose-500" onClick={() => set({ units: p.units.filter((_, j) => j !== i) })}>
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
          {errors.units && <p className="mt-1 text-[12px] text-rose-600">{errors.units}</p>}
        </div>

        {p.type === "นับสต็อก" && (
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <p className="text-[12.5px] font-medium text-slate-600 dark:text-slate-300">ยอดยกมา</p>
              {!openingLocked && (
                <Button
                  variant="ghost"
                  icon={<Plus size={14} />}
                  disabled={p.opening.length >= WAREHOUSES.length}
                  onClick={() => set({ opening: [...p.opening, { warehouse: WAREHOUSES.find((w) => !p.opening.some((o) => o.warehouse === w.code))!.code, qty: 0, cost: p.buyPrice }] })}
                >
                  เพิ่มคลัง
                </Button>
              )}
            </div>
            {openingLocked ? (
              <Note tone="info">
                มีเอกสารใช้สินค้านี้แล้ว ยอดยกมา {p.opening.map((o) => `${warehouseOf(o.warehouse)?.name} ${o.qty.toLocaleString("th-TH")} ${p.unit} @ ${money(o.cost)}`).join(" · ") || "ไม่มี"} — ปรับจำนวนด้วยใบปรับยอดสต๊อก
              </Note>
            ) : (
              <div className="space-y-2">
                {p.opening.length === 0 && <p className="text-[12px] text-slate-400">ยังไม่มีของในคลัง รับเข้าด้วยใบรับสินค้าได้ภายหลัง</p>}
                {p.opening.map((o, i) => (
                  <div key={i} className="grid grid-cols-[1.4fr_1fr_1fr_auto] items-center gap-2">
                    <Pick value={o.warehouse} onChange={(v) => set({ opening: p.opening.map((x, j) => (j === i ? { ...x, warehouse: v } : x)) })} options={WAREHOUSES.map((w) => ({ value: w.code, label: w.name }))} />
                    <Num value={o.qty} onChange={(v) => set({ opening: p.opening.map((x, j) => (j === i ? { ...x, qty: v } : x)) })} min={0} />
                    <Num value={o.cost} onChange={(v) => set({ opening: p.opening.map((x, j) => (j === i ? { ...x, cost: v } : x)) })} min={0} />
                    <button type="button" aria-label="ลบยอดยกมา" className="text-slate-400 hover:text-rose-500" onClick={() => set({ opening: p.opening.filter((_, j) => j !== i) })}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
                {p.opening.length > 0 && <p className="text-[11.5px] text-slate-400">คลัง · จำนวน ({p.unit || "หน่วยหลัก"}) · ต้นทุนต่อหน่วย</p>}
              </div>
            )}
            {errors.opening && <p className="mt-1 text-[12px] text-rose-600">{errors.opening}</p>}
          </div>
        )}

        <Field label="รายละเอียด">
          <textarea className={FIELD + " w-full"} rows={2} value={p.description} onChange={(e) => set({ description: e.target.value })} placeholder="ไม่บังคับ" />
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button onClick={save}>{was ? "บันทึกการแก้ไข" : "เพิ่มสินค้า"}</Button>
        </div>
      </div>
    </FormModal>
  );
}

function ProductRecord({ code, open, onEdit, onCard }: { code: string; open: Open; onEdit: () => void; onCard: () => void }) {
  useData();
  const p = productOf(code)!;
  const docs = usedIn(code).sort((a, b) => b.date.localeCompare(a.date));
  return (
    <div className="space-y-3 text-[13px]">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={p.type === "นับสต็อก" ? "info" : p.type === "บริการ" ? "accent" : "idle"}>{p.type}</Badge>
        {p.active === false && <Badge tone="idle">ปิดใช้งาน</Badge>}
        <div className="ml-auto flex gap-2">
          {p.type === "นับสต็อก" && (
            <Button variant="secondary" onClick={onCard}>
              ดูบัตรสต๊อก
            </Button>
          )}
          <Button variant="secondary" onClick={onEdit}>
            แก้ไข
          </Button>
        </div>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <dt className="text-slate-500">หมวดหมู่</dt>
          <dd>{p.category || "—"}</dd>
          <dt className="text-slate-500">หน่วย</dt>
          <dd>{[p.unit, ...p.units.map((u) => `${u.unit} = ${u.factor} ${p.unit}`)].join(" · ")}</dd>
          <dt className="text-slate-500">บาร์โค้ด</dt>
          <dd className="tabular-nums">{p.barcode || "—"}</dd>
          <dt className="text-slate-500">ราคาขาย</dt>
          <dd className="tabular-nums">{money(p.salePrice)}</dd>
          <dt className="text-slate-500">ราคาซื้อ</dt>
          <dd className="tabular-nums">{money(p.buyPrice)}</dd>
        </dl>
        {p.type === "นับสต็อก" ? (
          <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
            {WAREHOUSES.map((w) => (
              <div key={w.code} className="contents">
                <dt className="text-slate-500">{w.name}</dt>
                <dd className="text-right tabular-nums">
                  {onHand(code, w.code).toLocaleString("th-TH")} {p.unit}
                </dd>
              </div>
            ))}
            <dt className="font-semibold">คงเหลือรวม</dt>
            <dd className="text-right font-semibold tabular-nums">
              {onHand(code).toLocaleString("th-TH")} {p.unit}
            </dd>
            <dt className="text-slate-500">ต้นทุนเฉลี่ย</dt>
            <dd className="text-right tabular-nums">{money(avgCost(code))}</dd>
            <dt className="text-slate-500">จำนวนขั้นต่ำ</dt>
            <dd className="text-right tabular-nums">{p.minQty ? p.minQty.toLocaleString("th-TH") : "ไม่เตือน"}</dd>
          </dl>
        ) : (
          <Note tone="info">{p.type === "บริการ" ? "บริการไม่มีสต๊อก" : "สินค้านี้ไม่นับสต็อก ขายได้ไม่จำกัดจำนวน"}</Note>
        )}
      </div>
      {p.description && <p className="text-slate-600 dark:text-slate-300">{p.description}</p>}
      <p className="text-[12px] text-slate-500">เอกสารที่ใช้สินค้านี้ ({docs.length})</p>
      <div className="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
        {docs.length === 0 && <p className="p-3 text-slate-500">ยังไม่มี</p>}
        {docs.slice(0, 30).map((d) => {
          const qty = d.lines.filter((l) => l.product === code).reduce((n, l) => n + l.qty, 0);
          const unit = d.lines.find((l) => l.product === code)?.unit;
          return (
            <button key={d.no} type="button" onClick={() => open({ kind: "view", no: d.no })} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50">
              <span className="w-24 tabular-nums text-slate-500">{thaiDate(d.date)}</span>
              <span className="w-40 font-medium tabular-nums">{d.no}</span>
              <span className="flex-1 text-slate-500">{KIND_LABEL[d.kind]}</span>
              <span className="tabular-nums">
                {qty.toLocaleString("th-TH")} {unit}
              </span>
              {d.status === "ยกเลิก" && <Badge tone="idle">ยกเลิก</Badge>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const SHOWN = ["ทั้งหมด", ...PRODUCT_TYPES, "ปิดใช้งาน"];

export function ProductsSection({ open, onCard }: { open: Open; onCard: (code: string) => void }) {
  useData();
  const [tab, setTab] = useState("ทั้งหมด");
  const [q, setQ] = useState("");
  const [form, setForm] = useState<{ code?: string } | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const live = (p: Product) => p.active !== false;
  const inTab = (p: Product, t: string) => (t === "ทั้งหมด" ? live(p) : t === "ปิดใช้งาน" ? !live(p) : live(p) && p.type === t);
  const needle = q.trim().toLowerCase();
  const rows = PRODUCTS.filter((p) => inTab(p, tab)).filter((p) => !needle || [p.code, p.name, p.category, p.barcode].some((x) => x.toLowerCase().includes(needle)));
  const setActive = (p: Product, active: boolean) => {
    updateProduct(p.code, { ...p, active });
    notify(active ? `เปิดใช้งาน ${p.code} แล้ว` : `ปิดใช้งาน ${p.code} แล้ว — ไม่แสดงในรายการให้เลือกในเอกสารใหม่`, active ? "ok" : "warn");
  };
  const columns: Column<Product>[] = [
    { key: "code", header: "รหัสสินค้า", cell: (p) => <span className="tabular-nums text-slate-500">{p.code}</span>, sort: (a, b) => a.code.localeCompare(b.code) },
    { key: "name", header: "ชื่อสินค้า", cell: (p) => <span className="font-medium">{p.name}</span>, sort: (a, b) => a.name.localeCompare(b.name) },
    { key: "type", header: "ประเภท", cell: (p) => <Badge tone={p.type === "นับสต็อก" ? "info" : p.type === "บริการ" ? "accent" : "idle"}>{p.type}</Badge> },
    { key: "cat", header: "หมวดหมู่", cell: (p) => p.category || "—" },
    { key: "sale", header: "ราคาขาย", align: "right", cell: (p) => <span className="tabular-nums">{money(p.salePrice)}</span>, sort: (a, b) => a.salePrice - b.salePrice },
    { key: "buy", header: "ราคาซื้อ", align: "right", cell: (p) => <span className="tabular-nums">{money(p.buyPrice)}</span> },
    {
      key: "stock",
      header: "คงเหลือ",
      align: "right",
      cell: (p) =>
        p.type === "นับสต็อก" ? (
          <span className={"tabular-nums " + (p.minQty && onHand(p.code) < p.minQty ? "font-semibold text-rose-600" : "")}>
            {onHand(p.code).toLocaleString("th-TH")} {p.unit}
          </span>
        ) : (
          <span className="text-slate-400">—</span>
        ),
      sort: (a, b) => onHand(a.code) - onHand(b.code),
    },
  ];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented options={SHOWN} value={tab} onChange={setTab} counts={Object.fromEntries(SHOWN.map((t) => [t, PRODUCTS.filter((p) => inTab(p, t)).length]))} />
        <input className={FIELD + " ml-auto w-full max-w-64"} placeholder="ค้นหารหัส ชื่อ หมวด บาร์โค้ด" value={q} onChange={(e) => setQ(e.target.value)} />
        <Button
          variant="secondary"
          icon={<Download size={14} />}
          onClick={() =>
            downloadCsv(
              `สินค้าและบริการ-${TODAY}.csv`,
              ["รหัสสินค้า", "ชื่อสินค้า", "ประเภท", "หมวดหมู่", "หน่วยหลัก", "บาร์โค้ด", "ราคาขาย", "ราคาซื้อ", "จำนวนขั้นต่ำ", "คงเหลือ", "ต้นทุนเฉลี่ย"],
              rows.map((p) => [p.code, p.name, p.type, p.category, p.unit, p.barcode, p.salePrice, p.buyPrice, p.minQty, p.type === "นับสต็อก" ? onHand(p.code) : "", p.type === "นับสต็อก" ? avgCost(p.code) : ""]),
            )
          }
        >
          ส่งออก Excel
        </Button>
        <Button variant="secondary" icon={<FileUp size={14} />} onClick={() => setImporting(true)}>
          นำเข้ารายการสินค้า
        </Button>
        <Button icon={<Plus size={14} />} onClick={() => setForm({})}>
          เพิ่มสินค้า
        </Button>
      </div>
      {importing && (
        <ImportWizard<Product>
          title="นำเข้ารายการสินค้าจาก Excel"
          fields={PRODUCT_FIELDS}
          template="แบบฟอร์มนำเข้าสินค้า.csv"
          sample={PRODUCT_SAMPLE}
          preview={previewProducts}
          columns={[
            { label: "รหัส", cell: (p) => p.code },
            { label: "ชื่อสินค้า", cell: (p) => p.name },
            { label: "ประเภท", cell: (p) => p.type },
            { label: "หน่วย", cell: (p) => p.unit },
            { label: "ราคาขาย", cell: (p) => money(p.salePrice) },
            { label: "ยอดยกมา", cell: (p) => (p.opening[0] ? `${p.opening[0].qty} ${p.unit}` : "—") },
          ]}
          onImport={importProducts}
          onClose={() => setImporting(false)}
        />
      )}
      <DataTable
        rows={rows}
        columns={columns}
        getId={(p) => p.code}
        onOpen={(p) => setViewing(p.code)}
        trailing={(p) => (
          <ActionMenu
            steps={[
              { label: "ดูรายละเอียด", run: () => setViewing(p.code) },
              { label: "แก้ไข", run: () => setForm({ code: p.code }) },
              ...(p.type === "นับสต็อก" ? [{ label: "ดูบัตรสต๊อก", run: () => onCard(p.code) }] : []),
              live(p) ? { label: "ปิดใช้งาน", run: () => setActive(p, false), danger: true } : { label: "เปิดใช้งาน", run: () => setActive(p, true) },
            ]}
          />
        )}
        empty="ไม่พบสินค้าที่ตรงกับเงื่อนไข"
      />
      {form && (
        <ProductFormModal
          code={form.code}
          onClose={() => setForm(null)}
          onSaved={(c) => {
            setForm(null);
            setViewing(c);
          }}
        />
      )}
      <FormModal open={viewing !== null} size="lg" title={viewing ? `${viewing} ${productOf(viewing)?.name ?? ""}` : ""} onClose={() => setViewing(null)}>
        {viewing && (
          <ProductRecord
            code={viewing}
            open={(a) => {
              setViewing(null);
              open(a);
            }}
            onEdit={() => {
              setForm({ code: viewing });
              setViewing(null);
            }}
            onCard={() => {
              const c = viewing;
              setViewing(null);
              onCard(c);
            }}
          />
        )}
      </FormModal>
    </div>
  );
}
