import { useState } from "react";
import type { ReactNode } from "react";
import { ImagePlus, Plus, Save, Trash2 } from "lucide-react";
import { Button, Card, Note, Segmented } from "../ui";
import { Field, notify, useData } from "../kit";
import {
  COMPANY, DOCS, KIND_LABEL, NUMBER_FORMATS, PAPER_COLORS, TODAY, TRADE_SETTINGS, WAREHOUSES, tradeSettingsErrors, updateCompany,
  updateTradeSettings,
} from "./data";
import type { BankAccount, DocKind, LineMode, NumberFormat, PriceMode, TradeSettings } from "./data";
import { Area, DocPaper, Pick, Txt, has } from "./docs";

/**
 * ตั้งค่าเอกสาร — แยกเป็นหัวข้อเดียวกับที่ SME คุ้นจากโปรแกรมบัญชีออนไลน์:
 * ข้อมูลกิจการ ฟังก์ชันเอกสาร เลขรันเอกสาร รูปแบบเอกสาร โลโก้และตรายาง
 * ข้อมูลการรับชำระ หมายเหตุเอกสาร และตั้งค่าสินค้า ทุกหัวข้อบันทึกแล้วมีผลกับเอกสารใหม่
 * และกระดาษที่พิมพ์ทันที
 */

const SECTIONS = ["ข้อมูลกิจการ", "ฟังก์ชันเอกสาร", "เลขรันเอกสาร", "รูปแบบเอกสาร", "โลโก้และตรายาง", "ข้อมูลการรับชำระ", "หมายเหตุเอกสาร", "ตั้งค่าสินค้า"];
const ALL_KINDS: DocKind[] = ["QT", "BL", "IV", "RE", "CA", "CN", "DN", "PO", "RI", "EXP", "PAY", "TR", "ADJ"];
const REMARK_KINDS: DocKind[] = ["QT", "BL", "IV", "RE", "CA", "CN", "DN", "PO"];

function Toggle({ label, hint, value, onChange }: { label: string; hint: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 px-3.5 py-3 text-[13px] hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/50">
      <input type="checkbox" className="mt-0.5 size-4 accent-violet-600" checked={value} onChange={(e) => onChange(e.target.checked)} />
      <span className="min-w-0">
        <span className="block font-medium text-slate-800 dark:text-slate-100">{label}</span>
        <span className="block text-[12px] leading-relaxed text-slate-500">{hint}</span>
      </span>
    </label>
  );
}

function SaveBar({ onSave, problem }: { onSave: () => void; problem?: string }) {
  return (
    <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
      {problem && <span className="text-[12.5px] text-rose-600">{problem}</span>}
      <Button icon={<Save size={14} />} onClick={onSave}>
        บันทึกข้อมูล
      </Button>
    </div>
  );
}

/** ร่างของตั้งค่าในหัวข้อหนึ่ง: แก้บนสำเนา กดบันทึกแล้วจึงตรวจและใช้จริง */
function useDraft<K extends keyof TradeSettings>(keys: K[]) {
  const pick = () => Object.fromEntries(keys.map((k) => [k, structuredClone(TRADE_SETTINGS[k])])) as Pick<TradeSettings, K>;
  const [draft, setDraft] = useState(pick);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (patch: Partial<Pick<TradeSettings, K>>) => setDraft((d) => ({ ...d, ...patch }));
  const save = (what: string) => {
    const e = tradeSettingsErrors(draft);
    setErrors(e);
    if (has(e)) return;
    updateTradeSettings(draft);
    notify(`บันทึก${what}แล้ว`);
  };
  return { draft, set, errors, save };
}

function Company() {
  const [f, setF] = useState({ name: COMPANY.name, address: COMPANY.address, taxId: COMPANY.taxId, branch: COMPANY.branch, phone: COMPANY.phone });
  const [problem, setProblem] = useState("");
  const set = (patch: Partial<typeof f>) => setF((x) => ({ ...x, ...patch }));
  return (
    <div className="space-y-4 p-4">
      <p className="text-[12.5px] text-slate-500">พิมพ์บนหัวเอกสารทุกใบ ทั้งเอกสารขาย ซื้อ และสลิปเงินเดือน</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="ชื่อกิจการ">
          <Txt value={f.name} onChange={(v) => set({ name: v })} />
        </Field>
        <Field label="เลขประจำตัวผู้เสียภาษี">
          <Txt value={f.taxId} onChange={(v) => set({ taxId: v.replace(/\D/g, "").slice(0, 13) })} />
        </Field>
        <Field label="สำนักงานใหญ่หรือสาขา">
          <Txt value={f.branch} onChange={(v) => set({ branch: v })} placeholder="สำนักงานใหญ่" />
        </Field>
        <Field label="เบอร์สำนักงาน">
          <Txt value={f.phone} onChange={(v) => set({ phone: v })} />
        </Field>
      </div>
      <Field label="ที่อยู่">
        <Area value={f.address} onChange={(v) => set({ address: v })} rows={2} />
      </Field>
      <SaveBar
        problem={problem}
        onSave={() => {
          try {
            updateCompany(f);
            setProblem("");
            notify("บันทึกข้อมูลกิจการแล้ว");
          } catch (e) {
            setProblem((e as Error).message);
          }
        }}
      />
    </div>
  );
}

const LINE_PARTS: { key: keyof LineMode; label: string }[] = [
  { key: "vat", label: "ภาษีมูลค่าเพิ่ม" },
  { key: "discount", label: "ส่วนลด" },
  { key: "wht", label: "หัก ณ ที่จ่าย" },
];

function Functions() {
  const { draft, set, save } = useDraft(["priceMode", "showWarehouse", "mainWarehouse", "lineMode"]);
  const setPart = (side: "sales" | "purchase", key: keyof LineMode, byLine: boolean) =>
    set({ lineMode: { ...draft.lineMode, [side]: { ...draft.lineMode[side], [key]: byLine } } });
  return (
    <div className="space-y-3 p-4">
      <Field label="ราคาที่แสดงในเอกสาร" hint="เอกสารใหม่เริ่มด้วยราคาแบบนี้ เปลี่ยนในแต่ละใบได้">
        <Pick
          value={draft.priceMode}
          onChange={(v) => set({ priceMode: v as PriceMode })}
          options={[
            { value: "ไม่รวมภาษี", label: "ราคาไม่รวมภาษีมูลค่าเพิ่ม" },
            { value: "รวมภาษี", label: "ราคารวมภาษีมูลค่าเพิ่มแล้ว" },
          ]}
        />
      </Field>
      <div className="rounded-xl border border-slate-200 px-3.5 py-3 text-[13px] dark:border-slate-700">
        <p className="font-medium text-slate-800 dark:text-slate-100">ตั้งค่าภาษีมูลค่าเพิ่ม ส่วนลด และหัก ณ ที่จ่าย</p>
        <p className="mb-3 text-[12px] leading-relaxed text-slate-500">
          เลือก “แยกรายการ” เมื่อสินค้าแต่ละรายการคิดไม่เท่ากัน เช่น ใบเดียวมีสินค้ากับค่าติดตั้ง และลูกค้าหัก ณ ที่จ่าย 3% เฉพาะค่าติดตั้ง ใช้กับเอกสารที่สร้างหลังจากนี้
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          {(
            [
              ["sales", "เอกสารขาย"],
              ["purchase", "เอกสารซื้อและค่าใช้จ่าย"],
            ] as const
          ).map(([side, title]) => (
            <div key={side} className="space-y-2">
              <p className="text-[12.5px] font-medium text-slate-600 dark:text-slate-300">{title}</p>
              {LINE_PARTS.map((part) => (
                <div key={part.key} className="grid grid-cols-[120px_1fr] items-center gap-2">
                  <span className="text-slate-600 dark:text-slate-300">{part.label}</span>
                  <Pick
                    value={draft.lineMode[side][part.key] ? "แยกรายการ" : "ทั้งเอกสาร"}
                    onChange={(v) => setPart(side, part.key, v === "แยกรายการ")}
                    options={[
                      { value: "ทั้งเอกสาร", label: "คิดทั้งเอกสาร" },
                      { value: "แยกรายการ", label: "แยกรายการ" },
                    ]}
                  />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
      <Toggle
        label="แสดงคลังสินค้าบนเอกสาร"
        hint="เปิดอยู่: เลือกได้ว่าตัดหรือรับสินค้าเข้าคลังไหน ปิด: ตัดและรับที่คลังหลักเสมอ"
        value={draft.showWarehouse}
        onChange={(v) => set({ showWarehouse: v })}
      />
      <Toggle
        label={`ตั้ง “${WAREHOUSES[0].name}” เป็นคลังเริ่มต้นของเอกสารใหม่`}
        hint="ปิดแล้วต้องเลือกคลังเองทุกครั้งที่สร้างเอกสาร"
        value={draft.mainWarehouse}
        onChange={(v) => set({ mainWarehouse: v })}
      />
      <SaveBar onSave={() => save("ฟังก์ชันเอกสาร")} />
    </div>
  );
}

const exampleNo = (prefix: string, f: NumberFormat) => {
  const ymd = TODAY.replaceAll("-", "");
  return f === "วัน" ? `${prefix}${ymd}0001` : f === "เดือน" ? `${prefix}${ymd.slice(0, 6)}0001` : f === "ปี" ? `${prefix}${ymd.slice(0, 4)}000001` : `${prefix}000001`;
};

function Numbers() {
  const { draft, set, errors, save } = useDraft(["numberFormat", "prefixes"]);
  return (
    <div className="space-y-4 p-4">
      <div>
        <p className="mb-2 text-[12.5px] font-medium text-slate-600">รูปแบบการรันเลขเอกสาร</p>
        <div className="grid gap-2 sm:grid-cols-4">
          {NUMBER_FORMATS.map((n) => (
            <label key={n.value} className={`cursor-pointer rounded-xl border px-3 py-2.5 text-[13px] ${draft.numberFormat === n.value ? "border-violet-400 bg-violet-50 dark:bg-violet-950/30" : "border-slate-200 dark:border-slate-700"}`}>
              <input type="radio" className="mr-2 accent-violet-600" checked={draft.numberFormat === n.value} onChange={() => set({ numberFormat: n.value })} />
              {n.label}
              <span className="mt-0.5 block font-mono text-[11.5px] text-slate-500">{exampleNo("IV", n.value)}</span>
            </label>
          ))}
        </div>
        <p className="mt-2 text-[12px] text-slate-500">เลขรันเริ่มนับใหม่ทุกวัน ทุกเดือน หรือทุกปีตามรูปแบบ เลขต่อเนื่องไม่เริ่มใหม่ เอกสารที่ออกไปแล้วคงเลขเดิม</p>
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
        <table className="w-full min-w-[520px] text-[13px]">
          <thead className="bg-slate-50 text-[12px] text-slate-500 dark:bg-slate-800/60">
            <tr>
              <th className="px-3 py-2 text-left font-medium">เอกสาร</th>
              <th className="w-40 px-3 py-2 text-left font-medium">ตัวอักษรนำหน้า</th>
              <th className="px-3 py-2 text-left font-medium">เลขถัดไปจะเป็น</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {ALL_KINDS.map((k) => (
              <tr key={k}>
                <td className="px-3 py-1.5">{KIND_LABEL[k]}</td>
                <td className="px-3 py-1.5">
                  <Txt value={draft.prefixes[k]} onChange={(v) => set({ prefixes: { ...draft.prefixes, [k]: v.toUpperCase() } })} error={Boolean(errors[`prefix.${k}`])} />
                  {errors[`prefix.${k}`] && <p className="mt-1 text-[11.5px] text-rose-600">{errors[`prefix.${k}`]}</p>}
                </td>
                <td className="px-3 py-1.5 font-mono text-[12px] text-slate-500">{exampleNo(draft.prefixes[k].trim(), draft.numberFormat)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <SaveBar onSave={() => save("เลขรันเอกสาร")} problem={has(errors) ? "ตรวจตัวอักษรนำหน้าที่มีหมายเหตุสีแดง" : undefined} />
    </div>
  );
}

function Design() {
  useData();
  const { draft, set, errors, save } = useDraft(["titles", "color", "signLeft", "signRight"]);
  const sample = [...DOCS].reverse().find((d) => d.kind === "IV" && d.status !== "ยกเลิก");
  return (
    <div className="space-y-4 p-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="space-y-2">
          <p className="text-[12.5px] font-medium text-slate-600">ชื่อเอกสารบนหัวกระดาษ</p>
          <p className="text-[12px] text-slate-500">เช่น เปลี่ยนใบเสนอราคาเป็น “ใบส่งมอบบริการ” หรือใบแจ้งหนี้เป็น “ใบส่งสินค้า/ใบแจ้งหนี้/ใบกำกับภาษี”</p>
          {ALL_KINDS.map((k) => (
            <div key={k} className="grid grid-cols-[150px_1fr] items-center gap-2 text-[13px]">
              <span className="text-slate-500">{KIND_LABEL[k]}</span>
              <div>
                <Txt value={draft.titles[k]} onChange={(v) => set({ titles: { ...draft.titles, [k]: v } })} error={Boolean(errors[`title.${k}`])} />
                {errors[`title.${k}`] && <p className="mt-1 text-[11.5px] text-rose-600">{errors[`title.${k}`]}</p>}
              </div>
            </div>
          ))}
        </div>
        <div className="space-y-4">
          <div>
            <p className="mb-2 text-[12.5px] font-medium text-slate-600">สีเอกสาร</p>
            <div className="flex flex-wrap gap-2">
              {PAPER_COLORS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => set({ color: c.hex })}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-[12.5px] ${draft.color === c.hex ? "border-violet-400 ring-2 ring-violet-200" : "border-slate-200 dark:border-slate-700"}`}
                >
                  <span className="size-4 rounded-full" style={{ background: c.hex }} />
                  {c.name}
                </button>
              ))}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="ท้ายเอกสารด้านซ้าย" error={errors.signLeft}>
              <Txt value={draft.signLeft} onChange={(v) => set({ signLeft: v })} />
            </Field>
            <Field label="ท้ายเอกสารด้านขวา" error={errors.signRight}>
              <Txt value={draft.signRight} onChange={(v) => set({ signRight: v })} />
            </Field>
          </div>
          <Note tone="info">เอกสารซื้อใช้ช่องลงนามของฝั่งซื้อ (ผู้สั่งซื้อ ผู้รับของ/ผู้จ่ายเงิน) ด้านขวาตามที่ตั้งไว้ที่นี่</Note>
        </div>
      </div>
      <SaveBar onSave={() => save("รูปแบบเอกสาร")} />
      {sample && (
        <div>
          <p className="mb-2 text-[12.5px] font-medium text-slate-600">ตัวอย่างหลังบันทึก — {sample.no}</p>
          <DocPaper d={sample} copy="ต้นฉบับ" />
        </div>
      )}
    </div>
  );
}

const MAX_IMAGE = 3 * 1024 * 1024;

function ImagePick({ label, hint, value, onChange }: { label: string; hint: string; value: string; onChange: (v: string) => void }) {
  const [problem, setProblem] = useState("");
  return (
    <div className="space-y-2">
      <p className="text-[12.5px] font-medium text-slate-600">{label}</p>
      <div className="flex h-36 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/40">
        {value ? <img src={value} alt={label} className="max-h-full max-w-full object-contain" /> : <span className="text-[12px] text-slate-400">ยังไม่มีรูป</span>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2 text-[13px] font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
          <ImagePlus size={14} />
          เลือกรูป
          <input
            type="file"
            accept="image/png,image/jpeg"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (!file) return;
              if (!/^image\/(png|jpeg)$/.test(file.type)) return setProblem("ใช้ไฟล์ PNG หรือ JPG");
              if (file.size > MAX_IMAGE) return setProblem("ไฟล์ต้องไม่เกิน 3 MB");
              setProblem("");
              const reader = new FileReader();
              reader.onload = () => onChange(String(reader.result));
              reader.readAsDataURL(file);
            }}
          />
        </label>
        {value && (
          <Button variant="ghost" icon={<Trash2 size={14} />} onClick={() => onChange("")}>
            เอาออก
          </Button>
        )}
      </div>
      <p className="text-[11.5px] text-slate-500">{hint}</p>
      {problem && <p className="text-[12px] text-rose-600">{problem}</p>}
    </div>
  );
}

function LogoStamp() {
  const { draft, set, save } = useDraft(["logo", "stamp"]);
  return (
    <div className="space-y-4 p-4">
      <div className="grid gap-6 sm:grid-cols-2">
        <ImagePick label="โลโก้บริษัท" hint="แนะนำ 1400 × 300 px ไม่เกิน 3 MB พิมพ์มุมซ้ายบนของเอกสาร" value={draft.logo} onChange={(v) => set({ logo: v })} />
        <ImagePick label="ตรายางอิเล็กทรอนิกส์" hint="แนะนำ 500 × 300 px พื้นหลังโปร่งใส พิมพ์เหนือช่องลงนามด้านขวา" value={draft.stamp} onChange={(v) => set({ stamp: v })} />
      </div>
      <SaveBar onSave={() => save("โลโก้และตรายาง")} />
    </div>
  );
}

function PaymentDetail() {
  const { draft, set, errors, save } = useDraft(["cashNote", "transferNote", "chequeNote", "banks"]);
  const setBank = (i: number, patch: Partial<BankAccount>) => set({ banks: draft.banks.map((b, j) => (j === i ? { ...b, ...patch } : patch.online ? { ...b, online: false } : b)) });
  return (
    <div className="space-y-4 p-4">
      <p className="text-[12.5px] text-slate-500">พิมพ์ท้ายใบเสนอราคา ใบวางบิล และใบแจ้งหนี้ ให้ลูกค้ารู้ว่าจ่ายทางไหนได้ บัญชีธนาคารที่นี่เป็นบัญชีที่เลือกได้ตอนรับและจ่ายเงิน</p>
      <Field label="เงินสด" hint="ไม่เกิน 8 บรรทัด">
        <Area value={draft.cashNote} onChange={(v) => set({ cashNote: v })} rows={2} />
      </Field>
      <Field label="โอนเงิน/รับชำระเงินออนไลน์">
        <Area value={draft.transferNote} onChange={(v) => set({ transferNote: v })} rows={2} />
      </Field>
      <div className="space-y-2">
        {draft.banks.map((b, i) => (
          <div key={i} className="grid gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-[1fr_1fr_1fr_1.4fr_auto] dark:border-slate-700">
            <Field label="ธนาคาร" error={errors[`bank.${i}`]}>
              <Txt value={b.bank} onChange={(v) => setBank(i, { bank: v })} placeholder="กสิกรไทย" />
            </Field>
            <Field label="เลขที่บัญชี">
              <Txt value={b.number} onChange={(v) => setBank(i, { number: v })} placeholder="123-4-56789-0" />
            </Field>
            <Field label="สาขา">
              <Txt value={b.branch} onChange={(v) => setBank(i, { branch: v })} />
            </Field>
            <Field label="ชื่อบัญชี">
              <Txt value={b.name} onChange={(v) => setBank(i, { name: v })} />
            </Field>
            <div className="flex items-end gap-2 pb-1">
              <label className="flex items-center gap-1.5 text-[12px] text-slate-600">
                <input type="radio" className="accent-violet-600" checked={b.online} onChange={() => setBank(i, { online: true })} />
                รับชำระออนไลน์
              </label>
              <Button variant="ghost" icon={<Trash2 size={14} />} onClick={() => set({ banks: draft.banks.filter((_, j) => j !== i) })}>
                ลบ
              </Button>
            </div>
          </div>
        ))}
        <Button variant="secondary" icon={<Plus size={14} />} onClick={() => set({ banks: [...draft.banks, { bank: "", number: "", branch: "", name: COMPANY.name, online: draft.banks.length === 0 }] })}>
          เพิ่มบัญชีธนาคาร
        </Button>
      </div>
      <Field label="เช็ค">
        <Area value={draft.chequeNote} onChange={(v) => set({ chequeNote: v })} rows={2} />
      </Field>
      <SaveBar onSave={() => save("ข้อมูลการรับชำระ")} problem={has(errors) ? "ใส่ธนาคารและเลขที่บัญชีให้ครบทุกบัญชี" : undefined} />
    </div>
  );
}

function Remarks() {
  const { draft, set, save } = useDraft(["remarks"]);
  const kinds = REMARK_KINDS.filter((k) => draft.remarks[k] !== undefined);
  const free = REMARK_KINDS.filter((k) => draft.remarks[k] === undefined);
  return (
    <div className="space-y-3 p-4">
      <p className="text-[12.5px] text-slate-500">หมายเหตุที่เอกสารใหม่แต่ละประเภทเริ่มด้วย แก้ในแต่ละใบได้ เช่น เงื่อนไขการรับประกันหรือระยะเวลายืนราคา</p>
      {kinds.length === 0 && <p className="text-[13px] text-slate-400">ยังไม่มีหมายเหตุ</p>}
      {kinds.map((k) => (
        <div key={k} className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-[13px] font-medium">{KIND_LABEL[k]}</span>
            <Button
              variant="ghost"
              icon={<Trash2 size={14} />}
              onClick={() => {
                const next = { ...draft.remarks };
                delete next[k];
                set({ remarks: next });
              }}
            >
              ลบหมายเหตุ
            </Button>
          </div>
          <Area value={draft.remarks[k] ?? ""} onChange={(v) => set({ remarks: { ...draft.remarks, [k]: v } })} rows={3} />
        </div>
      ))}
      {free.length > 0 && <AddRemark kinds={free} onAdd={(k) => set({ remarks: { ...draft.remarks, [k]: "" } })} />}
      <SaveBar onSave={() => save("หมายเหตุเอกสาร")} />
    </div>
  );
}

function AddRemark({ kinds, onAdd }: { kinds: DocKind[]; onAdd: (k: DocKind) => void }) {
  const [kind, setKind] = useState<DocKind>(kinds[0]);
  const pickable = kinds.includes(kind) ? kind : kinds[0];
  return (
    <div className="flex flex-wrap items-end gap-2">
      <Field label="เพิ่มหมายเหตุให้">
        <Pick value={pickable} onChange={(v) => setKind(v as DocKind)} options={kinds.map((k) => ({ value: k, label: KIND_LABEL[k] }))} />
      </Field>
      <Button variant="secondary" icon={<Plus size={14} />} onClick={() => onAdd(pickable)}>
        เพิ่มหมายเหตุ
      </Button>
    </div>
  );
}

function Inventory() {
  const { draft, set, save } = useDraft(["allowNegativeStock", "showLowStock"]);
  return (
    <div className="space-y-3 p-4">
      <Toggle
        label="ขายสินค้านับสต็อกติดลบได้"
        hint="ขายต่อได้แม้จำนวนคงเหลือเป็น 0 สต๊อกจะติดลบ มีผลกับใบแจ้งหนี้/ใบกำกับภาษีและขายเงินสดเท่านั้น การโอนและปรับยอดยังต้องมีของจริง"
        value={draft.allowNegativeStock}
        onChange={(v) => set({ allowNegativeStock: v })}
      />
      <Toggle
        label="แสดงรายการสินค้าใกล้หมด"
        hint="แสดงสินค้าที่เหลือต่ำกว่าหรือเท่ากับจำนวนขั้นต่ำที่ตั้งไว้ในเมนูสินค้าใกล้หมด"
        value={draft.showLowStock}
        onChange={(v) => set({ showLowStock: v })}
      />
      <SaveBar onSave={() => save("ตั้งค่าสินค้า")} />
    </div>
  );
}

export function SettingsSection() {
  useData();
  const [at, setAt] = useState(SECTIONS[0]);
  const body: Record<string, ReactNode> = {
    ข้อมูลกิจการ: <Company />,
    ฟังก์ชันเอกสาร: <Functions />,
    เลขรันเอกสาร: <Numbers />,
    รูปแบบเอกสาร: <Design />,
    โลโก้และตรายาง: <LogoStamp />,
    ข้อมูลการรับชำระ: <PaymentDetail />,
    หมายเหตุเอกสาร: <Remarks />,
    ตั้งค่าสินค้า: <Inventory />,
  };
  return (
    <div className="space-y-4">
      <div className="overflow-x-auto">
        <Segmented options={SECTIONS} value={at} onChange={setAt} />
      </div>
      <Card title={at}>
        <div key={at}>{body[at]}</div>
      </Card>
    </div>
  );
}
