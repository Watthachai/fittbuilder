"use client";

import {
  ArrowRight, Check, ClipboardList, FileText, FlaskConical, Hammer, Loader2, RotateCcw,
  Rocket, ShieldCheck, Sparkles,
} from "lucide-react";
import { VERSION_KEYS, type VersionKey } from "@/lib/version-keys";
import { VERSION_LABEL } from "@/lib/versions";
import { PHASES, phaseDef, phaseIndex, type PhaseId } from "@/lib/phases";

/** Review phases whose advance gate needs an AI-generated report doc. */
const REPORT_PHASES: PhaseId[] = ["verify", "review"];

/** Why the current phase can't advance yet — printed beside the grey button and in its tooltip. */
function gateHint(phase: PhaseId): string {
  switch (phase) {
    case "define":
      return "ยังไม่มี BRD — คุยกับ AI ให้ช่วยร่างก่อน";
    case "plan":
      return "ยังไม่มี PRD — คุยกับ AI ให้ช่วยร่างก่อน";
    case "build":
      return "ยังไม่มีแอป — สั่ง AI ให้สร้างก่อน";
    case "verify":
      return "ยังไม่มีรายงาน Verify — กด “สร้างรายงาน Verify” ก่อน";
    case "review":
      return "ยังไม่มีรายงาน Review — กด “สร้างรายงาน Review” ก่อน";
    default:
      return "ยังทำเฟสนี้ไม่เสร็จ";
  }
}

/** The artefact each phase leaves behind, shown under its name in the rail. */
const PHASE_ICON: Record<PhaseId, typeof FileText> = {
  define: FileText,
  plan: ClipboardList,
  build: Hammer,
  verify: FlaskConical,
  review: ShieldCheck,
  ship: Rocket,
};

interface PhaseStepperProps {
  phase: PhaseId;
  /** What each phase has to show for itself — "BRD.md", "18 ไฟล์", or nothing yet. */
  artefacts?: Partial<Record<PhaseId, string>>;
  busy: boolean;
  /** The current phase's exit gate is satisfied (doc/app ready). */
  canAdvance: boolean;
  /** An app + BRD/PRD exist, so the user can regenerate from the docs. */
  canRework: boolean;
  /** An app + a PRD exist, so the docs can be rewritten from the build (a marketplace project has no BRD). */
  canSyncDocs: boolean;
  /** Multi-party approval tally for the current phase (null = solo project). */
  approval: { approved: number; total: number; mine: boolean } | null;
  onAdvance: () => void;
  /** Click a completed step → jump back to that phase or preview its doc. */
  onStep: (phase: PhaseId) => void;
  /** Force the current review phase's agent to emit its report doc. */
  onGenerateDoc: () => void;
  onRework: () => void;
  /** Rewrite BRD/PRD to describe what the demo actually contains now. */
  onSyncDocs: () => void;
  /** Screens the brief has never heard of — the reason to press that button. */
  undocumented: string[];
  /** Which sellable version is being edited (omit to hide the switch). */
  version?: VersionKey;
  /** Switch the studio to the other version. */
  onVersionChange?: (key: VersionKey) => void;
  switching?: boolean;
}

export default function PhaseStepper({
  phase,
  artefacts = {},
  busy,
  canAdvance,
  canRework,
  canSyncDocs,
  approval,
  onAdvance,
  onStep,
  onGenerateDoc,
  onRework,
  onSyncDocs,
  undocumented,
  version,
  onVersionChange,
  switching = false,
}: PhaseStepperProps) {
  const currentIndex = phaseIndex(phase);
  const isLast = currentIndex === PHASES.length - 1;
  // Shared project: this member approved but others haven't → wait.
  const waiting = approval ? approval.mine && approval.approved < approval.total : false;
  const advanceLabel = approval
    ? `${waiting ? "รออนุมัติ" : "อนุมัติ"} ${approval.approved}/${approval.total}`
    : "อนุมัติ & ไปต่อ";

  return (
    <div className="flex h-14 shrink-0 items-center gap-2 border-b border-night-edge bg-night-panel px-3">
      <ol className="scroll-thin flex min-w-0 shrink items-center gap-0.5 overflow-x-auto">
        {PHASES.map((step, index) => {
          const done = index < currentIndex;
          const active = index === currentIndex;
          const Icon = PHASE_ICON[step.id];
          // The artefact is what makes the rail worth reading: "Plan" alone says
          // where you are, "Plan · PRD.md" says what came of it.
          const artefact = artefacts[step.id];
          // Only completed steps are clickable — they open a doc preview. The
          // active step is where you are; future steps aren't reachable yet.
          return (
            <li key={step.id} className="flex shrink-0 items-center gap-0.5">
              {index > 0 && (
                <span className={`h-px w-3 ${done ? "bg-go/40" : active ? "bg-shine/50" : "bg-night-edge"}`} />
              )}
              <button
                type="button"
                disabled={!done}
                onClick={() => done && onStep(step.id)}
                title={done ? `${step.user} — ย้อนกลับมาแก้ หรือดูเอกสาร` : `${step.user} / ${step.dev} — ${step.blurb}`}
                className={`inline-flex items-center gap-1.5 rounded-lg py-1 pl-1.5 pr-2.5 text-left transition ${
                  active
                    ? "bg-shine text-night"
                    : done
                      ? "cursor-pointer text-go hover:bg-chalk/5"
                      : "cursor-default text-chalk-dim/50"
                }`}
              >
                <span
                  className={`grid size-5 shrink-0 place-items-center rounded-full ${
                    active
                      ? "bg-night/20 text-night"
                      : done
                        ? "bg-go/20 text-go"
                        : "border border-night-edge text-chalk-dim/50"
                  }`}
                >
                  {done ? <Check size={11} /> : <Icon size={11} />}
                </span>
                <span className="min-w-0">
                  <span className={`block text-xs leading-tight ${active ? "font-semibold" : ""}`}>{step.user}</span>
                  <span
                    className={`block truncate font-mono text-[0.625rem] leading-tight ${
                      active ? "text-night/60" : done ? "text-go/60" : "text-chalk-dim/40"
                    }`}
                  >
                    {artefact ?? "—"}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      {/*
        The version switch. Standard and Premium are two BUILDS of one project —
        each exports its own zip, so Code Runner produces two different products.
        A switch inside the generated app would instead ship the paid code in the
        free customer's bundle, which is why the prompt forbids one and this bar
        carries it instead. Sits in the open between the phase steps and the
        phase actions: whoever is about to press "อนุมัติ & ไปต่อ" is exactly who
        needs to know which version they are shipping.
      */}
      <div className="hidden flex-1 sm:block" />
      {version && onVersionChange && (
        <div className="flex shrink-0 items-center gap-1 rounded-full border border-night-edge bg-night p-0.5">
          {VERSION_KEYS.map((key) => {
            const active = key === version;
            return (
              <button
                key={key}
                onClick={() => !active && onVersionChange(key)}
                disabled={busy || switching}
                title={
                  active
                    ? `กำลังแก้เวอร์ชัน${VERSION_LABEL[key]} — Export จะได้ zip ของเวอร์ชันนี้`
                    : `สลับไปแก้เวอร์ชัน${VERSION_LABEL[key]} (เก็บงานเวอร์ชันนี้ไว้ให้อัตโนมัติ)`
                }
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 font-display text-xs transition disabled:cursor-not-allowed disabled:opacity-50 ${
                  active
                    ? key === "premium"
                      ? "bg-amber-400/90 font-semibold text-night"
                      : "bg-chalk/90 font-semibold text-night"
                    : "text-chalk-dim hover:text-chalk"
                }`}
              >
                {switching && !active && <Loader2 size={11} className="animate-spin" />}
                {key === "premium" && <Sparkles size={11} />}
                {VERSION_LABEL[key]}
              </button>
            );
          })}
        </div>
      )}
      <div className="hidden flex-1 sm:block" />

      {canSyncDocs && (
        <button
          onClick={onSyncDocs}
          disabled={busy}
          title={
            undocumented.length
              ? `เอกสารยังไม่พูดถึง ${undocumented.length} หน้าจอที่สร้างไปแล้ว: ${undocumented.join(", ")}`
              : "ให้ AI อ่านเว็บที่สร้างไว้จริง แล้วเขียน BRD/PRD ให้ตรงกับของที่มีอยู่ (เอกสารเท่านั้น ไม่แตะโค้ด)"
          }
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-sm border px-2.5 py-1.5 font-display text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${
            undocumented.length
              ? "border-go/60 text-go hover:bg-go/10"
              : "border-night-edge text-chalk-dim hover:border-shine/60 hover:text-chalk"
          }`}
        >
          <FileText size={12} /> อัปเดตเอกสารจากของจริง
          {/* The count IS the reason to press it — a bare "update?" tag makes
              the user go and look for what changed. */}
          {undocumented.length > 0 && (
            <span className="rounded-full bg-go/20 px-1.5 font-mono text-[0.625rem] tabular-nums">
              {undocumented.length}
            </span>
          )}
        </button>
      )}

      {canRework && (
        <button
          onClick={onRework}
          disabled={busy}
          title="สร้างเว็บใหม่จาก BRD/PRD ปัจจุบัน (แทนที่โค้ดเดิม · ย้อนได้ด้วย Undo)"
          className="inline-flex shrink-0 items-center gap-1.5 rounded-sm border border-night-edge px-2.5 py-1.5 font-display text-xs font-medium text-chalk-dim transition hover:border-shine/60 hover:text-chalk disabled:cursor-not-allowed disabled:opacity-40"
        >
          <RotateCcw size={12} /> สร้างใหม่จากเอกสาร
        </button>
      )}

      {/* Escape hatch: if a review phase's report doc doesn't exist yet, let the
          user (re)generate it so the approve gate can open. */}
      {REPORT_PHASES.includes(phase) && !canAdvance && (
        <button
          onClick={onGenerateDoc}
          disabled={busy}
          title={`ให้ผู้ตรวจสอบสร้างรายงาน ${phaseDef(phase).user} ให้ (docs/${phase.toUpperCase()}.md)`}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-sm border border-shine/50 px-2.5 py-1.5 font-display text-xs font-medium text-shine transition hover:bg-shine/10 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <FileText size={12} /> สร้างรายงาน {phaseDef(phase).user}
        </button>
      )}

      {/* The reason the approve button is grey, in the open: a tooltip alone left
          people asking whether the button was broken (a FITT Voice project lands
          in Define with no BRD yet). */}
      {!isLast && !canAdvance && (
        <span className="hidden min-w-0 max-w-[260px] shrink truncate text-[0.6875rem] text-chalk-dim md:block">
          {gateHint(phase)}
        </span>
      )}

      {/* Shared projects: this stays clickable even after you've approved, so you
          can reopen the modal to see who's still pending. Solo: `waiting` is never
          true (no approval tally), so it advances directly. */}
      {!isLast && (
        <button
          onClick={onAdvance}
          disabled={!canAdvance || busy}
          title={
            !canAdvance
              ? gateHint(phase)
              : approval
                ? waiting
                  ? "คุณอนุมัติแล้ว — รอสมาชิกที่เหลืออนุมัติให้ครบ"
                  : "อนุมัติเฟสนี้ (จะไปต่อเมื่อทุกคนอนุมัติครบ)"
                : "อนุมัติเฟสนี้แล้วไปเฟสถัดไป"
          }
          className="inline-flex shrink-0 items-center gap-1.5 rounded-sm bg-shine px-3 py-1.5 font-display text-xs font-semibold text-night transition hover:bg-shine-soft disabled:cursor-not-allowed disabled:opacity-40"
        >
          {advanceLabel} <ArrowRight size={13} />
        </button>
      )}
    </div>
  );
}
