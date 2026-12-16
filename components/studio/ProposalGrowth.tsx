"use client";

import { Boxes, Plus, Trash2 } from "lucide-react";
import type { ProposalDoc } from "@/lib/proposal";
import { GROWTH_BOX, newGrowth, type GrowthPage } from "@/lib/proposal-growth";
import { Rows } from "./ProposalOnePager";
import { Field, inputCls } from "./QuoteFields";

/**
 * Page 3 in the editor: "ระบบเดียว ที่โตไปกับ{ลูกค้า}", after the owner's v20.
 * Added on demand (null prints no page); every box is editable, and the
 * hardware strip shows only for a system on the customer's own server.
 */

const label = "font-display text-[0.71875rem] uppercase tracking-widest text-chalk-dim";
const small =
  "inline-flex items-center gap-1 rounded-md border border-night-edge px-2 py-0.5 font-display text-[0.71875rem] text-chalk-dim transition hover:border-shine/60 hover:text-chalk";
const lines = (v: string) => v.split("\n");

export default function ProposalGrowth({
  doc,
  edit,
  readOnly,
}: {
  doc: ProposalDoc;
  edit: (patch: (d: ProposalDoc) => ProposalDoc) => void;
  readOnly: boolean;
}) {
  const g = doc.growth;
  const set = (patch: Partial<GrowthPage>) => edit((d) => (d.growth ? { ...d, growth: { ...d.growth, ...patch } } : d));

  return (
    <div className="rounded-xl border border-night-edge p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="inline-flex items-center gap-1.5 font-display text-[0.875rem] text-chalk">
          <Boxes size={13} className="text-shine" /> หน้า “ระบบเดียว ที่โตไปกับลูกค้า”
        </h3>
        {!readOnly &&
          (g ? (
            <button onClick={() => edit((d) => ({ ...d, growth: null }))} className={small}>
              <Trash2 size={11} /> เอาหน้านี้ออก
            </button>
          ) : (
            <button onClick={() => edit((d) => ({ ...d, growth: newGrowth(d) }))} className={small}>
              <Plus size={11} /> เพิ่มหน้านี้
            </button>
          ))}
      </div>
      {!g ? (
        <p className="mt-1.5 text-[0.78125rem] text-chalk-dim">
          หน้าต่อจากรายละเอียดแต่ละงาน: โมดูลที่เปิดใช้ก่อน การต่อยอดด้วย AI การปรับให้ตรงหน้างาน โมดูลที่เพิ่มได้ภายหลัง และฮาร์ดแวร์ที่ลูกค้าลงทุนเอง
        </p>
      ) : (
        <div className="mt-3 grid gap-3">
          <Field label="หัวข้อ">
            <input value={g.title} onChange={(e) => set({ title: e.target.value })} className={inputCls} disabled={readOnly} />
          </Field>
          <Field label="คำอธิบายใต้หัวข้อ">
            <input value={g.subtitle} onChange={(e) => set({ subtitle: e.target.value })} className={inputCls} disabled={readOnly} />
          </Field>

          <div className="grid gap-3 lg:grid-cols-2">
            <div className="grid gap-2">
              <p className={label}>1 วางรากฐาน ({GROWTH_BOX.phaseTag})</p>
              <Field label="เริ่มต้น (เว้นว่างได้)">
                <input value={g.start} onChange={(e) => set({ start: e.target.value })} placeholder="เช่น โอนข้อมูลซื้อและขายจากโปรแกรมเดิม" className={inputCls} disabled={readOnly} />
              </Field>
              <Field label="โมดูล (บรรทัดละโมดูล)">
                <textarea value={g.phase.join("\n")} onChange={(e) => set({ phase: lines(e.target.value) })} rows={4} className={inputCls} disabled={readOnly} />
              </Field>
            </div>
            <div>
              <p className={label}>2 {GROWTH_BOX.ai} ({GROWTH_BOX.includedTag})</p>
              <Rows
                rows={g.ai.map((x) => [x.text, x.tag])}
                heads={["สิ่งที่ได้", "ชื่อย่อ เช่น OCR"]}
                cols="sm:grid-cols-[2fr_1fr]"
                max={6}
                readOnly={readOnly}
                onChange={(rows) => set({ ai: rows.map(([text, tag]) => ({ text, tag })) })}
              />
            </div>
            <Field label={`3 ${GROWTH_BOX.adjust} (บรรทัดละข้อ)`}>
              <textarea value={g.adjust.join("\n")} onChange={(e) => set({ adjust: lines(e.target.value) })} rows={4} className={inputCls} disabled={readOnly} />
            </Field>
            <Field label={`4 ขยายโมดูลใหม่ (${GROWTH_BOX.nextTag}) บรรทัดละข้อ`}>
              <textarea value={g.next.join("\n")} onChange={(e) => set({ next: lines(e.target.value) })} rows={4} className={inputCls} disabled={readOnly} />
            </Field>
          </div>

          <Field label="แถบสรุปใต้กล่อง">
            <input value={g.banner} onChange={(e) => set({ banner: e.target.value })} className={inputCls} disabled={readOnly} />
          </Field>

          <div className="rounded-lg border border-night-edge p-2.5">
            <label className="inline-flex items-center gap-2 text-[0.8125rem] text-chalk">
              <input
                type="checkbox"
                checked={g.hardware !== null}
                disabled={readOnly}
                onChange={(e) => set({ hardware: e.target.checked ? { users: 20, price: 80000 } : null })}
              />
              ติดตั้งบนเครื่องของลูกค้า (Local Server / Local AI)
            </label>
            {g.hardware && (
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                <Field label="จำนวนผู้ใช้ (คน)">
                  <input
                    type="number"
                    min={1}
                    value={g.hardware.users}
                    onChange={(e) => set({ hardware: { ...g.hardware!, users: Math.max(1, Number(e.target.value) || 1) } })}
                    className={inputCls}
                    disabled={readOnly}
                  />
                </Field>
                <Field label="ราคาเครื่องโดยประมาณ (บาท)">
                  <input
                    type="number"
                    min={1}
                    step={1000}
                    value={g.hardware.price}
                    onChange={(e) => set({ hardware: { ...g.hardware!, price: Math.max(1, Number(e.target.value) || 1) } })}
                    className={inputCls}
                    disabled={readOnly}
                  />
                </Field>
                <p className="text-[0.75rem] text-chalk-dim sm:col-span-2">
                  พิมพ์แถบ “ลงทุนฮาร์ดแวร์ของลูกค้าเอง ได้อะไรกลับมา” ในหน้านี้ และบรรทัด “สิ่งที่ลูกค้าต้องจัดเตรียม” ท้ายเอกสาร
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
