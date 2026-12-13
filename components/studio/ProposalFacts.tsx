"use client";

import { useState } from "react";
import { CheckCircle2, HelpCircle, Loader2, MessagesSquare, Plus, Sparkles, Trash2 } from "lucide-react";
import { stepJourney, type ProposalDoc, type ProposalStep } from "@/lib/proposal";
import {
  FACT_FIELDS,
  answerQuestion,
  applySuggestions,
  confirmFacts,
  editFacts,
  factLabel,
  isConfirmed,
  missingFacts,
  moduleShortName,
  type DealFacts,
  type FactKey,
  type FactQuestion,
} from "@/lib/proposal-facts";
import { moduleScreens, requestModules } from "@/lib/proposal-modules-request";
import { currentUser } from "@/lib/current-user";
import { toast } from "@/lib/toast";
import { inputCls } from "./QuoteFields";

/**
 * "ข้อมูลจากการคุยกับลูกค้า": the facts page 1 is written from.
 *
 * The AI drafts what the brief and the meeting summaries can tell and asks the
 * rest; a person checks every field and confirms. Until then the first page is
 * not written — see lib/proposal-facts for the rules.
 */

const label = "font-display text-[0.71875rem] uppercase tracking-widest text-chalk-dim";
const small = "inline-flex items-center gap-1 rounded-md border border-night-edge px-2 py-0.5 font-display text-[0.71875rem] text-chalk-dim transition hover:border-shine/60 hover:text-chalk";

const lines = (v: string): string[] => v.split("\n");
const joined = (a: string[]): string => a.join("\n");

export default function ProposalFacts({
  doc,
  edit,
  readOnly,
  projectId,
  projectName,
  steps,
}: {
  doc: ProposalDoc;
  edit: (patch: (d: ProposalDoc) => ProposalDoc) => void;
  readOnly: boolean;
  projectId: string;
  projectName: string;
  steps: ProposalStep[];
}) {
  const [preparing, setPreparing] = useState(false);
  const facts = doc.facts;
  const confirmed = isConfirmed(facts);
  const missing = missingFacts(facts, doc.excluded);

  const update = (key: FactKey, next: Partial<DealFacts>) => edit((d) => ({ ...d, facts: editFacts(d.facts, key, next) }));
  const toggleDeclined = (key: FactKey) =>
    edit((d) => ({
      ...d,
      facts: editFacts(d.facts, key, {
        declined: d.facts.declined.includes(key) ? d.facts.declined.filter((k) => k !== key) : [...d.facts.declined, key],
      }),
    }));

  const prepare = async () => {
    if (readOnly) return;
    setPreparing(true);
    try {
      // The rollout is asked by module, so the modules come first.
      let modules = doc.modules;
      if (modules.length === 0) {
        const screens = moduleScreens(doc, steps);
        if (screens.length > 0) {
          try {
            modules = await requestModules({ projectId, projectName, doc, screens });
            edit((d) => ({ ...d, modules }));
          } catch (e) {
            toast.warning("ยังแตกเป็นโมดูลไม่ได้", { description: e instanceof Error ? e.message : undefined });
          }
        }
      }
      const res = await fetch("/api/proposal/facts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          projectName,
          customerName: doc.customerName,
          brandName: doc.brand.name,
          screens: steps.map((s) => ({ name: s.name, note: s.note })),
          journey: steps.map(stepJourney).filter((j): j is string => j !== null),
          modules: modules.map((m) => m.name),
          facts: doc.facts,
          excluded: doc.excluded,
        }),
      });
      const data = (await res.json()) as {
        suggestions?: Partial<DealFacts>;
        excluded?: string[];
        questions?: FactQuestion[];
        error?: string;
      };
      if (!res.ok || !data.suggestions) {
        toast.error("เตรียมคำถามไม่สำเร็จ", { description: data.error });
        return;
      }
      const suggestions = data.suggestions;
      const questions = data.questions ?? [];
      const excluded = data.excluded ?? [];
      edit((d) => {
        let next = applySuggestions(d.facts, suggestions);
        const takeExcluded = excluded.length > 0 && d.excluded.every((x) => !x.trim()) && !d.facts.declined.includes("excluded");
        if (takeExcluded) next = { ...next, drafts: [...next.drafts, "excluded"] };
        // A new draft means something is unreviewed again.
        if (next.drafts.length > d.facts.drafts.length) next = { ...next, confirmedBy: "", confirmedAt: "" };
        return { ...d, excluded: takeExcluded ? excluded : d.excluded, facts: { ...next, questions } };
      });
      toast.success("เตรียมข้อมูลให้แล้ว", {
        description: `ตรวจช่องที่มีป้าย “ร่างจาก AI” และตอบคำถาม ${questions.length} ข้อ แล้วกดยืนยันข้อมูล`,
      });
    } catch (e) {
      toast.error("เตรียมคำถามไม่สำเร็จ", { description: e instanceof Error ? e.message : undefined });
    } finally {
      setPreparing(false);
    }
  };

  const confirm = async () => {
    const user = await currentUser().catch(() => null);
    try {
      const by = user?.name || user?.email || "ผู้ใช้";
      edit((d) => ({ ...d, facts: confirmFacts(d.facts, d.excluded, by, new Date().toISOString()) }));
      toast.success("ยืนยันข้อมูลแล้ว", { description: "กด “ร่างด้วย AI จากระบบจริง” เพื่อเขียนหน้าแรก" });
    } catch (e) {
      toast.error("ยังยืนยันไม่ได้", { description: e instanceof Error ? e.message : undefined });
    }
  };

  return (
    <div className="rounded-xl border border-night-edge p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="inline-flex items-center gap-1.5 font-display text-[0.875rem] text-chalk">
          <MessagesSquare size={13} className="text-shine" /> ข้อมูลจากการคุยกับลูกค้า
        </h3>
        {!readOnly && (
          <button
            onClick={() => void prepare()}
            disabled={preparing}
            title="อ่าน BRD/PRD สรุปการประชุม และหน้าจอ แล้วร่างช่องที่ยังว่างและถามสิ่งที่ยังไม่รู้"
            className="inline-flex items-center gap-1.5 rounded-lg border border-shine/50 px-2.5 py-1 font-display text-[0.78125rem] text-shine transition hover:bg-shine/10 disabled:opacity-40"
          >
            {preparing ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
            เตรียมคำถาม
          </button>
        )}
      </div>
      <p className="mt-1.5 text-[0.78125rem] leading-relaxed text-chalk-dim">
        หน้าแรกของข้อเสนอเขียนจากข้อมูลชุดนี้เท่านั้น ร่างจาก AI ต้องมีคนตรวจและกดยืนยันก่อน
      </p>

      {facts.questions.length > 0 && (
        <div className="mt-3 flex flex-col gap-2">
          <p className={label}>คำถามก่อนเขียน ({facts.questions.length})</p>
          {facts.questions.map((q) => (
            <Question key={q.id} q={q} readOnly={readOnly} onAnswer={(v) => edit((d) => ({ ...d, facts: answerQuestion(d.facts, q, v) }))} />
          ))}
        </div>
      )}

      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        {FACT_FIELDS.map((f) => (
          <div key={f.key} className={wide(f.key) ? "lg:col-span-2" : ""}>
            <div className="mb-1 flex flex-wrap items-center gap-1.5">
              <span className={label}>
                {f.label}
                {f.required && <span className="text-shine"> *</span>}
              </span>
              {facts.drafts.includes(f.key) && (
                <span className="rounded bg-amber-400/15 px-1.5 py-px text-[0.6875rem] text-amber-300 light:text-amber-700">ร่างจาก AI — ตรวจก่อน</span>
              )}
              {f.required && !readOnly && (
                <label className="ml-auto inline-flex items-center gap-1 text-[0.71875rem] text-chalk-dim">
                  <input type="checkbox" checked={facts.declined.includes(f.key)} onChange={() => toggleDeclined(f.key)} />
                  ไม่ใส่
                </label>
              )}
            </div>
            {facts.declined.includes(f.key) ? (
              <p className="text-[0.78125rem] text-chalk-dim">เลือกไม่ใส่ — ผู้ตรวจจะรู้ว่าเป็นการเลือกเอง ไม่ใช่ลืม</p>
            ) : (
              <FactEditor field={f.key} doc={doc} readOnly={readOnly} update={update} />
            )}
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-night-edge pt-3">
        {confirmed ? (
          <p className="inline-flex items-center gap-1.5 text-[0.8125rem] text-emerald-300 light:text-emerald-700">
            <CheckCircle2 size={14} /> ยืนยันแล้ว โดย {facts.confirmedBy}{" "}
            {new Date(facts.confirmedAt).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" })} (ฉบับที่ {facts.version})
          </p>
        ) : (
          <>
            {!readOnly && (
              <button
                onClick={() => void confirm()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-shine px-3 py-1.5 font-display text-[0.8125rem] text-night transition hover:opacity-90"
              >
                <CheckCircle2 size={13} /> ยืนยันข้อมูล
              </button>
            )}
            {missing.length > 0 && (
              <p className="text-[0.78125rem] text-chalk-dim">ยังขาด: {missing.map(factLabel).join(", ")}</p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

const wide = (k: FactKey) => k === "rollout" || k === "risks" || k === "heard" || k === "phraseRules";

function Question({ q, readOnly, onAnswer }: { q: FactQuestion; readOnly: boolean; onAnswer: (v: string | string[]) => void }) {
  const [picked, setPicked] = useState<string[]>([]);
  const [typed, setTyped] = useState("");
  return (
    <div className="rounded-lg border border-night-edge p-2.5">
      <p className="inline-flex items-start gap-1.5 text-[0.84375rem] text-chalk">
        <HelpCircle size={13} className="mt-0.5 shrink-0 text-shine" /> {q.question}
      </p>
      {q.why && <p className="mt-0.5 pl-5 text-[0.75rem] text-chalk-dim">ถามเพราะ {q.why}</p>}
      {!readOnly && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-5">
          {q.options.map((o) => (
            <button
              key={o}
              onClick={() => (q.multi ? setPicked((p) => (p.includes(o) ? p.filter((x) => x !== o) : [...p, o])) : onAnswer(q.multi ? [o] : o))}
              className={`${small} ${picked.includes(o) ? "border-shine text-chalk" : ""}`}
            >
              {o}
            </button>
          ))}
          <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="หรือพิมพ์คำตอบ" className={`${inputCls} !w-56 !py-1`} />
          <button
            onClick={() => {
              const value = [...picked, ...(typed.trim() ? [typed.trim()] : [])];
              if (value.length === 0) return;
              onAnswer(q.multi ? value : value.join(", "));
            }}
            className={small}
          >
            ตอบ
          </button>
        </div>
      )}
    </div>
  );
}

function FactEditor({
  field,
  doc,
  readOnly,
  update,
}: {
  field: FactKey;
  doc: ProposalDoc;
  readOnly: boolean;
  update: (key: FactKey, next: Partial<DealFacts>) => void;
}) {
  const f = doc.facts;
  const text = (key: "customerShort" | "ourShort" | "currentSystem" | "deadline" | "pricingModel" | "pricingTerms", placeholder: string) => (
    <input value={f[key]} onChange={(e) => update(key, { [key]: e.target.value })} placeholder={placeholder} className={inputCls} disabled={readOnly} />
  );
  const list = (key: "heard" | "criteria" | "numbers" | "demoReady" | "whyUs" | "names" | "forbidden", placeholder: string, rows = 3) => (
    <textarea
      value={joined(f[key])}
      onChange={(e) => update(key, { [key]: lines(e.target.value) })}
      rows={rows}
      placeholder={placeholder}
      className={inputCls}
      disabled={readOnly}
    />
  );

  switch (field) {
    case "meeting":
      return (
        <div className="grid grid-cols-[1fr_auto] gap-2">
          <input value={f.meeting.who} onChange={(e) => update("meeting", { meeting: { ...f.meeting, who: e.target.value } })} placeholder="เช่น คุณมานี" className={inputCls} disabled={readOnly} />
          <input type="date" value={f.meeting.date} onChange={(e) => update("meeting", { meeting: { ...f.meeting, date: e.target.value } })} className={inputCls} disabled={readOnly} />
        </div>
      );
    case "customerShort":
      return text("customerShort", "ชื่อที่ใช้เรียกลูกค้าในเอกสาร");
    case "ourShort":
      return text("ourShort", "ชื่อที่ใช้เรียกเรา");
    case "currentSystem":
      return text("currentSystem", "เช่น จดในสมุดและ Excel");
    case "deadline":
      return text("deadline", "เช่น เปิดสาขาใหม่ต้นปีหน้า");
    case "pricingModel":
      return text("pricingModel", "เช่น บริการรายเดือน (ไม่ใส่ตัวเลข)");
    case "pricingTerms":
      return text("pricingTerms", "เช่น ปรับแก้ระบบที่ใช้อยู่ได้ตลอด (ไม่ใส่ตัวเลข)");
    case "heard":
      return list("heard", "คำของลูกค้าเอง บรรทัดละข้อ ไม่เกิน 3 ข้อ");
    case "criteria":
      return list("criteria", "บรรทัดละข้อ เช่น ใช้ง่าย", 2);
    case "numbers":
      return list("numbers", "ตามที่ลูกค้าพูด ห้ามปัด", 2);
    case "demoReady":
      return list("demoReady", "เคสที่ลูกค้ากดได้จริงวันนี้ บรรทัดละเคส", 2);
    case "whyUs":
      return list("whyUs", "หลักฐานว่าทำไมต้องเป็นเรา บรรทัดละข้อ", 3);
    case "names":
      return list("names", "ชื่อคนที่ใส่ในเอกสารได้ บรรทัดละชื่อ", 2);
    case "forbidden":
      return list("forbidden", "เช่น ตัวเลขกำไร", 2);
    case "nextStep":
      return (
        <div className="grid gap-2">
          <input
            value={f.nextStep.who.join(", ")}
            onChange={(e) => update("nextStep", { nextStep: { ...f.nextStep, who: e.target.value.split(",").map((x) => x.trimStart()) } })}
            placeholder="นัดใคร (คั่นด้วย ,)"
            className={inputCls}
            disabled={readOnly}
          />
          <input value={f.nextStep.what} onChange={(e) => update("nextStep", { nextStep: { ...f.nextStep, what: e.target.value } })} placeholder="ดูอะไร เช่น นัดดูเดโม" className={inputCls} disabled={readOnly} />
        </div>
      );
    case "excluded":
      return (
        <p className="text-[0.78125rem] text-chalk-dim">
          {doc.excluded.filter((x) => x.trim()).join(" · ") || "ยังไม่มี"} — แก้ในส่วน “สิ่งที่ไม่รวมในเฟสนี้” ด้านล่าง
        </p>
      );
    case "rollout":
      return <Rollout doc={doc} readOnly={readOnly} update={update} />;
    case "risks":
      return (
        <Pairs
          rows={f.risks.map((r) => [r.raised, r.answer])}
          heads={["ลูกค้ากังวลเรื่อง", "เราตอบว่า"]}
          readOnly={readOnly}
          onChange={(rows) => update("risks", { risks: rows.map(([raised, answer]) => ({ raised, answer })) })}
        />
      );
    case "phraseRules":
      return (
        <Pairs
          rows={f.phraseRules.map((r) => [r.from, r.to])}
          heads={["คำเดิม", "เปลี่ยนเป็น"]}
          readOnly={readOnly}
          onChange={(rows) => update("phraseRules", { phraseRules: rows.map(([from, to]) => ({ from, to })) })}
        />
      );
  }
}

function Pairs({
  rows,
  heads,
  readOnly,
  onChange,
}: {
  rows: [string, string][];
  heads: [string, string];
  readOnly: boolean;
  onChange: (rows: [string, string][]) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      {rows.map(([a, b], i) => (
        <div key={i} className="flex items-center gap-2">
          <input value={a} onChange={(e) => onChange(rows.map((r, j) => (j === i ? [e.target.value, r[1]] : r)))} placeholder={heads[0]} className={inputCls} disabled={readOnly} />
          <input value={b} onChange={(e) => onChange(rows.map((r, j) => (j === i ? [r[0], e.target.value] : r)))} placeholder={heads[1]} className={inputCls} disabled={readOnly} />
          {!readOnly && (
            <button onClick={() => onChange(rows.filter((_, j) => j !== i))} aria-label="ลบแถวนี้" className="rounded-md p-1 text-chalk-dim transition hover:text-halt">
              <Trash2 size={12} />
            </button>
          )}
        </div>
      ))}
      {!readOnly && (
        <button onClick={() => onChange([...rows, ["", ""]])} className={`${small} w-fit`}>
          <Plus size={11} /> เพิ่มแถว
        </button>
      )}
    </div>
  );
}

function Rollout({ doc, readOnly, update }: { doc: ProposalDoc; readOnly: boolean; update: (key: FactKey, next: Partial<DealFacts>) => void }) {
  const steps = doc.facts.rollout;
  const names = doc.modules.map((m) => moduleShortName(m.name));
  const placed = new Set(steps.flatMap((s) => s.modules.map(moduleShortName)));
  const set = (next: DealFacts["rollout"]) => update("rollout", { rollout: next });

  if (names.length === 0) {
    return <p className="text-[0.78125rem] text-chalk-dim">ยังไม่มีโมดูล — กด “เตรียมคำถาม” หรือ “แตกเป็นโมดูลด้วย AI” ก่อน</p>;
  }
  return (
    <div className="flex flex-col gap-2">
      {steps.map((s, i) => (
        <div key={i} className="rounded-lg border border-night-edge p-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[0.71875rem] text-chalk-dim">ลำดับที่ {i + 1}</span>
            {names.map((n) => {
              const on = s.modules.map(moduleShortName).includes(n);
              const elsewhere = !on && placed.has(n);
              return (
                <button
                  key={n}
                  disabled={readOnly || elsewhere}
                  onClick={() =>
                    set(steps.map((x, j) => (j !== i ? x : { ...x, modules: on ? x.modules.filter((m) => moduleShortName(m) !== n) : [...x.modules, n] })))
                  }
                  className={`${small} ${on ? "border-shine text-chalk" : ""} disabled:opacity-30`}
                >
                  {n}
                </button>
              );
            })}
            {!readOnly && (
              <button onClick={() => set(steps.filter((_, j) => j !== i))} aria-label="ลบลำดับนี้" className="ml-auto rounded-md p-1 text-chalk-dim transition hover:text-halt">
                <Trash2 size={12} />
              </button>
            )}
          </div>
          <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
            <input value={s.when} onChange={(e) => set(steps.map((x, j) => (j === i ? { ...x, when: e.target.value } : x)))} placeholder="เปิดใช้เมื่อไร (ถ้ากำหนด)" className={inputCls} disabled={readOnly} />
            <input value={s.label} onChange={(e) => set(steps.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} placeholder="ป้ายที่จะพิมพ์ (เว้นว่างให้ระบบตั้ง)" className={inputCls} disabled={readOnly} />
          </div>
        </div>
      ))}
      {!readOnly && (
        <button onClick={() => set([...steps, { modules: [], when: "", label: "" }])} className={`${small} w-fit`}>
          <Plus size={11} /> เพิ่มลำดับ
        </button>
      )}
      {names.some((n) => !placed.has(n)) && (
        <p className="text-[0.75rem] text-chalk-dim">ยังไม่อยู่ในลำดับ: {names.filter((n) => !placed.has(n)).join(", ")}</p>
      )}
    </div>
  );
}
