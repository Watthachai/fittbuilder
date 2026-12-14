"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, CheckCircle2, LayoutTemplate, Plus, Ruler, Trash2 } from "lucide-react";
import type { ProposalDoc } from "@/lib/proposal";
import type { QuoteDoc } from "@/lib/quote";
import {
  PAGE_ONE_LIMIT_MM,
  hasOnePager,
  onePagerChecks,
  pxToMm,
  sectionsOver,
  type OnePager,
  type SectionId,
} from "@/lib/proposal-onepager";
import ProposalPrint from "./ProposalPrint";
import { Field, inputCls } from "./QuoteFields";

/**
 * The first page in the editor: every section the writer filled, editable,
 * with what code found wrong in it and whether it still fits one page.
 */

const label = "font-display text-[0.71875rem] uppercase tracking-widest text-chalk-dim";
const small = "inline-flex items-center gap-1 rounded-md border border-night-edge px-2 py-0.5 font-display text-[0.71875rem] text-chalk-dim transition hover:border-shine/60 hover:text-chalk";

const SECTION_NAMES: Record<SectionId, string> = {
  header: "หัวกระดาษ",
  subject: "เรื่อง",
  summary: "สรุป",
  heard: "สิ่งที่เราได้รับฟัง",
  criteria: "สิ่งที่ลูกค้าให้ความสำคัญ",
  compare: "เทียบวิธีเดิมกับระบบใหม่",
  hardest: "งานที่ยากที่สุด",
  whyUs: "ทำไมต้องเป็นเรา",
  lowRisk: "เริ่มต้นได้โดยมีความเสี่ยงน้อย",
  excluded: "ไม่รวม",
  nextStep: "ขั้นตอนถัดไป",
};

export default function ProposalOnePager({
  doc,
  quote,
  edit,
  readOnly,
}: {
  doc: ProposalDoc;
  quote: QuoteDoc | null;
  edit: (patch: (d: ProposalDoc) => ProposalDoc) => void;
  readOnly: boolean;
}) {
  const p = doc.onePager;
  const set = (patch: Partial<OnePager>) => edit((d) => ({ ...d, onePager: { ...d.onePager, ...patch } }));
  const checks = hasOnePager(doc) ? onePagerChecks(doc) : [];

  return (
    <div className="rounded-xl border border-night-edge p-3.5">
      <h3 className="inline-flex items-center gap-1.5 font-display text-[0.875rem] text-chalk">
        <LayoutTemplate size={13} className="text-shine" /> หน้าแรก (สรุป 1 หน้าสำหรับผู้ตัดสินใจ)
      </h3>
      {!hasOnePager(doc) ? (
        <p className="mt-1.5 text-[0.78125rem] text-chalk-dim">ยืนยันข้อมูลแล้ว — กด “ร่างด้วย AI จากระบบจริง” เพื่อเขียนหน้าแรก</p>
      ) : (
        <>
          <Fit doc={doc} quote={quote} />
          {checks.length > 0 && (
            <ul className="mt-2 flex flex-col gap-1">
              {checks.map((c, i) => (
                <li key={i} className="inline-flex items-start gap-1.5 text-[0.78125rem] text-amber-300 light:text-amber-700">
                  <AlertTriangle size={12} className="mt-0.5 shrink-0" /> {c.text}
                </li>
              ))}
            </ul>
          )}

          <div className="mt-3 grid gap-3">
            <Field label="สรุป">
              <textarea value={p.summary} onChange={(e) => set({ summary: e.target.value })} rows={2} className={inputCls} disabled={readOnly} />
            </Field>
            <Field label="สิ่งที่เราได้รับฟัง (บรรทัดละข้อ ไม่เกิน 3)">
              <textarea value={p.heard.join("\n")} onChange={(e) => set({ heard: e.target.value.split("\n") })} rows={3} className={inputCls} disabled={readOnly} />
            </Field>
            <Field label="สิ่งที่ลูกค้าให้ความสำคัญ">
              <input value={p.criteria} onChange={(e) => set({ criteria: e.target.value })} className={inputCls} disabled={readOnly} />
            </Field>

            <div>
              <p className={label}>เทียบระหว่างใช้วิธีเดิมต่อไป กับเริ่มใช้ระบบตอนนี้ (ไม่เกิน 3 แถว)</p>
              <Rows
                rows={p.compare.map((r) => [r.topic, r.today, r.start])}
                heads={["หัวข้อ", "ถ้าใช้วิธีเดิมต่อไป", "เมื่อเริ่มใช้ระบบใหม่"]}
                max={3}
                readOnly={readOnly}
                onChange={(rows) => set({ compare: rows.map(([topic, today, start]) => ({ topic, today, start })) })}
              />
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <Field label="งานที่ยากที่สุด — ตัวอย่าง">
                <input value={p.hardest.title} onChange={(e) => set({ hardest: { ...p.hardest, title: e.target.value } })} className={inputCls} disabled={readOnly} />
              </Field>
              <Field label="เคสนี้ทดลองใช้ได้จริงในเดโม">
                <select
                  value={p.hardest.demoCase}
                  onChange={(e) => set({ hardest: { ...p.hardest, demoCase: e.target.value } })}
                  className={inputCls}
                  disabled={readOnly}
                >
                  <option value="">ไม่ใช่เคสที่ลองได้</option>
                  {doc.facts.demoReady.filter((x) => x.trim()).map((x) => (
                    <option key={x} value={x}>
                      {x}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <Field label="ขั้นตอน (บรรทัดละขั้น 3 ขั้น)">
              <textarea value={p.hardest.steps.join("\n")} onChange={(e) => set({ hardest: { ...p.hardest, steps: e.target.value.split("\n") } })} rows={3} className={inputCls} disabled={readOnly} />
            </Field>

            <div className="grid gap-3 lg:grid-cols-2">
              <div>
                <p className={label}>ทำไมต้องเป็นเรา (4 ข้อ — ข้อแรกคือเราออกแบบระบบตามวิธีทำงานของลูกค้า)</p>
                <Rows rows={p.whyUs.map((x) => [x.lead, x.text])} heads={["หัวข้อตัวหนา", "รายละเอียด"]} max={4} readOnly={readOnly} onChange={(rows) => set({ whyUs: rows.map(([lead, text]) => ({ lead, text })) })} />
              </div>
              <div>
                <p className={label}>เริ่มต้นได้โดยมีความเสี่ยงน้อย (4 ข้อ)</p>
                <Rows rows={p.lowRisk.map((x) => [x.lead, x.text])} heads={["หัวข้อตัวหนา", "รายละเอียด"]} max={4} readOnly={readOnly} onChange={(rows) => set({ lowRisk: rows.map(([lead, text]) => ({ lead, text })) })} />
              </div>
            </div>

            <Field label="ไม่รวม (2 ข้อหลัก — ระบบต่อท้ายว่ารายการทั้งหมดอยู่ท้ายขอบเขตงาน)">
              <input value={p.excludedShort} onChange={(e) => set({ excludedShort: e.target.value })} className={inputCls} disabled={readOnly} />
            </Field>
            <Field label="ขั้นตอนถัดไป">
              <textarea value={p.nextStep} onChange={(e) => set({ nextStep: e.target.value })} rows={2} className={inputCls} disabled={readOnly} />
            </Field>
            <Field label="การติดตั้งและบริการ (พิมพ์หลังขอบเขตงาน บรรทัดละข้อ)">
              <textarea value={p.service.join("\n")} onChange={(e) => set({ service: e.target.value.split("\n") })} rows={3} className={inputCls} disabled={readOnly} />
            </Field>
          </div>
        </>
      )}
    </div>
  );
}

export function Rows({
  rows,
  heads,
  max,
  readOnly,
  onChange,
  cols,
}: {
  rows: string[][];
  heads: string[];
  max: number;
  readOnly: boolean;
  onChange: (rows: string[][]) => void;
  /** The row's column widths (a literal Tailwind class); by default 3 equal columns, or a short lead and a long text. */
  cols?: string;
}) {
  return (
    <div className="mt-1 flex flex-col gap-1.5">
      {rows.map((r, i) => (
        <div key={i} className="flex items-start gap-2">
          <div className={`grid flex-1 gap-2 ${cols ?? (heads.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-[1fr_2fr]")}`}>
            {heads.map((h, k) => (
              <input
                key={k}
                value={r[k] ?? ""}
                onChange={(e) => onChange(rows.map((x, j) => (j === i ? x.map((v, m) => (m === k ? e.target.value : v)) : x)))}
                placeholder={h}
                className={inputCls}
                disabled={readOnly}
              />
            ))}
          </div>
          {!readOnly && (
            <button onClick={() => onChange(rows.filter((_, j) => j !== i))} aria-label="ลบแถวนี้" className="mt-1 rounded-md p-1 text-chalk-dim transition hover:text-halt">
              <Trash2 size={12} />
            </button>
          )}
        </div>
      ))}
      {!readOnly && rows.length < max && (
        <button onClick={() => onChange([...rows, heads.map(() => "")])} className={`${small} w-fit`}>
          <Plus size={11} /> เพิ่ม
        </button>
      )}
    </div>
  );
}

/** 11pt × the story paper's line-height 1.42, at 96 dpi. */
const LINE_PX = ((11 * 96) / 72) * 1.42;

/**
 * Whether page 1 still fits one A4 page: the paper is laid out off screen at
 * A4 width, measured from the sheet's top edge to the end of page 1, and each
 * section against its line budget. The font is never shrunk to make it fit.
 */
function Fit({ doc, quote }: { doc: ProposalDoc; quote: QuoteDoc | null }) {
  const probe = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);
  const [fit, setFit] = useState<{ bottomMm: number; over: { id: SectionId; lines: number; budget: number }[] } | null>(null);

  useEffect(() => setMounted(true), []);

  useLayoutEffect(() => {
    const root = probe.current;
    if (!root) return;
    const paper = root.querySelector<HTMLElement>(".fitt-paper");
    const one = root.querySelector<HTMLElement>(".p-one");
    if (!paper || !one) return;
    const top = paper.getBoundingClientRect().top;
    const bottomMm = pxToMm(one.getBoundingClientRect().bottom - top);
    // A box's padding and border are not lines of text; the heading of a
    // titled section is, as the template counts it.
    const chrome = (node: Element) => {
      const cs = getComputedStyle(node);
      return ["paddingTop", "paddingBottom", "borderTopWidth", "borderBottomWidth"].reduce((sum, k) => sum + (parseFloat(cs[k as "paddingTop"]) || 0), 0);
    };
    const heights = [...one.querySelectorAll<HTMLElement>("[data-sec]")].map((el) => ({
      id: el.dataset.sec as SectionId,
      px: el.getBoundingClientRect().height - chrome(el) - [...el.querySelectorAll(".p-one-hard")].reduce((sum, box) => sum + chrome(box), 0),
    }));
    setFit({ bottomMm, over: sectionsOver(heights, LINE_PX) });
  }, [doc, quote, mounted]);

  const overMm = fit ? Math.max(0, fit.bottomMm - PAGE_ONE_LIMIT_MM) : 0;
  return (
    <>
      {mounted &&
        createPortal(
          <div ref={probe} aria-hidden style={{ position: "fixed", left: -20000, top: 0, width: "210mm", visibility: "hidden", pointerEvents: "none" }}>
            <ProposalPrint doc={doc} quote={quote} shots={[]} probe />
          </div>,
          document.body
        )}
      {fit && (
        <div className="mt-2 text-[0.78125rem]">
          {overMm > 0 ? (
            <p className="inline-flex items-start gap-1.5 text-amber-300 light:text-amber-700">
              <Ruler size={12} className="mt-0.5 shrink-0" />
              หน้าแรกเกิน 1 หน้า {overMm.toFixed(0)} มม.
              {fit.over.length > 0 && ` — ส่วนที่ยาวเกิน: ${fit.over.map((o) => `${SECTION_NAMES[o.id]} (${o.lines}/${o.budget} บรรทัด)`).join(", ")}`}
            </p>
          ) : (
            <p className="inline-flex items-center gap-1.5 text-emerald-300 light:text-emerald-700">
              <CheckCircle2 size={12} /> หน้าแรกพอดี 1 หน้า
              {fit.over.length > 0 && ` · ยาวกว่าที่แนะนำ: ${fit.over.map((o) => SECTION_NAMES[o.id]).join(", ")}`}
            </p>
          )}
        </div>
      )}
    </>
  );
}
