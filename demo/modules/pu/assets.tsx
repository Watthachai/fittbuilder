import { useState } from "react";
import { CalendarCheck, FolderCog, Plus } from "lucide-react";
import { Badge, Button, Note, Segmented } from "../ui";
import { ConfirmDialog, DataTable, Field, FormModal, money, notify, useData } from "../kit";
import type { Column } from "../kit";
import { DOCS, TODAY, categoryGroup, docTotals, thaiDate } from "../sl/data";
import { ActionMenu, Num, Pick, Txt } from "../sl/docs";
import type { Open } from "../sl/docs";
import {
  ASSETS, ASSET_CATEGORIES, DEPRECIATION_RUNS, accumulated, bookValue, depreciationFor, disposeAsset, monthlyDepreciation,
  nextDepreciationMonth, postDepreciation, registerAsset, setAssetStatus,
} from "./data";
import type { Asset } from "./data";
import { CategoriesModal } from "./categories";

/**
 * ทะเบียนสินทรัพย์ — สินทรัพย์ที่ซื้อมาใช้งาน ราคาทุน ค่าเสื่อมราคาสะสม และมูลค่าตามบัญชี
 * บันทึกค่าเสื่อมราคาเดือนละครั้ง ขึ้นทะเบียนจากเอกสารค่าใช้จ่ายหมวดสินทรัพย์ได้ทันที
 */

const lineKey = (doc: string, i: number) => `${doc}#${i}`;

function AssetForm({ from, onClose }: { from?: { doc: string; name: string; cost: number; date: string }; onClose: () => void }) {
  const [name, setName] = useState(from?.name ?? "");
  const [category, setCategory] = useState(ASSET_CATEGORIES[0].name);
  const [acquired, setAcquired] = useState(from?.date ?? TODAY);
  const [cost, setCost] = useState(from?.cost ?? 0);
  const [salvage, setSalvage] = useState(1);
  const [problem, setProblem] = useState("");
  const cat = ASSET_CATEGORIES.find((c) => c.name === category);
  const life = cat?.lifeYears ?? 0;
  return (
    <FormModal open title={from ? `ขึ้นทะเบียนสินทรัพย์จาก ${from.doc}` : "เพิ่มสินทรัพย์"} subtitle="คิดค่าเสื่อมราคาแบบเส้นตรงตามอายุการใช้งานของหมวด" onClose={onClose}>
      <div className="space-y-3">
        <Field label="ชื่อสินทรัพย์">
          <Txt value={name} onChange={setName} placeholder="เช่น คอมพิวเตอร์ฝ่ายบัญชี" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="หมวดหมู่สินทรัพย์" hint={cat?.depreciate ? `อายุการใช้งาน ${life} ปี` : "หมวดนี้ไม่คิดค่าเสื่อมราคา"}>
            <Pick value={category} onChange={setCategory} options={ASSET_CATEGORIES.map((c) => ({ value: c.name, label: c.name }))} />
          </Field>
          <Field label="วันที่เริ่มใช้งาน">
            <Txt type="date" value={acquired} onChange={setAcquired} />
          </Field>
          <Field label="ราคาทุน (บาท)">
            <Num value={cost} onChange={setCost} min={0} />
          </Field>
          <Field label="มูลค่าซาก (บาท)" hint="นิยมตั้ง 1 บาท">
            <Num value={salvage} onChange={setSalvage} min={0} />
          </Field>
        </div>
        {cat?.depreciate && cost > salvage && <Note tone="info">ค่าเสื่อมราคาเดือนละ {money((cost - salvage) / (life * 12))} บาท</Note>}
        {problem && <Note tone="bad">{problem}</Note>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button
            onClick={() => {
              try {
                const a = registerAsset({ name, category, acquired, cost, salvage, source: from?.doc ?? "" });
                notify(`ขึ้นทะเบียน ${a.code} ${a.name} แล้ว`);
                onClose();
              } catch (e) {
                setProblem(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
              }
            }}
          >
            บันทึกสินทรัพย์
          </Button>
        </div>
      </div>
    </FormModal>
  );
}

function PostDialog({ onClose }: { onClose: () => void }) {
  const next = nextDepreciationMonth();
  const month = next <= TODAY.slice(0, 7) ? next : "";
  const [problem, setProblem] = useState("");
  const preview = ASSETS.filter((a) => a.status !== "พักการใช้งาน").map((a) => ({ a, amount: month ? depreciationFor(a, month) : 0 })).filter((x) => x.amount > 0);
  return (
    <FormModal open title="บันทึกค่าเสื่อมราคา" subtitle="เดือนละครั้ง ต่อจากเดือนล่าสุดที่บันทึก" onClose={onClose}>
      <div className="space-y-3">
        {month ? (
          <Note tone="info">เดือน {month} — บันทึกทีละเดือนต่อจากเดือนล่าสุดที่บันทึก</Note>
        ) : (
          <Note tone="ok">บันทึกค่าเสื่อมราคาครบถึงเดือนปัจจุบันแล้ว</Note>
        )}
        {preview.length > 0 && (
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 text-[13px] dark:divide-slate-800 dark:border-slate-700">
            {preview.map(({ a, amount }) => (
              <div key={a.code} className="flex justify-between px-3 py-2">
                <span>
                  {a.code} · {a.name}
                </span>
                <span className="tabular-nums">{money(amount)}</span>
              </div>
            ))}
            <div className="flex justify-between px-3 py-2 font-semibold">
              <span>รวม</span>
              <span className="tabular-nums">{money(preview.reduce((n, x) => n + x.amount, 0))}</span>
            </div>
          </div>
        )}
        {problem && <Note tone="bad">{problem}</Note>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button
            disabled={!month}
            onClick={() => {
              try {
                const run = postDepreciation(month);
                notify(`บันทึกค่าเสื่อมราคาเดือน ${month} ${run.lines.length} รายการแล้ว`);
                onClose();
              } catch (e) {
                setProblem(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
              }
            }}
          >
            บันทึกค่าเสื่อมราคา
          </Button>
        </div>
      </div>
    </FormModal>
  );
}

function AssetRecord({ a, open }: { a: Asset; open: Open }) {
  const runs = DEPRECIATION_RUNS.map((r) => ({ month: r.month, amount: r.lines.find((l) => l.asset === a.code)?.amount ?? 0 })).filter((x) => x.amount > 0);
  return (
    <div className="space-y-3 text-[13px]">
      <div className="grid gap-2 sm:grid-cols-2">
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <dt className="text-slate-500">หมวด</dt>
          <dd>{a.category}</dd>
          <dt className="text-slate-500">เริ่มใช้งาน</dt>
          <dd>{thaiDate(a.acquired)}</dd>
          <dt className="text-slate-500">สถานะ</dt>
          <dd>{a.status}</dd>
          {a.source && (
            <>
              <dt className="text-slate-500">ซื้อตาม</dt>
              <dd>
                <button type="button" className="text-sky-600 hover:underline" onClick={() => open({ kind: "view", no: a.source })}>
                  {a.source}
                </button>
              </dd>
            </>
          )}
          {a.disposedAt && (
            <>
              <dt className="text-slate-500">เลิกใช้</dt>
              <dd>
                {thaiDate(a.disposedAt)} · {a.disposeReason}
              </dd>
            </>
          )}
        </dl>
        <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <dt className="text-slate-500">ราคาทุน</dt>
          <dd className="text-right tabular-nums">{money(a.cost)}</dd>
          <dt className="text-slate-500">ค่าเสื่อมต่อเดือน</dt>
          <dd className="text-right tabular-nums">{money(monthlyDepreciation(a))}</dd>
          <dt className="text-slate-500">ค่าเสื่อมสะสมยกมา</dt>
          <dd className="text-right tabular-nums">{money(a.openingAccumulated)}</dd>
          <dt className="text-slate-500">ค่าเสื่อมสะสม</dt>
          <dd className="text-right tabular-nums">{money(accumulated(a.code))}</dd>
          <dt className="font-semibold">มูลค่าตามบัญชี</dt>
          <dd className="text-right font-semibold tabular-nums">{money(bookValue(a.code))}</dd>
        </dl>
      </div>
      <p className="text-[12px] text-slate-500">ค่าเสื่อมราคาที่บันทึกในระบบ</p>
      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
        {runs.length === 0 && <p className="p-3 text-slate-500">ยังไม่มี</p>}
        {runs.map((r) => (
          <div key={r.month} className="flex justify-between px-3 py-2">
            <span>{r.month}</span>
            <span className="tabular-nums">{money(r.amount)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AssetsSection({ open }: { open: Open }) {
  useData();
  const [tab, setTab] = useState("ทั้งหมด");
  const [form, setForm] = useState<{ from?: { doc: string; name: string; cost: number; date: string } } | null>(null);
  const [posting, setPosting] = useState(false);
  const [categories, setCategories] = useState(false);
  const [viewing, setViewing] = useState<Asset | null>(null);
  const [disposing, setDisposing] = useState<Asset | null>(null);
  const [reason, setReason] = useState("");
  const rows = ASSETS.filter((a) => tab === "ทั้งหมด" || a.status === tab);
  const registered = new Set(ASSETS.map((a) => `${a.source}|${a.name}`));
  const unregistered = DOCS.filter((d) => d.kind === "EXP" && d.status !== "ยกเลิก").flatMap((d) =>
    d.lines
      .map((l, i) => ({ d, l, i }))
      .filter(({ l }) => categoryGroup(l.category ?? "") === "สินทรัพย์" && !registered.has(`${d.no}|${l.name}`)),
  );
  const columns: Column<Asset>[] = [
    { key: "code", header: "รหัส", cell: (a) => <span className="tabular-nums text-slate-500">{a.code}</span> },
    { key: "name", header: "ชื่อสินทรัพย์", cell: (a) => <span className="font-medium">{a.name}</span>, sort: (x, y) => x.name.localeCompare(y.name) },
    { key: "cat", header: "หมวดหมู่", cell: (a) => a.category },
    { key: "date", header: "วันที่เริ่มใช้งาน", cell: (a) => thaiDate(a.acquired), sort: (x, y) => x.acquired.localeCompare(y.acquired) },
    { key: "cost", header: "ราคาซื้อ", align: "right", cell: (a) => <span className="tabular-nums">{money(a.cost)}</span>, sort: (x, y) => x.cost - y.cost },
    { key: "acc", header: "ค่าเสื่อมสะสม", align: "right", cell: (a) => <span className="tabular-nums">{money(accumulated(a.code))}</span> },
    { key: "book", header: "มูลค่าตามบัญชี", align: "right", cell: (a) => <span className="tabular-nums">{money(bookValue(a.code))}</span>, sort: (x, y) => bookValue(x.code) - bookValue(y.code) },
    { key: "status", header: "สถานะ", cell: (a) => <Badge tone={a.status === "ใช้งานอยู่" ? "ok" : a.status === "พักการใช้งาน" ? "warn" : "idle"} dot>{a.status}</Badge> },
  ];
  const total = (f: (a: Asset) => number) => rows.reduce((n, a) => n + f(a), 0);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <Segmented options={["ทั้งหมด", "ใช้งานอยู่", "พักการใช้งาน", "เลิกใช้แล้ว"]} value={tab} onChange={setTab} counts={{ ทั้งหมด: ASSETS.length, ใช้งานอยู่: ASSETS.filter((a) => a.status === "ใช้งานอยู่").length, พักการใช้งาน: ASSETS.filter((a) => a.status === "พักการใช้งาน").length, เลิกใช้แล้ว: ASSETS.filter((a) => a.status === "เลิกใช้แล้ว").length }} />
        <Button className="ml-auto" variant="secondary" icon={<FolderCog size={14} />} onClick={() => setCategories(true)}>
          หมวดหมู่สินทรัพย์
        </Button>
        <Button variant="secondary" icon={<CalendarCheck size={14} />} onClick={() => setPosting(true)}>
          บันทึกค่าเสื่อมราคา
        </Button>
        <Button icon={<Plus size={14} />} onClick={() => setForm({})}>
          เพิ่มสินทรัพย์
        </Button>
      </div>
      {categories && <CategoriesModal onClose={() => setCategories(false)} />}
      {unregistered.length > 0 && (
        <Note tone="warn">
          <span className="mr-2">ค่าใช้จ่ายหมวดสินทรัพย์ที่ยังไม่ขึ้นทะเบียน:</span>
          {unregistered.map(({ d, l, i }) => (
            <button
              key={lineKey(d.no, i)}
              type="button"
              className="mr-3 font-medium underline"
              onClick={() => setForm({ from: { doc: d.no, name: l.name, cost: Math.round(l.qty * l.price * (docTotals(d).vatBase / (docTotals(d).subtotal || 1)) * 100) / 100, date: d.date } })}
            >
              {d.no} {l.name}
            </button>
          ))}
        </Note>
      )}
      <DataTable
        rows={rows}
        columns={columns}
        getId={(a) => a.code}
        onOpen={setViewing}
        trailing={(a) => (
          <ActionMenu
            steps={[
              { label: "ดูรายละเอียด", run: () => setViewing(a) },
              ...(a.status === "ใช้งานอยู่" ? [{ label: "พักการใช้งาน", run: () => { setAssetStatus(a.code, "พักการใช้งาน"); notify(`พักการใช้งาน ${a.code} แล้ว`); } }] : []),
              ...(a.status === "พักการใช้งาน" ? [{ label: "กลับมาใช้งาน", run: () => { setAssetStatus(a.code, "ใช้งานอยู่"); notify(`${a.code} กลับมาใช้งานแล้ว`); } }] : []),
              ...(a.status !== "เลิกใช้แล้ว" ? [{ label: "เลิกใช้/จำหน่าย", run: () => { setReason(""); setDisposing(a); }, danger: true }] : []),
            ]}
          />
        )}
        empty="ไม่มีสินทรัพย์ในสถานะนี้"
      />
      <div className="flex justify-end gap-6 text-[13px]">
        <span>
          ราคาทุนรวม <span className="font-semibold tabular-nums">{money(total((a) => a.cost))}</span>
        </span>
        <span>
          มูลค่าตามบัญชีรวม <span className="font-semibold tabular-nums">{money(total((a) => bookValue(a.code)))}</span>
        </span>
      </div>
      {form && <AssetForm from={form.from} onClose={() => setForm(null)} />}
      {posting && <PostDialog onClose={() => setPosting(false)} />}
      <FormModal open={viewing !== null} size="lg" title={viewing ? `${viewing.code} ${viewing.name}` : ""} onClose={() => setViewing(null)}>
        {viewing && (
          <AssetRecord
            a={viewing}
            open={(x) => {
              setViewing(null);
              open(x);
            }}
          />
        )}
      </FormModal>
      {disposing && (
        <ConfirmDialog
          open
          title={`เลิกใช้ ${disposing.code} ${disposing.name}`}
          body={`หยุดคิดค่าเสื่อมราคาหลังวันนี้ มูลค่าตามบัญชีปัจจุบัน ${money(bookValue(disposing.code))} บาท`}
          fields={<Txt value={reason} onChange={setReason} placeholder="เหตุผล เช่น ชำรุด ขายต่อ" />}
          confirmLabel="เลิกใช้สินทรัพย์"
          disabled={!reason.trim()}
          onConfirm={() => {
            disposeAsset(disposing.code, TODAY, reason);
            notify(`เลิกใช้ ${disposing.code} แล้ว`, "warn");
            setDisposing(null);
          }}
          onCancel={() => setDisposing(null)}
        />
      )}
    </div>
  );
}
