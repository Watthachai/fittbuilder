"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Save, Sparkles, Trash2 } from "lucide-react";
import SkillIcon from "@/components/studio/SkillIcon";
import Markdown from "@/components/studio/Markdown";
import { streamOrgSkill } from "@/lib/sse";
import { getOrgSkill, saveOrgSkill, deleteOrgSkill, saveOrgSkillApis } from "@/lib/org-skills";
import ApiConnectionsEditor from "@/components/skills/ApiConnectionsEditor";
import { connectionsProblem } from "@/lib/skills/api-editor";
import type { ApiConnection } from "@/lib/skills/api";
import { confirm } from "@/lib/confirm";
import { toast } from "@/lib/toast";
import type { GeneratedSkill } from "@/lib/types";
import type { SkillTemplate } from "@/lib/skills/types";

export default function DomainSkillStudio({ orgId }: { orgId: string }) {
  const [existing, setExisting] = useState<SkillTemplate | null>(null);
  const [apis, setApis] = useState<ApiConnection[]>([]);
  const [savingApis, setSavingApis] = useState(false);
  // The specialist's APIs follow whichever specialist is showing.
  useEffect(() => setApis(existing?.apis ?? []), [existing]);

  async function saveApis() {
    const problem = apis.length ? connectionsProblem(apis) : null;
    if (problem) {
      toast.error(problem);
      return;
    }
    setSavingApis(true);
    try {
      await saveOrgSkillApis(orgId, apis);
      toast.success("บันทึกการเชื่อม API แล้ว เดโมที่สร้างหรือแก้ครั้งถัดไปจะใช้ API นี้");
    } catch {
      toast.error("บันทึกการเชื่อม API ไม่สำเร็จ");
    } finally {
      setSavingApis(false);
    }
  }
  const [brief, setBrief] = useState("");
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState(""); // streamed research text (the "reveal")
  const [draft, setDraft] = useState<GeneratedSkill | null>(null); // parsed result to save
  const [restored, setRestored] = useState(false); // draft recovered from storage
  const abortRef = useRef<AbortController | null>(null);
  const revealRef = useRef<HTMLDivElement | null>(null);

  // Per-workspace key for an UNSAVED generated draft (survives reload/navigation).
  const draftKey = `fitt:orgskill-draft:${orgId}`;

  function clearDraftStore() {
    try {
      localStorage.removeItem(draftKey);
    } catch {
      /* storage unavailable — nothing to clear */
    }
  }

  // Auto-scroll the reveal panel to the bottom as new tokens arrive.
  useEffect(() => {
    revealRef.current?.scrollTo({ top: revealRef.current.scrollHeight, behavior: "auto" });
  }, [report]);

  // Load the saved specialist, then recover any UNSAVED draft from storage so a
  // forgotten Save doesn't lose the generation on reload/navigation. All setState
  // runs after the `await` (async continuation) — never synchronously in the effect.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      let saved: SkillTemplate | null = null;
      try {
        saved = await getOrgSkill(orgId);
      } catch {
        /* ignore load failure — treat as no specialist */
      }
      if (cancelled) return;
      setExisting(saved);
      try {
        const raw = localStorage.getItem(draftKey);
        if (!raw) return;
        const cached = JSON.parse(raw) as { draft?: GeneratedSkill; report?: string };
        if (cached?.draft && !cancelled) {
          setDraft(cached.draft);
          setReport(cached.report ?? "");
          setRestored(true);
        }
      } catch {
        /* corrupt or unavailable storage — nothing to recover */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [orgId, draftKey]);

  // Abort any in-flight stream when the card unmounts.
  useEffect(() => () => abortRef.current?.abort(), []);

  async function generate() {
    if (busy) return;
    setBusy(true);
    setReport("");
    setDraft(null);
    setRestored(false);
    clearDraftStore(); // discard any prior unsaved draft — a fresh gen replaces it
    const ac = new AbortController();
    abortRef.current = ac;
    let full = ""; // local accumulator so the persisted report isn't a stale closure
    try {
      for await (const ev of streamOrgSkill({ orgId, brief: brief.trim() || undefined }, ac.signal)) {
        if (ev.type === "text") {
          full += ev.content;
          setReport((r) => r + ev.content);
        } else if (ev.type === "done") {
          const tmpl = ev.template ?? null;
          setDraft(tmpl);
          // Persist the unsaved draft so leaving/reloading before Save doesn't lose it.
          if (tmpl) {
            try {
              localStorage.setItem(draftKey, JSON.stringify({ draft: tmpl, report: full }));
            } catch {
              /* storage unavailable — draft just won't survive a reload */
            }
          }
        } else if (ev.type === "error") throw new Error(ev.message);
        // ev.type === "thought": research chatter — not surfaced in this card.
      }
    } catch (e) {
      if (!ac.signal.aborted) {
        toast.error("สร้างผู้เชี่ยวชาญไม่สำเร็จ", {
          description: e instanceof Error ? e.message : undefined,
        });
      }
    } finally {
      setBusy(false);
      abortRef.current = null;
    }
  }

  async function save() {
    if (!draft) return;
    try {
      const saved = await saveOrgSkill(orgId, draft);
      setExisting(saved);
      setDraft(null);
      setReport("");
      setRestored(false);
      clearDraftStore();
      toast.success(`บันทึกผู้เชี่ยวชาญ "${saved.name}" แล้ว`);
    } catch (e) {
      toast.error("บันทึกไม่สำเร็จ", { description: e instanceof Error ? e.message : undefined });
    }
  }

  function discardDraft() {
    setDraft(null);
    setReport("");
    setRestored(false);
    clearDraftStore();
  }

  async function remove() {
    const ok = await confirm({
      title: "ลบผู้เชี่ยวชาญนี้?",
      message: "โปรเจกต์ใน workspace จะกลับไปใช้การเดาโดเมนอัตโนมัติ",
      confirmLabel: "ลบ",
      danger: true,
    });
    if (!ok) return;
    try {
      await deleteOrgSkill(orgId);
      setExisting(null);
      toast.success("ลบผู้เชี่ยวชาญแล้ว");
    } catch (e) {
      toast.error("ลบไม่สำเร็จ", { description: e instanceof Error ? e.message : undefined });
    }
  }

  // The model appends a machine-only ```json block (parsed into `draft`, shown
  // in the save panel). Hide it from the human-facing reveal — keep only the
  // research report that precedes it. Same delimiter parseGeneratedSkill uses.
  const reportText = report.split(/```json/i)[0].trimEnd();

  return (
    <section className="mt-7 rounded-xl border border-night-edge bg-night-panel p-4">
      <div className="flex items-center gap-2">
        <Sparkles size={15} className="text-shine" />
        <h2 className="font-display text-sm font-semibold">ปั้นผู้เชี่ยวชาญประจำองค์กร</h2>
      </div>
      <p className="mt-1 text-[0.8125rem] text-chalk-dim">
        ให้ AI สร้าง “ผู้เชี่ยวชาญ” ประจำ workspace จาก Org DNA ที่กรอกไว้ —
        เพื่อให้การถาม-ตอบและการสร้างระบบเข้าใจโดเมนของคุณโดยเฉพาะ (ใส่บรีฟด้านล่างเพื่อเจาะจงเพิ่มได้)
      </p>

      {/* Active specialist */}
      {existing && (
        <div className="mt-3 flex items-start gap-3 rounded-lg border border-shine/30 bg-shine/[0.05] p-3">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-night-edge bg-night/40 text-shine">
            <SkillIcon name={existing.icon} size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="truncate font-display text-sm font-semibold text-chalk">{existing.name}</p>
              <span className="shrink-0 rounded-full bg-shine/15 px-2 py-0.5 font-mono text-[0.625rem] text-shine">
                ใช้งานอยู่
              </span>
            </div>
            {existing.tagline && (
              <p className="mt-0.5 line-clamp-2 text-[0.75rem] text-chalk-dim">{existing.tagline}</p>
            )}
            <p className="mt-1 font-mono text-[0.625rem] text-chalk-dim">
              คำถามเชิงลึก {existing.questionBank.length} ข้อ
            </p>
          </div>
          <button
            onClick={() => void remove()}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-night-edge px-2.5 py-1.5 text-[0.75rem] text-chalk-dim transition hover:border-halt hover:text-halt"
            title="ลบผู้เชี่ยวชาญนี้"
          >
            <Trash2 size={13} /> ลบ
          </button>
        </div>
      )}

      {/* Brief + generate */}
      <textarea
        value={brief}
        onChange={(e) => setBrief(e.target.value)}
        rows={3}
        placeholder={
          existing
            ? "อยากปรับผู้เชี่ยวชาญให้เจาะจงขึ้น? ใส่บรีฟแล้วสร้างใหม่ทับได้ (ไม่บังคับ)"
            : "บรีฟเพิ่มเติม เช่น เน้นคลินิกทันตกรรม มีระบบนัดหมายและสต็อกยา (ไม่บังคับ — เว้นว่างได้ AI จะใช้ Org DNA)"
        }
        className="mt-3 w-full resize-y rounded-lg border border-night-edge bg-night px-3 py-2.5 text-[0.875rem] outline-none focus:border-shine"
      />
      <div className="mt-2">
        <button
          onClick={() => void generate()}
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-lg bg-shine px-4 py-2 font-display text-sm font-semibold text-night transition hover:brightness-110 disabled:opacity-40"
        >
          {busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
          {busy ? "กำลังสร้าง…" : existing ? "สร้างใหม่ทับ" : "สร้างผู้เชี่ยวชาญ"}
        </button>
      </div>

      {/* Reveal: streamed research text */}
      {(busy || report) && (
        <div className="mt-3">
          <p className="mb-1.5 flex items-center gap-1.5 font-mono text-[0.625rem] uppercase tracking-wider text-chalk-dim">
            <Sparkles size={11} className="text-shine" />{" "}
            {busy ? "กำลังค้นคว้าและร่างผู้เชี่ยวชาญ" : "ผลการค้นคว้า / ร่างผู้เชี่ยวชาญ"}
          </p>
          <span className="sr-only" aria-live="polite">
            {busy ? "กำลังค้นคว้าและร่างผู้เชี่ยวชาญ…" : draft ? "ร่างเสร็จแล้ว" : ""}
          </span>
          <div
            ref={revealRef}
            className="scroll-thin max-h-72 overflow-y-auto rounded-lg border border-night-edge bg-night/50 px-3 py-2"
            aria-live="off"
            aria-busy={busy}
          >
            {reportText ? (
              <Markdown>{reportText}</Markdown>
            ) : (
              <span className="text-sm text-chalk-dim">กำลังอ่าน Org DNA และค้นคว้าโดเมน…</span>
            )}
          </div>
        </div>
      )}

      {/* Save the parsed draft */}
      {draft && !busy && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-go/30 bg-go/[0.06] p-3">
          <div className="min-w-0 flex-1">
            <p className="font-display text-sm font-semibold text-chalk">
              {restored ? "กู้คืนร่างที่ยังไม่บันทึก" : "ร่างเสร็จแล้ว"}
              {draft.name ? `: ${draft.name}` : ""}
            </p>
            <p className="mt-0.5 text-[0.75rem] text-chalk-dim">
              {restored
                ? "ร่างเดิมที่ยังไม่ได้บันทึก — กดบันทึกเพื่อเปิดใช้งาน หรือสร้างใหม่ทับ"
                : draft.tagline || "ตรวจรายละเอียดด้านบน แล้วกดบันทึกเพื่อเปิดใช้งานใน workspace"}
              {draft.questionBank?.length ? ` · คำถามเชิงลึก ${draft.questionBank.length} ข้อ` : ""}
            </p>
          </div>
          <button
            onClick={discardDraft}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-night-edge px-3 py-2 text-[0.75rem] text-chalk-dim transition hover:border-halt hover:text-halt"
            title="ทิ้งร่างนี้ (ไม่บันทึก)"
          >
            ล้างร่าง
          </button>
          <button
            onClick={() => void save()}
            className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-shine px-4 py-2 font-display text-sm font-semibold text-night transition hover:brightness-110"
          >
            <Save size={15} /> บันทึก
          </button>
        </div>
      )}
      {existing && (
        <div className="mt-5 border-t border-night-edge pt-4">
          <h3 className="font-display text-sm font-semibold">API จริงที่เดโมของ workspace นี้เรียก</h3>
          <p className="mt-1 text-[0.8125rem] text-chalk-dim">
            ทุกเดโมใน workspace นี้จะดึงและบันทึกข้อมูลผ่าน API เหล่านี้แทนข้อมูลจำลอง
          </p>
          <div className="mt-3">
            <ApiConnectionsEditor value={apis} onChange={setApis} />
          </div>
          <button
            type="button"
            onClick={() => void saveApis()}
            disabled={savingApis}
            className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-shine px-3 py-1.5 text-sm font-medium text-night disabled:opacity-50"
          >
            {savingApis ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} บันทึกการเชื่อม API
          </button>
        </div>
      )}
    </section>
  );
}
