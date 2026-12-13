"use client";

import { useState } from "react";
import { AlertTriangle, CircleHelp, Loader2, ShieldCheck, UserRound } from "lucide-react";
import type { ProposalDoc } from "@/lib/proposal";
import type { QuoteDoc } from "@/lib/quote";
import {
  RUBRIC,
  isStale,
  proposalText,
  quoteBrief,
  reviewRevision,
  type Review,
  type Severity,
  type Verdict,
} from "@/lib/proposal-review";
import { toast } from "@/lib/toast";

/**
 * "ตรวจก่อนส่ง": an independent reviewer reads the paper as someone who was not
 * in the meeting, three times, and the panel shows the combined verdict, the
 * quote behind every score, what to fix first and what the customer will ask.
 * Nothing is rewritten for the person — they fix it, then check again.
 */

const VERDICT_TONE: Record<Verdict, string> = {
  ส่งได้: "border-emerald-400/50 bg-emerald-400/10 text-emerald-300 light:text-emerald-700",
  แก้ก่อนส่ง: "border-amber-400/50 bg-amber-400/10 text-amber-300 light:text-amber-700",
  เขียนใหม่: "border-red-400/50 bg-red-400/10 text-red-300 light:text-red-700",
  กลับไปคุยลูกค้า: "border-sky-400/50 bg-sky-400/10 text-sky-300 light:text-sky-700",
};
const VERDICT_NEXT: Record<Verdict, string> = {
  ส่งได้: "พร้อมให้เจ้าของอนุมัติและส่งลูกค้า",
  แก้ก่อนส่ง: "แก้ตามจุดด้านล่างแล้วกดตรวจใหม่",
  เขียนใหม่: "คะแนนต่ำกว่า 60 — เขียนหน้าแรกใหม่จากข้อมูลที่ยืนยันแล้ว",
  กลับไปคุยลูกค้า: "ยังขาดสิ่งที่ลูกค้าต้องตอบเอง — กลับไปถามลูกค้าก่อน",
};
const SEVERITY: Record<Severity, { label: string; tone: string }> = {
  critical: { label: "ร้ายแรง", tone: "bg-red-400/15 text-red-300 light:text-red-700" },
  major: { label: "สำคัญ", tone: "bg-amber-400/15 text-amber-300 light:text-amber-700" },
  minor: { label: "เล็กน้อย", tone: "bg-night-edge text-chalk-dim" },
};

const label = "font-display text-[0.71875rem] uppercase tracking-widest text-chalk-dim";

export default function ProposalReview({
  doc,
  quote,
  edit,
  readOnly,
  projectId,
}: {
  doc: ProposalDoc;
  quote: QuoteDoc | null;
  edit: (patch: (d: ProposalDoc) => ProposalDoc) => void;
  readOnly: boolean;
  projectId: string;
}) {
  const [checking, setChecking] = useState(false);
  const stored = doc.review;
  const stale = isStale(doc);

  const check = async () => {
    if (readOnly || checking) return;
    setChecking(true);
    // The fingerprint of the paper being sent, not of whatever it is when the answer lands.
    const revision = reviewRevision(doc);
    try {
      const res = await fetch("/api/proposal/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, text: proposalText(doc), facts: doc.facts, excluded: doc.excluded, quote: quoteBrief(quote) }),
      });
      const data = (await res.json()) as { review?: Review; error?: string };
      if (!res.ok || !data.review) {
        toast.error("ตรวจไม่สำเร็จ", { description: data.error });
        return;
      }
      const review = data.review;
      edit((d) => ({ ...d, review: { at: new Date().toISOString(), revision, review } }));
      toast.success(`ผลตรวจ: ${review.verdict} (${review.total}/100)`);
    } catch (e) {
      toast.error("ตรวจไม่สำเร็จ", { description: e instanceof Error ? e.message : undefined });
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="rounded-xl border border-night-edge p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="inline-flex items-center gap-1.5 font-display text-[0.875rem] text-chalk">
          <ShieldCheck size={13} className="text-shine" /> ตรวจก่อนส่ง
        </h3>
        {!readOnly && (
          <button
            onClick={() => void check()}
            disabled={checking}
            title="ผู้ตรวจอิสระอ่าน 3 รอบแยกกัน แล้วใช้ค่ากลาง"
            className="inline-flex items-center gap-1.5 rounded-lg border border-shine/50 px-2.5 py-1 font-display text-[0.78125rem] text-shine transition hover:bg-shine/10 disabled:opacity-40"
          >
            {checking ? <Loader2 size={12} className="animate-spin" /> : <ShieldCheck size={12} />}
            {checking ? "กำลังอ่าน 3 รอบ…" : stored ? "ตรวจใหม่" : "ตรวจก่อนส่ง (AI อ่าน 3 รอบ)"}
          </button>
        )}
      </div>
      <p className="mt-1.5 text-[0.78125rem] leading-relaxed text-chalk-dim">
        อ่านในมุมผู้ร่วมตัดสินใจที่ไม่ได้อยู่ในประชุม ให้คะแนนตามเกณฑ์ A–G เต็ม 100 ส่งได้เมื่อได้ 80 ขึ้นไปและไม่มีข้อไหนต่ำกว่า 3
      </p>

      {stored && <ReviewBody review={stored.review} at={stored.at} stale={stale} />}
    </div>
  );
}

export function ReviewBody({ review, at, stale }: { review: Review; at: string; stale: boolean }) {
  const r = review;
  return (
    <div className="mt-3 flex flex-col gap-3">
      <div className={`flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border px-3 py-2.5 ${VERDICT_TONE[r.verdict]}`}>
        <span className="font-display text-[1.25rem] leading-none">{r.verdict}</span>
        <span className="font-display text-[1.25rem] leading-none tabular-nums">
          {r.total}
          <span className="text-[0.8125rem] opacity-70"> / 100</span>
        </span>
        <span className="text-[0.78125rem] opacity-90">{VERDICT_NEXT[r.verdict]}</span>
        <span className="ml-auto text-[0.71875rem] opacity-70">
          ตรวจเมื่อ {new Date(at).toLocaleString("th-TH", { dateStyle: "medium", timeStyle: "short" })}
        </span>
      </div>

      {stale && (
        <p className="inline-flex items-center gap-1.5 text-[0.78125rem] text-amber-300 light:text-amber-700">
          <AlertTriangle size={12} /> ข้อเสนอเปลี่ยนหลังตรวจ — กดตรวจใหม่
        </p>
      )}
      {r.needsHuman && (
        <p className="inline-flex items-center gap-1.5 text-[0.78125rem] text-amber-300 light:text-amber-700">
          <UserRound size={12} />
          {r.runs < 3 ? `ได้ผลมา ${r.runs} จาก 3 รอบ` : `ผลแต่ละรอบต่างกัน ${r.spread} คะแนน`} — ควรให้คนอ่านอีกรอบ
        </p>
      )}

      {r.fixes.length > 0 && (
        <div className="rounded-lg border border-night-edge p-2.5">
          <p className={label}>แก้ {r.fixes.length} จุดนี้ก่อน</p>
          <ol className="mt-1.5 list-decimal pl-5 text-[0.84375rem] leading-relaxed text-chalk">
            {r.fixes.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ol>
        </div>
      )}

      <div className="overflow-hidden rounded-lg border border-night-edge">
        <table className="w-full text-[0.8125rem]">
          <thead>
            <tr className="bg-night-edge/40 text-left text-[0.71875rem] text-chalk-dim">
              <th className="px-2.5 py-1.5 font-normal">เกณฑ์</th>
              <th className="px-2.5 py-1.5 font-normal">คะแนน</th>
              <th className="px-2.5 py-1.5 font-normal">ข้อความที่อ้าง</th>
            </tr>
          </thead>
          <tbody>
            {RUBRIC.map((c) => {
              const s = r.scores[c.id];
              const weak = s.score < 3;
              return (
                <tr key={c.id} className="border-t border-night-edge align-top">
                  <td className="whitespace-nowrap px-2.5 py-2 text-chalk">
                    <span className="font-mono text-chalk-dim">{c.id}</span> {c.name}
                  </td>
                  <td className="whitespace-nowrap px-2.5 py-2">
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-night-edge">
                        <div className={`h-full rounded-full ${weak ? "bg-amber-400" : "bg-shine"}`} style={{ width: `${(s.score / 5) * 100}%` }} />
                      </div>
                      <span className={`tabular-nums ${weak ? "text-amber-300 light:text-amber-700" : "text-chalk"}`}>{s.score}/5</span>
                      <span className="tabular-nums text-chalk-dim">
                        {s.points}/{c.weight}
                      </span>
                    </div>
                  </td>
                  <td className="px-2.5 py-2 text-[0.75rem] leading-relaxed text-chalk-dim">{s.evidence.join(" · ") || "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {r.issues.length > 0 && (
        <div>
          <p className={label}>ข้อความที่ซื่อตรงไม่พอ (เกณฑ์ E)</p>
          <ul className="mt-1.5 flex flex-col gap-1.5">
            {r.issues.map((i, k) => (
              <li key={k} className="text-[0.8125rem] leading-relaxed text-chalk">
                <span className={`mr-1.5 rounded px-1.5 py-px text-[0.6875rem] ${SEVERITY[i.severity].tone}`}>{SEVERITY[i.severity].label}</span>
                “{i.text}”{i.why && <span className="text-chalk-dim"> — {i.why}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid gap-2 sm:grid-cols-2">
        <div className="rounded-lg border border-night-edge p-2.5">
          <p className={label}>ผู้ร่วมตัดสินใจอ่านหน้าแรกแล้วจะไปต่อไหม</p>
          <p className={`mt-1 font-display ${r.q1.answer === "ไป" ? "text-emerald-300 light:text-emerald-700" : "text-amber-300 light:text-amber-700"}`}>{r.q1.answer}</p>
          <p className="text-[0.78125rem] leading-relaxed text-chalk-dim">{r.q1.reason}</p>
        </div>
        <div className="rounded-lg border border-night-edge p-2.5">
          <p className={label}>ราคารับได้ไหมเมื่อเทียบกับหน้าแรก</p>
          <p className={`mt-1 font-display ${r.q2.answer === "ไป" ? "text-emerald-300 light:text-emerald-700" : r.q2.answer === "ตอบไม่ได้" ? "text-chalk-dim" : "text-amber-300 light:text-amber-700"}`}>{r.q2.answer}</p>
          <p className="text-[0.78125rem] leading-relaxed text-chalk-dim">{r.q2.reason}</p>
        </div>
      </div>

      {r.questions.length > 0 && (
        <div>
          <p className={label}>คำถามที่ลูกค้าน่าจะถามวันเดโม</p>
          <ul className="mt-1.5 flex flex-col gap-1">
            {r.questions.map((q, i) => (
              <li key={i} className="inline-flex items-start gap-1.5 text-[0.8125rem] text-chalk">
                <CircleHelp size={12} className="mt-1 shrink-0 text-shine" /> {q}
              </li>
            ))}
          </ul>
        </div>
      )}

      {r.declined.length > 0 && (
        <p className="text-[0.78125rem] text-chalk-dim">เลือกไม่ใส่ — มีความเสี่ยง: {r.declined.join(", ")}</p>
      )}
    </div>
  );
}
