"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { FileText, Loader2, Plus, Printer, Sparkles, Trash2 } from "lucide-react";
import {
  DEFAULT_CLOSING,
  emptyPoint,
  emptyScreenDoc,
  hasJourney,
  newProposal,
  proposalSteps,
  proposalTimeline,
  screenDocFor,
  stepJourney,
  type ProposalDoc,
  type ProposalPoint,
  type ScreenDoc,
} from "@/lib/proposal";
import { loadProposal, saveProposal } from "@/lib/proposal-store";
import { editFacts, isConfirmed } from "@/lib/proposal-facts";
import { applyPhraseRules, hasOnePager, type OnePager } from "@/lib/proposal-onepager";
import { loadQuote } from "@/lib/quote-store";
import { brandFromOrg, type QuoteDoc } from "@/lib/quote";
import { getProjectLetterhead, nextProjectDocNumber } from "@/lib/orgs";
import { loadUserBrand } from "@/lib/user-brand";
import { listShots, type Shot } from "@/lib/shots";
import { docFileName, formatDocNo } from "@/lib/doc-number";
import type { VersionKey } from "@/lib/version-keys";
import type { ProjectFiles } from "@/lib/types";
import { toast } from "@/lib/toast";
import { printSheet } from "@/lib/print-sheet";
import { restoredDoc } from "@/lib/doc-editions";
import { readProposal } from "./ApprovalBar";
import { DocEditions } from "./DocEditions";
import ProposalModules from "./ProposalModules";
import ProposalFacts from "./ProposalFacts";
import ProposalOnePager from "./ProposalOnePager";
import ProposalGrowth from "./ProposalGrowth";
import ProposalReview from "./ProposalReview";
import ProposalLayoutTabs from "./ProposalLayoutTabs";
import ProposalPrint from "./ProposalPrint";
import DocPreview, { PreviewButton } from "./DocPreview";
import QuoteBrandBar from "./QuoteBrandBar";
import { Field, inputCls, SectionToggle, WordButton } from "./QuoteFields";
import { useSharedDoc } from "./useSharedDoc";
import { CoEditMarks, CoEditors } from "./CoEditMarks";

/**
 * The proposal panel: the argument that goes in front of the quotation.
 *
 * The quotation is loaded READ-ONLY beside the document. It supplies what this
 * sheet is forbidden to own — the schedule, the per-screen descriptions, and
 * the number the price paragraph points at — so the panel shows those as facts,
 * not as fields. Everything editable here is argument: context, points,
 * exclusions, closing.
 */

const label = "font-display text-[0.71875rem] uppercase tracking-widest text-chalk-dim";

export default function Proposal({
  projectId,
  projectName,
  orgId,
  version,
  shots,
  files,
  readOnly,
}: {
  projectId: string;
  projectName: string;
  orgId: string | null;
  /** Which version's inventory this proposal draws on — re-read scoped on print. */
  version: VersionKey;
  shots: Shot[];
  /** Present for parity with Quotation; the AI pass reads docs server-side. */
  files: ProjectFiles | null;
  readOnly: boolean;
}) {
  void files;
  const [quote, setQuote] = useState<QuoteDoc | null>(null);
  const [loading, setLoading] = useState(true);
  // The shots of the paper being printed.
  const [sheet, setSheet] = useState<Shot[] | null>(null);
  const [preview, setPreview] = useState<Shot[] | null>(null);
  const [previewing, setPreviewing] = useState(false);
  // Which export is running; one value for both buttons — see Quotation.
  const [exporting, setExporting] = useState<"pdf" | "word" | null>(null);
  const [writing, setWriting] = useState(false);
  const today = useMemo(() => new Date().toISOString().slice(0, 10), []);
  // Everyone with this proposal open edits one document — see useSharedDoc.
  const { doc, load, edit, editors, focusProps } = useSharedDoc<ProposalDoc>({
    channel: `proposal:${projectId}:${version}`,
    readOnly,
    save: (d) => saveProposal(projectId, version, d),
    reload: () => loadProposal(projectId, version, today),
    saveError: "บันทึกข้อเสนอไม่สำเร็จ",
  });
  // A proposal is printed without approval: only the quotation is approved (case #50).
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    // The default letterhead for this project — workspace brand, or the
    // personal default (migration 0040). Null when neither is set.
    const defaultBrand = async () => {
      if (orgId) {
        const letterhead = await getProjectLetterhead(projectId).catch(() => null);
        return letterhead ? brandFromOrg(letterhead.brand, letterhead.isPartner) : null;
      }
      return (await loadUserBrand().catch(() => null)) ?? null;
    };
    const seed = async () => {
      // The quotation is context either way; the proposal only needs seeding
      // when none is stored yet.
      const [savedQuote, savedDoc] = await Promise.all([
        loadQuote(projectId, version, today).catch(() => null),
        loadProposal(projectId, version, today).catch(() => null),
      ]);
      if (savedDoc) {
        // Backfill a blank letterhead so a default saved after this document
        // was created still shows when the user switches to it (same rule as
        // the quotation). Any filled field means it is left alone.
        const b = savedDoc.brand;
        const blank =
          !b.name && !b.logoUrl && !b.taxId && !b.address && !b.contact && !b.tagline;
        if (blank) {
          const d = await defaultBrand();
          if (d) return { doc: { ...savedDoc, brand: { ...b, ...d } }, quote: savedQuote };
        }
        return { doc: savedDoc, quote: savedQuote };
      }
      const fresh = newProposal(projectName, today);
      // Same customer, same sender, same letterhead as the quotation — typed
      // once there, carried here. The org brand fills whatever the quote lacks.
      if (savedQuote) {
        fresh.customerAttn = savedQuote.customerAttn;
        fresh.customerName = savedQuote.customerName;
        fresh.customerAddress = savedQuote.customerAddress;
        fresh.customerPhone = savedQuote.customerPhone;
        fresh.presentedBy = savedQuote.presentedBy;
        fresh.brand = savedQuote.brand;
        fresh.quoteNo = savedQuote.quoteNo;
      } else if (orgId) {
        const letterhead = await getProjectLetterhead(projectId).catch(() => null);
        if (letterhead) fresh.brand = brandFromOrg(letterhead.brand, letterhead.isPartner);
      } else {
        // No quotation to inherit from and no workspace → the personal default.
        const mine = await loadUserBrand().catch(() => null);
        if (mine) fresh.brand = { ...fresh.brand, ...mine };
      }
      return { doc: fresh, quote: savedQuote };
    };
    void seed().then((r) => {
      if (!alive) return;
      load(r.doc);
      setQuote(r.quote);
      setLoading(false);
    });
    return () => {
      alive = false;
    };
    // Re-load on version change: each tier has its own proposal and quote
    // (migration 0042), so switching swaps both.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, version]);

  const steps = useMemo(() => proposalSteps(shots, quote), [shots, quote]);
  const time = proposalTimeline(quote);

  /**
   * Ask the model to draft the argument.
   *
   * Fills only what is empty — context, points, exclusions each on their own —
   * because a sentence someone wrote outranks a generated one, the same rule
   * the quotation's describe() follows. Nothing empty left to fill is a
   * message, not a silent no-op.
   */
  const draft = async () => {
    if (!doc || readOnly) return;
    // Confirmed facts turn the argument into the first page (spec 2026-12-13);
    // without them the argument is written as it always was.
    // The classic layout writes the argument as it always was, whatever the facts say.
    const classic = doc.layout === "classic";
    const confirmed = !classic && isConfirmed(doc.facts);
    const story = hasOnePager(doc);
    const wantOnePager = confirmed && !story;
    const wantContext = !confirmed && !story && !doc.context.trim();
    const wantPoints = doc.points.every((p) => !p.problem.trim() && !p.feature.trim());
    const wantExcluded = !confirmed && doc.excluded.every((x) => !x.trim());
    const startedFacts = doc.facts.questions.length > 0 || doc.facts.drafts.length > 0 || doc.facts.version > 0;
    if (!classic && !confirmed && !story && startedFacts) {
      toast.info("ยืนยันข้อมูลจากการคุยกับลูกค้าก่อน หน้าแรกจึงเขียนได้", {
        description: "ส่วนอื่นของข้อเสนอจะเขียนตามเดิม",
      });
    }
    // Screens are wanted individually: documenting the two new screens must
    // not depend on the other twenty being empty.
    const wantScreens = steps.filter((st) => !screenDocFor(doc, st.name)).map((st) => st.name);
    if (!wantOnePager && !wantContext && !wantPoints && !wantExcluded && wantScreens.length === 0) {
      toast.info("ทุกส่วนมีข้อความอยู่แล้ว", {
        description: "ลบข้อความในส่วนที่อยากให้เขียนใหม่ก่อน แล้วกดอีกครั้ง",
      });
      return;
    }
    setWriting(true);
    try {
      const res = await fetch("/api/proposal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          projectName,
          screens: steps.map((s) => ({ name: s.name, note: s.note })),
          journey: steps.map(stepJourney).filter((j): j is string => j !== null),
          argument: wantOnePager || wantContext || wantPoints || wantExcluded,
          document: wantScreens,
          // The route writes page 1 from confirmed facts; the classic layout sends none.
          facts: classic ? undefined : doc.facts,
          modules: doc.modules.map((m) => m.name),
          customerName: doc.customerName,
          brandName: doc.brand.name,
          excluded: doc.excluded,
        }),
      });
      const data = (await res.json()) as {
        draft?: {
          context: string;
          points: ProposalPoint[];
          excluded: string[];
          screens: Record<string, ScreenDoc>;
          /** Present when the facts were confirmed: the first page. */
          subject?: string;
          onePager?: OnePager;
          dropped?: number;
        };
        /** The context/points/exclusions answer failed; the screens may still have come back. */
        argumentFailed?: boolean;
        /** Screens asked for that came back without a manual entry. */
        missing?: number;
        error?: string;
      };
      if (!res.ok || !data.draft) {
        toast.error("เขียนข้อเสนอไม่สำเร็จ", { description: data.error });
        return;
      }
      const d = data.draft;
      // Per-screen merge: only screens that had no documentation take the
      // generated one — a sentence someone wrote outranks a generated one,
      // per screen, not per document.
      const wanted = new Set(wantScreens.map((n) => n.trim()));
      const fixed = wantOnePager && d.onePager ? applyPhraseRules(d.onePager, doc.facts.phraseRules) : null;
      const defaultSubject = projectName ? `ข้อเสนอโครงการ ${projectName}` : "ข้อเสนอโครงการ";
      edit((prev) => ({
        ...prev,
        onePager: fixed ? fixed.onePager : prev.onePager,
        subject:
          fixed && d.subject && (!prev.subject.trim() || prev.subject === defaultSubject) ? d.subject : prev.subject,
        context: wantContext && d.context ? d.context : prev.context,
        points: wantPoints && d.points.length ? d.points : prev.points,
        excluded: wantExcluded && d.excluded.length ? d.excluded : prev.excluded,
        screenDocs: {
          ...prev.screenDocs,
          ...Object.fromEntries(
            Object.entries(d.screens ?? {}).filter(([name]) => wanted.has(name.trim()))
          ),
        },
      }));
      if (fixed && fixed.changed > 0) toast.info(`เปลี่ยนคำตามกฎแล้ว ${fixed.changed} จุด`);
      if ((d.dropped ?? 0) > 0) {
        toast.warning(`ตัดข้อที่ไม่มีที่มาออก ${d.dropped} ข้อ`, { description: "ข้อที่อ้างข้อมูลที่ยืนยันแล้วไม่ได้จะไม่ถูกพิมพ์" });
      }
      if (wantOnePager && !d.onePager) {
        toast.warning("ยังเขียนหน้าแรกไม่ได้", { description: "กดร่างอีกครั้ง ระบบจะเขียนเฉพาะส่วนที่ยังว่าง" });
      }
      const missing = data.missing ?? 0;
      if (data.argumentFailed || missing > 0) {
        const left = [
          data.argumentFailed ? "บทนำและข้อปัญหา" : "",
          missing > 0 ? `คู่มืออีก ${missing} จาก ${wantScreens.length} หน้า` : "",
        ].filter(Boolean);
        toast.warning("ร่างได้บางส่วน", {
          description: `ยังขาด${left.join(" และ")} — กดร่างอีกครั้ง ระบบจะเขียนเฉพาะส่วนที่ยังว่าง`,
        });
        return;
      }
      toast.success("ร่างข้อเสนอให้แล้ว", {
        description: "อ่านทวนทุกข้อก่อนส่ง — ลบหรือแก้ได้ทั้งหมด นี่คือเอกสารของคุณ ไม่ใช่ของ AI",
      });
    } catch (e) {
      toast.error("เขียนข้อเสนอไม่สำเร็จ", {
        description: e instanceof Error ? e.message : undefined,
      });
    } finally {
      setWriting(false);
    }
  };

  /** What both exports need first — see Quotation.prepareExport. */
  const prepareExport = async (current: ProposalDoc): Promise<{ docNo: string; shots: Shot[] }> => {
    // Issue the running number on first export and freeze it in (PRP12605-…);
    // a reprint reuses it. Workspace projects only — see Quotation.prepareExport.
    let docNo = current.proposalNo;
    if (orgId && !docNo.startsWith("PRP")) {
      try {
        const letterhead = await getProjectLetterhead(projectId);
        const seq = await nextProjectDocNumber(projectId);
        docNo = formatDocNo("proposal", letterhead?.docCode ?? "", seq);
        edit((d) => ({ ...d, proposalNo: docNo }));
      } catch (e) {
        toast.error("ออกเลขที่เอกสารไม่สำเร็จ", {
          description: e instanceof Error ? e.message : undefined,
        });
      }
    }
    return { docNo, shots: await freshShots() };
  };

  // Re-sign the shot URLs first — same 8-hour-expiry problem the quotation
  // prints around, same fix (lib/print-sheet.ts).
  const freshShots = async (): Promise<Shot[]> => {
    const fresh = await listShots(projectId, version).catch(() => [] as Shot[]);
    return fresh.length > 0 ? fresh : shots;
  };

  /** The paper on screen — no number is issued for it. */
  const openPreview = async () => {
    if (previewing || !doc) return;
    setPreviewing(true);
    try {
      setPreview(await freshShots());
    } finally {
      setPreviewing(false);
    }
  };

  const print = async () => {
    if (exporting || !doc) return;
    setExporting("pdf");
    try {
      const { docNo, shots: printable } = await prepareExport(doc);
      await printSheet(
        () => setSheet(printable),
        () => setSheet(null),
        { fileName: docFileName(docNo, doc.customerName) }
      );
    } finally {
      setExporting(null);
    }
  };

  /** The same paper as a .docx the sender can keep editing in Word (case #27). */
  const saveWord = async () => {
    if (exporting || !doc) return;
    setExporting("word");
    try {
      const { docNo, shots: fresh } = await prepareExport(doc);
      const { saveProposalWord } = await import("@/lib/word-export");
      const { missing } = await saveProposalWord(
        { ...doc, proposalNo: docNo },
        quote,
        fresh,
        docFileName(docNo, doc.customerName)
      );
      if (missing > 0) toast.warning(`ไฟล์ Word ขาดภาพ ${missing} ภาพ`, { description: "โหลดภาพไม่สำเร็จ ลองบันทึกอีกครั้ง" });
    } catch (e) {
      toast.error("บันทึกไฟล์ Word ไม่สำเร็จ", { description: e instanceof Error ? e.message : undefined });
    } finally {
      setExporting(null);
    }
  };

  if (loading || !doc) {
    return (
      <div className="flex flex-1 items-center justify-center gap-2 text-sm text-chalk-dim">
        <Loader2 size={14} className="animate-spin text-shine" /> กำลังเปิดข้อเสนอโครงการ…
      </div>
    );
  }

  const story = hasOnePager(doc);
  // Exclusions are a fact too: editing them un-confirms the facts and clears their AI draft mark.
  const setExcluded = (next: (prev: string[]) => string[]) =>
    edit((d) => ({ ...d, excluded: next(d.excluded), facts: editFacts(d.facts, "excluded", {}) }));

  const setPoint = (id: string, patch: Partial<ProposalPoint>) =>
    edit((d) => ({
      ...d,
      points: d.points.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));

  return (
    <div ref={rootRef} {...focusProps} className="scroll-thin relative min-h-0 flex-1 overflow-y-auto px-5 py-4">
      <CoEditMarks root={rootRef} editors={editors} layout={doc} />
      <CoEditors editors={editors} />
      {/* Full width, same as the quotation panel — the narrow centered column
          read as a form floating in a void once the modal grew this wide. */}
      <div className="flex flex-col gap-3">
        {/* What this sheet is, and what it deliberately is not. */}
        <div className="flex items-start gap-2.5 rounded-xl border border-night-edge p-3.5">
          <FileText size={14} className="mt-0.5 shrink-0 text-shine" />
          <p className="text-[0.78125rem] leading-relaxed text-chalk-dim">
            เอกสารเล่าเรื่อง — ปัญหาของลูกค้า สิ่งที่ระบบทำให้ และผลที่ได้ พร้อมภาพจากการเดินระบบจริง
            <span className="text-chalk"> ไม่มีตัวเลขเงินในใบนี้</span> ราคาอ้างไปที่ใบเสนอราคาแนบ
            สองใบจึงขัดกันไม่ได้
          </p>
        </div>

        <ProposalLayoutTabs layout={doc.layout} onChange={(layout) => edit((d) => ({ ...d, layout }))} readOnly={readOnly} />

        <QuoteBrandBar
          brand={doc.brand}
          projectId={projectId}
          orgId={orgId}
          readOnly={readOnly}
          onChange={(patch) => edit((d) => ({ ...d, brand: { ...d.brand, ...patch } }))}
        />

        {/* Header */}
        <div className="rounded-xl border border-night-edge p-3.5">
          <div className="grid gap-2.5 sm:grid-cols-2">
            <Field label="เรื่อง">
              <input
                value={doc.subject}
                onChange={(e) => edit((d) => ({ ...d, subject: e.target.value }))}
                className={inputCls}
                disabled={readOnly}
              />
            </Field>
            <div className="grid grid-cols-2 gap-2.5">
              <Field label="เลขที่เอกสาร">
                <input
                  value={doc.proposalNo}
                  onChange={(e) => edit((d) => ({ ...d, proposalNo: e.target.value }))}
                  placeholder={`P-${today.replace(/-/g, "")}`}
                  className={inputCls}
                  disabled={readOnly}
                />
              </Field>
              {/* Printed in the header and under the sender's signature. It was
                  set once, when the proposal was first opened, with no field to
                  move it to the day the paper actually goes out. */}
              <Field label="วันที่">
                <input
                  type="date"
                  value={doc.issuedAt}
                  onChange={(e) => edit((d) => ({ ...d, issuedAt: e.target.value }))}
                  className={inputCls}
                  disabled={readOnly}
                />
              </Field>
            </div>
            <Field label="เรียน (ตำแหน่ง/ฝ่าย)">
              <input
                value={doc.customerAttn}
                onChange={(e) => edit((d) => ({ ...d, customerAttn: e.target.value }))}
                className={inputCls}
                disabled={readOnly}
              />
            </Field>
            <Field label="ชื่อลูกค้า / บริษัท">
              <input
                value={doc.customerName}
                onChange={(e) => edit((d) => ({ ...d, customerName: e.target.value }))}
                className={inputCls}
                disabled={readOnly}
              />
            </Field>
            <Field label="ที่อยู่">
              <textarea
                value={doc.customerAddress}
                onChange={(e) => edit((d) => ({ ...d, customerAddress: e.target.value }))}
                rows={2}
                className={inputCls}
                disabled={readOnly}
              />
            </Field>
            <div className="grid content-start gap-2.5">
              <Field label="โทร.">
                <input
                  value={doc.customerPhone}
                  onChange={(e) => edit((d) => ({ ...d, customerPhone: e.target.value }))}
                  className={inputCls}
                  disabled={readOnly}
                />
              </Field>
              <Field label="ผู้นำเสนอ">
                <input
                  value={doc.presentedBy}
                  onChange={(e) => edit((d) => ({ ...d, presentedBy: e.target.value }))}
                  className={inputCls}
                  disabled={readOnly}
                />
              </Field>
            </div>
          </div>
        </div>

        {doc.layout === "new" && (
          <ProposalFacts doc={doc} edit={edit} readOnly={readOnly} projectId={projectId} projectName={projectName} steps={steps} />
        )}
        {doc.layout === "new" && (story || isConfirmed(doc.facts)) && <ProposalOnePager doc={doc} quote={quote} edit={edit} readOnly={readOnly} />}
        {story && <ProposalGrowth doc={doc} edit={edit} readOnly={readOnly} />}
        {story && <ProposalReview doc={doc} quote={quote} edit={edit} readOnly={readOnly} projectId={projectId} />}

        {/* The argument */}
        <div className="rounded-xl border border-night-edge p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-[0.875rem] text-chalk">เนื้อหาข้อเสนอ</h3>
            {!readOnly && (
              <button
                onClick={() => void draft()}
                disabled={writing}
                title="อ่าน BRD/PRD หน้าจอจริง และเส้นทางที่เดินไว้ แล้วร่างให้ — เติมเฉพาะส่วนที่ยังว่าง"
                className="inline-flex items-center gap-1.5 rounded-lg border border-shine/50 px-2.5 py-1 font-display text-[0.78125rem] text-shine transition hover:bg-shine/10 disabled:opacity-40"
              >
                {writing ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : (
                  <Sparkles size={12} />
                )}
                ร่างด้วย AI จากระบบจริง
              </button>
            )}
          </div>

          {/* With a first page this opening is not printed — page one says it. */}
          {!story && <div className="mt-3">
            <Field label="สภาพการทำงานในปัจจุบัน (ก่อนมีระบบนี้)">
              <textarea
                value={doc.context}
                onChange={(e) => edit((d) => ({ ...d, context: e.target.value }))}
                rows={4}
                placeholder={"เช่น ทุกวันนี้ทีมขายจดออเดอร์ลงกระดาษ\n- คีย์ซ้ำตอนเย็นทุกวัน\n- ตัวเลขสต๊อกไม่ตรงกันระหว่างหน้าร้านกับคลัง"}
                className={inputCls}
                disabled={readOnly}
              />
            </Field>
            <p className="mt-1.5 text-[0.78125rem] leading-relaxed text-chalk-dim">
              ขึ้นบรรทัดใหม่แล้วใส่ - นำหน้า จะพิมพ์เป็นข้อ 1. 2. 3.
            </p>
          </div>}

          {/* Points: the three-column argument. */}
          <p className={`mt-4 ${label}`}>{story ? "รายละเอียดแต่ละงาน — ปัญหา → สิ่งที่ระบบทำให้ → ผลที่ได้" : "ปัญหา → สิ่งที่ระบบทำให้ → ผลที่ได้"}</p>
          <div className="mt-2 flex flex-col gap-2.5">
            {doc.points.map((p, i) => (
              <div key={p.id} data-coedit-row={p.id} className="rounded-lg border border-night-edge p-2.5">
                <div className="flex items-start gap-2">
                  <span className="mt-1 shrink-0 font-mono text-[0.71875rem] text-chalk-dim">
                    {i + 1}.
                  </span>
                  <div className="grid flex-1 gap-2 sm:grid-cols-3">
                    {story && (
                      <input
                        value={p.title}
                        onChange={(e) => setPoint(p.id, { title: e.target.value })}
                        placeholder="ชื่องาน เช่น งานขาย (พิมพ์ตัวหนาเหนือปัญหา)"
                        className={`${inputCls} sm:col-span-3`}
                        disabled={readOnly}
                      />
                    )}
                    <textarea
                      value={p.problem}
                      onChange={(e) => setPoint(p.id, { problem: e.target.value })}
                      rows={2}
                      placeholder="ปัญหาที่พบวันนี้"
                      className={inputCls}
                      disabled={readOnly}
                    />
                    <textarea
                      value={p.feature}
                      onChange={(e) => setPoint(p.id, { feature: e.target.value })}
                      rows={2}
                      placeholder="สิ่งที่ระบบทำให้"
                      className={inputCls}
                      disabled={readOnly}
                    />
                    <textarea
                      value={p.outcome}
                      onChange={(e) => setPoint(p.id, { outcome: e.target.value })}
                      rows={2}
                      placeholder="ผลที่ได้"
                      className={inputCls}
                      disabled={readOnly}
                    />
                  </div>
                  {!readOnly && (
                    <button
                      onClick={() =>
                        edit((d) => ({ ...d, points: d.points.filter((x) => x.id !== p.id) }))
                      }
                      aria-label="ลบข้อนี้"
                      className="mt-1 rounded-md p-1 text-chalk-dim transition hover:text-halt"
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          {!readOnly && (
            <button
              onClick={() =>
                edit((d) => ({ ...d, points: [...d.points, emptyPoint(d.points.length)] }))
              }
              className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-night-edge px-2.5 py-1 font-display text-[0.78125rem] text-chalk-dim transition hover:border-shine/60 hover:text-chalk"
            >
              <Plus size={12} /> เพิ่มข้อ
            </button>
          )}

          {/* Exclusions */}
          <p className={`mt-4 ${label}`}>สิ่งที่ไม่รวมในเฟสนี้</p>
          <div className="mt-2 flex flex-col gap-2">
            {doc.excluded.map((x, i) => (
              <div key={i} className="flex items-center gap-2">
                <input
                  value={x}
                  onChange={(e) => setExcluded((prev) => prev.map((v, j) => (j === i ? e.target.value : v)))}
                  className={inputCls}
                  disabled={readOnly}
                />
                {!readOnly && (
                  <button
                    onClick={() => setExcluded((prev) => prev.filter((_, j) => j !== i))}
                    aria-label="ลบรายการนี้"
                    className="rounded-md p-1 text-chalk-dim transition hover:text-halt"
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
            ))}
            {!readOnly && (
              <button
                onClick={() => setExcluded((prev) => [...prev, ""])}
                className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-night-edge px-2.5 py-1 font-display text-[0.78125rem] text-chalk-dim transition hover:border-shine/60 hover:text-chalk"
              >
                <Plus size={12} /> เพิ่มรายการ
              </button>
            )}
          </div>

          {/* With a first page the paper ends on its next-step box instead. */}
          {!story && <div className="mt-4">
            <Field label="ประโยคปิดท้าย">
              <textarea
                value={doc.closing}
                onChange={(e) => edit((d) => ({ ...d, closing: e.target.value }))}
                rows={2}
                placeholder={DEFAULT_CLOSING}
                className={inputCls}
                disabled={readOnly}
              />
            </Field>
          </div>}
        </div>

        <ProposalModules
          doc={doc}
          edit={edit}
          steps={steps}
          projectId={projectId}
          projectName={projectName}
          readOnly={readOnly}
        />

        {/* The demonstrated walk — facts read off the inventory, not fields. */}
        <div className="rounded-xl border border-night-edge p-3.5">
          <SectionToggle
            title={`การใช้งานจริงพร้อมภาพ (${steps.length} หน้า)`}
            hint={
              steps.length === 0
                ? "ยังไม่มีภาพ — ไปที่แท็บแกลเลอรีแล้วกดสแกน ระบบจะเก็บภาพและเส้นทางให้"
                : hasJourney(steps)
                  ? "พิมพ์ภาพทุกหน้าพร้อมเส้นทาง “จากหน้าไหน กดปุ่มอะไร ไปหน้าไหน” ที่บันทึกจากการเดินระบบจริง"
                  : "มีภาพแต่ยังไม่มีเส้นทาง — สแกนอัตโนมัติหรืออัดการใช้งานอีกรอบ จะได้บอกได้ว่ากดปุ่มไหนแล้วเกิดอะไร"
            }
            on={doc.showSteps}
            onChange={(on) => edit((d) => ({ ...d, showSteps: on }))}
            disabled={readOnly}
          />

          {/* The pictures alone: 53 screenshots is most of the paper, and the
              manual below is often what the reader needs (case #19). */}
          {doc.showSteps && steps.length > 0 && (
            <div className="ml-11 mt-3">
              <SectionToggle
                title="ใส่ภาพหน้าจอ"
                hint={
                  doc.showShots
                    ? "ปิดไว้ถ้าต้องการเฉพาะเส้นทางและคำอธิบายแต่ละหน้า เอกสารจะสั้นลงมาก"
                    : "ไม่พิมพ์ภาพ — พิมพ์เฉพาะเส้นทางและคำอธิบายแต่ละหน้า"
                }
                on={doc.showShots}
                onChange={(on) => edit((d) => ({ ...d, showShots: on }))}
                disabled={readOnly}
              />
            </div>
          )}

          {/* The manual: what each captured screen does, how it is used, what
              comes out. One entry per unique screen name — a screen recaptured
              five times is still one screen. Filled by the AI pass, owned by
              whoever edits it. */}
          {doc.showSteps && steps.length > 0 && (
            <div className="mt-3 flex flex-col gap-2.5">
              {[...new Map(steps.map((st) => [st.name.trim(), st])).values()].map((st) => {
                const manual = doc.screenDocs[st.name.trim()] ?? emptyScreenDoc();
                const setField = (field: keyof ScreenDoc, value: string) =>
                  edit((d) => ({
                    ...d,
                    screenDocs: {
                      ...d.screenDocs,
                      [st.name.trim()]: {
                        ...(d.screenDocs[st.name.trim()] ?? emptyScreenDoc()),
                        [field]: value,
                      },
                    },
                  }));
                return (
                  <div key={st.name} className="rounded-lg border border-night-edge p-2.5">
                    <p className="font-display text-[0.78125rem] text-chalk">{st.name}</p>
                    <div className="mt-1.5 grid gap-2 sm:grid-cols-3">
                      <textarea
                        value={manual.does}
                        readOnly={readOnly}
                        rows={2}
                        onChange={(e) => setField("does", e.target.value)}
                        placeholder="ทำอะไร — หน้านี้มีไว้เพื่ออะไร"
                        className={`${inputCls} min-h-[54px] resize-y text-[0.78125rem] leading-relaxed`}
                      />
                      <textarea
                        value={manual.how}
                        readOnly={readOnly}
                        rows={2}
                        onChange={(e) => setField("how", e.target.value)}
                        placeholder={"ขั้นตอน — หนึ่งขั้นต่อบรรทัด เลข 1.1 1.2 ระบบใส่ให้เอง\nเช่น เลือกสีผ้าและขาโซฟา\nกดปุ่มหยิบใส่ตะกร้า"}
                        className={`${inputCls} min-h-[54px] resize-y text-[0.78125rem] leading-relaxed`}
                      />
                      <textarea
                        value={manual.result}
                        readOnly={readOnly}
                        rows={2}
                        onChange={(e) => setField("result", e.target.value)}
                        placeholder="ผลลัพธ์ — จบหน้านี้แล้วได้อะไร"
                        className={`${inputCls} min-h-[54px] resize-y text-[0.78125rem] leading-relaxed`}
                      />
                    </div>
                  </div>
                );
              })}
              <p className="font-mono text-[0.6875rem] text-chalk-dim">
                ช่องที่เว้นว่าง ปุ่ม “ร่างด้วย AI จากระบบจริง” จะเขียนให้ — ช่องที่พิมพ์เองแล้ว AI
                จะไม่แตะ
              </p>
            </div>
          )}
        </div>

        {/* Schedule and price both point at the quotation. */}
        <div className="rounded-xl border border-night-edge p-3.5">
          <h3 className="font-display text-[0.875rem] text-chalk">ตัวเลขที่ดึงจากใบเสนอราคา</h3>
          {time.known ? (
            <p className="mt-1.5 text-[0.78125rem] leading-relaxed text-chalk-dim">
              {time.buildDays > 0 ? (
                <>
                  พัฒนา <span className="font-mono text-chalk">{time.buildDays}</span> วันทำการ ·
                </>
              ) : (
                "ใบเสนอราคาไม่มีรายการที่คิดเป็นวันทำงาน จึงไม่พิมพ์ระยะเวลาพัฒนา ·"
              )}{" "}
              ตรวจรับภายใน <span className="font-mono text-chalk">{time.reviewDays}</span> วัน
              {time.includedMonths > 0 && (
                <>
                  {" "}
                  · ดูแลระบบ <span className="font-mono text-chalk">{time.includedMonths}</span>{" "}
                  เดือนแรกรวมในราคาโครงการ
                </>
              )}{" "}
              — แก้ตัวเลขพวกนี้ที่แท็บใบเสนอราคา ใบนี้จะตามเอง
            </p>
          ) : (
            <p className="mt-1.5 text-[0.78125rem] leading-relaxed text-chalk-dim">
              ยังไม่มีใบเสนอราคา — ส่วนระยะเวลาจะเว้นไว้ ไม่เดาตัวเลขให้ ไปที่แท็บใบเสนอราคาก่อน
            </p>
          )}
          <div className="mt-3">
            <SectionToggle
              title="อ้างถึงใบเสนอราคา"
              hint={
                doc.showQuoteRef
                  ? "พิมพ์เลขที่ใบเสนอราคาที่หัวเอกสาร และหัวข้อ “ราคาและเงื่อนไขการชำระเงิน” ที่ชี้ไปที่ใบนั้น"
                  : "ไม่อ้างถึง — ไม่พิมพ์เลขที่ใบเสนอราคาและหัวข้อราคา ใช้เมื่อส่งข้อเสนอนี้ไปโดยไม่แนบใบเสนอราคา"
              }
              on={doc.showQuoteRef}
              onChange={(on) => edit((d) => ({ ...d, showQuoteRef: on }))}
              disabled={readOnly}
            />
          </div>
          {doc.showQuoteRef && (
            <div className="mt-2.5 max-w-xs">
              <Field label="อ้างถึงใบเสนอราคาเลขที่">
                <input
                  value={doc.quoteNo}
                  onChange={(e) => edit((d) => ({ ...d, quoteNo: e.target.value }))}
                  placeholder={quote?.quoteNo || "Q-…"}
                  className={inputCls}
                  disabled={readOnly}
                />
              </Field>
            </div>
          )}
        </div>

        {/* The short edition: the argument and the scope by module, without the walk. No money either way. */}
        <div className="rounded-xl border border-night-edge p-3.5">
          <SectionToggle
            title="ฉบับย่อ (2–3 หน้า)"
            hint={
              !doc.short
                ? "ฉบับเต็ม — พิมพ์การใช้งานจริงทีละหน้าตามที่ตั้งไว้ด้านบน"
                : doc.modules.length > 0
                  ? "พิมพ์ที่มา ปัญหาที่แก้ ขอบเขตงานตามโมดูล ระยะเวลา สิ่งที่ไม่รวม และช่องลงนาม — ไม่พิมพ์การใช้งานทีละหน้าและภาพหน้าจอ ไม่มีราคา"
                  : "ยังไม่ได้แตกโมดูล — ฉบับย่อจะไม่มีหัวข้อขอบเขตงาน กด “แตกเป็นโมดูลด้วย AI” ด้านบนก่อน"
            }
            on={doc.short}
            onChange={(on) => edit((d) => ({ ...d, short: on }))}
            disabled={readOnly}
          />
        </div>

        {!readOnly && (
          <DocEditions
            key={version}
            projectId={projectId}
            kind="proposal"
            version={version}
            doc={doc}
            read={readProposal}
            onRestore={(saved) => edit((d) => restoredDoc(saved, d))}
          />
        )}
        <PreviewButton busy={previewing} onClick={() => void openPreview()} />
        <button
          onClick={() => void print()}
          disabled={exporting !== null}
          className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-shine px-3 py-2 font-display text-[0.875rem] font-semibold text-night transition hover:brightness-110 disabled:opacity-60"
        >
          {exporting === "pdf" ? (
            <>
              <Loader2 size={13} className="animate-spin" /> กำลังเตรียมภาพ…
            </>
          ) : (
            <>
              <Printer size={13} /> พิมพ์ / บันทึกเป็น PDF
            </>
          )}
        </button>
        <p className="-mt-2 text-center text-[0.71875rem] leading-relaxed text-chalk-dim">
          ในหน้าต่างพิมพ์ เลือกปลายทางเป็น “Save as PDF” — ส่งคู่กับใบเสนอราคาเป็นชุดเดียว
        </p>
        <div className="-mt-3">
          <WordButton
            busy={exporting === "word"}
            disabled={exporting !== null}
            onClick={() => void saveWord()}
          />
        </div>
      </div>

      {sheet &&
        typeof document !== "undefined" &&
        createPortal(<ProposalPrint doc={doc} quote={quote} shots={sheet} />, document.body)}
      {preview && (
        <DocPreview title="ข้อเสนอโครงการ" status={{ kind: "free" }} onClose={() => setPreview(null)}>
          <ProposalPrint doc={doc} quote={quote} shots={preview} />
        </DocPreview>
      )}
    </div>
  );
}
