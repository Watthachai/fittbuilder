import { useState } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Badge, Button, Note } from "../ui";
import { Field, FormModal, notify, useData } from "../kit";
import { Num, Txt, has } from "../sl/docs";
import { ASSETS, ASSET_CATEGORIES, assetCategoryErrors, deleteAssetCategory, saveAssetCategory } from "./data";
import type { AssetCategory } from "./data";

/**
 * ตั้งค่าหมวดหมู่สินทรัพย์ — ชื่อ คิดค่าเสื่อมหรือไม่ อายุการใช้งานทางบัญชี
 * อัตราค่าเสื่อมต่อปี และบัญชีสินทรัพย์ ค่าเสื่อม และค่าเสื่อมสะสม
 * สินทรัพย์ที่ขึ้นทะเบียนแล้วคงอายุการใช้งานเดิม แก้หมวดมีผลกับสินทรัพย์ใหม่
 */

const BLANK: AssetCategory = { name: "", nameEn: "", depreciate: true, lifeYears: 5, assetAccount: "", expenseAccount: "", accumulatedAccount: "" };
const rateOf = (c: AssetCategory) => (c.depreciate && c.lifeYears > 0 ? `${(100 / c.lifeYears).toFixed(2)}%` : "—");

function CategoryForm({ editing, onClose }: { editing?: AssetCategory; onClose: () => void }) {
  const [f, setF] = useState<AssetCategory>(editing ?? BLANK);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (patch: Partial<AssetCategory>) => setF((x) => ({ ...x, ...patch }));
  const used = editing ? ASSETS.filter((a) => a.category === editing.name).length : 0;
  return (
    <FormModal open title={editing ? `แก้หมวดหมู่ ${editing.name}` : "สร้างหมวดหมู่สินทรัพย์"} onClose={onClose}>
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="ชื่อหมวดหมู่" error={errors.name}>
            <Txt value={f.name} onChange={(v) => set({ name: v })} error={Boolean(errors.name)} />
          </Field>
          <Field label="ชื่อหมวดหมู่ (EN)">
            <Txt value={f.nameEn} onChange={(v) => set({ nameEn: v })} />
          </Field>
        </div>
        <label className="flex items-center gap-2 text-[13px]">
          <input type="checkbox" className="size-4 accent-violet-600" checked={f.depreciate} onChange={(e) => set({ depreciate: e.target.checked })} />
          คิดค่าเสื่อมราคาสินทรัพย์นี้
        </label>
        {f.depreciate && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="อายุการใช้งานทางบัญชี (ปี)" error={errors.lifeYears}>
              <Num value={f.lifeYears} onChange={(v) => set({ lifeYears: v })} min={1} step="1" error={Boolean(errors.lifeYears)} />
            </Field>
            <Field label="ค่าเสื่อมต่อปี (%)" hint="คิดจากอายุการใช้งาน แบบเส้นตรง">
              <Txt value={rateOf(f)} onChange={() => undefined} />
            </Field>
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="บัญชีสินทรัพย์">
            <Txt value={f.assetAccount} onChange={(v) => set({ assetAccount: v })} placeholder="12610 คอมพิวเตอร์" />
          </Field>
          <Field label="บัญชีค่าเสื่อมราคา">
            <Txt value={f.expenseAccount} onChange={(v) => set({ expenseAccount: v })} />
          </Field>
          <Field label="บัญชีค่าเสื่อมราคาสะสม">
            <Txt value={f.accumulatedAccount} onChange={(v) => set({ accumulatedAccount: v })} />
          </Field>
        </div>
        {used > 0 && <Note tone="info">มีสินทรัพย์ในหมวดนี้ {used} รายการ — คงอายุการใช้งานเดิมที่ขึ้นทะเบียนไว้ ค่าที่แก้มีผลกับสินทรัพย์ที่ขึ้นทะเบียนหลังจากนี้</Note>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button
            onClick={() => {
              const e = assetCategoryErrors(f, editing?.name);
              setErrors(e);
              if (has(e)) return;
              saveAssetCategory(f, editing?.name);
              notify(`บันทึกหมวดหมู่ ${f.name.trim()} แล้ว`);
              onClose();
            }}
          >
            บันทึกและปิด
          </Button>
        </div>
      </div>
    </FormModal>
  );
}

export function CategoriesModal({ onClose }: { onClose: () => void }) {
  useData();
  const [form, setForm] = useState<{ editing?: AssetCategory } | null>(null);
  const [problem, setProblem] = useState("");
  return (
    <FormModal open size="xl" title="ตั้งค่าหมวดหมู่สินทรัพย์" subtitle="อายุการใช้งานและบัญชีของสินทรัพย์แต่ละหมวด" onClose={onClose}>
      <div className="space-y-3">
        <div className="flex justify-end">
          <Button icon={<Plus size={14} />} onClick={() => setForm({})}>
            เพิ่มหมวดหมู่สินทรัพย์
          </Button>
        </div>
        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
          <table className="w-full min-w-[820px] text-[13px]">
            <thead className="bg-slate-50 text-[12px] text-slate-500 dark:bg-slate-800/60">
              <tr>
                <th className="px-3 py-2 text-left font-medium">ชื่อหมวดหมู่</th>
                <th className="px-3 py-2 text-right font-medium">อายุ (ปี)</th>
                <th className="px-3 py-2 text-right font-medium">ต่อปี</th>
                <th className="px-3 py-2 text-left font-medium">บัญชีสินทรัพย์</th>
                <th className="px-3 py-2 text-left font-medium">บัญชีค่าเสื่อมราคา</th>
                <th className="px-3 py-2 text-left font-medium">บัญชีค่าเสื่อมราคาสะสม</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {ASSET_CATEGORIES.map((c) => (
                <tr key={c.name}>
                  <td className="px-3 py-2">
                    <span className="font-medium">{c.name}</span>
                    {c.nameEn && <span className="block text-[11.5px] text-slate-500">{c.nameEn}</span>}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{c.depreciate ? c.lifeYears : <Badge tone="idle">ไม่คิดค่าเสื่อม</Badge>}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{rateOf(c)}</td>
                  <td className="px-3 py-2">{c.assetAccount || "—"}</td>
                  <td className="px-3 py-2">{c.expenseAccount || "—"}</td>
                  <td className="px-3 py-2">{c.accumulatedAccount || "—"}</td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" icon={<Pencil size={14} />} onClick={() => setForm({ editing: c })}>
                        แก้ไข
                      </Button>
                      <Button
                        variant="ghost"
                        icon={<Trash2 size={14} />}
                        onClick={() => {
                          try {
                            deleteAssetCategory(c.name);
                            setProblem("");
                            notify(`ลบหมวดหมู่ ${c.name} แล้ว`);
                          } catch (e) {
                            setProblem(`${c.name}: ${(e as Error).message}`);
                          }
                        }}
                      >
                        ลบ
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {problem && <Note tone="bad">{problem}</Note>}
      </div>
      {form && <CategoryForm editing={form.editing} onClose={() => setForm(null)} />}
    </FormModal>
  );
}
