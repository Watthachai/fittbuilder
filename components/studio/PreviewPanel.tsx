"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import {
  Code2, ExternalLink, Flag, Loader2, Maximize2, Minimize2, Monitor, RotateCw, Smartphone, Tablet, Wand2,
} from "lucide-react";
import type { AgentAction, GenerationPhase } from "@/lib/types";
import type { CaseKind } from "@/lib/cases";
import type { PhaseId } from "@/lib/phases";
import type { WandTarget } from "@/lib/wand";
import type { MissingImport } from "@/lib/import-check";
import BuildFlow from "./BuildFlow";
import { useDocumentAnalysisBridge } from "./useDocumentAnalysisBridge";

type Viewport = "mobile" | "tablet" | "desktop";

const VIEWPORTS: { id: Viewport; label: string; width: number | null; icon: typeof Monitor }[] = [
  { id: "mobile", label: "375px", width: 375, icon: Smartphone },
  { id: "tablet", label: "768px", width: 768, icon: Tablet },
  { id: "desktop", label: "100%", width: null, icon: Monitor },
];

interface PreviewPanelProps {
  url: string | null;
  previewKey: number;
  documentAnalysisProjectId?: string;
  phase: GenerationPhase;
  supported: boolean;
  /** The build view needs the workflow phase to show what it was built from. */
  build: {
    workflow: PhaseId;
    approved: PhaseId[];
    has: { brd: boolean; prd: boolean };
    actions: AgentAction[];
  };
  /** Runtime error reported from inside the demo iframe (error bridge). */
  runtimeError: { message: string } | null;
  /** Feed the runtime error into an AI fix turn (absent for read-only viewers). */
  onFixError?: () => void;
  onDismissError: () => void;
  onRefresh: () => void;
  /** Open the demo in its own tab (via a portable /share link). */
  onPopOut: () => void;
  /* ——— Wand (absent for read-only viewers) ——— */
  wandOn?: boolean;
  /** True while an AI wand turn is running — the in-iframe frame pulses. */
  wandBusy?: boolean;
  onToggleWand?: () => void;
  /** An element was picked; `anchor` is already in page pixels. */
  onWandPick?: (target: WandTarget, anchor: { x: number; y: number; w: number; h: number }) => void;
  /** Leave wand mode entirely (Esc anywhere, or the ✕ on the mode bar). */
  onWandExit?: () => void;
  /** Bumped by the studio to clear a stale selection / re-measure after a patch. */
  wandNudge?: { clear: number; repaint: number };
  /** Imports with no file behind them — a guaranteed white screen. */
  missingFiles?: MissingImport[];
  onCreateMissingFiles?: () => void;
  /** Entry files the build never wrote, though screens exist (see Studio). */
  missingShell?: string[];
  /** Ask the AI for the shell (absent for read-only viewers). */
  onRebuildShell?: () => void;
  /** Hands the studio a channel into the preview (screen capture drives it). */
  onBridge?: (send: (msg: Record<string, unknown>) => void) => void;
  /** What put the panel in its error phase: the preview pipeline, or an AI turn. */
  failedAt: "preview" | "generation";
  /** The preview could not start and only a page reload starts it again (PreviewBootError). */
  needsReload: boolean;
  /** Files the project has saved — the preview failing does not mean they are gone. */
  savedFiles: number;
  /** Boot the preview again from the saved files (absent for read-only viewers). */
  onRestart?: () => void;
  onShowCode: () => void;
  /** Open a case for the team about what this panel is showing. */
  onReport: (kind: CaseKind, error: string | null) => void;
}

export default function PreviewPanel({
  url,
  previewKey,
  documentAnalysisProjectId,
  phase,
  supported,
  build,
  runtimeError,
  onFixError,
  onDismissError,
  onRefresh,
  onPopOut,
  wandOn = false,
  wandBusy = false,
  onToggleWand,
  onWandPick,
  onWandExit,
  wandNudge,
  missingFiles = [],
  onCreateMissingFiles,
  missingShell = [],
  onRebuildShell,
  onBridge,
  failedAt,
  needsReload,
  savedFiles,
  onRestart,
  onShowCode,
  onReport,
}: PreviewPanelProps) {
  const frameRef = useRef<HTMLIFrameElement>(null);
  useDocumentAnalysisBridge(frameRef, url, documentAnalysisProjectId);
  const [viewport, setViewport] = useState<Viewport>("desktop");
  const active = VIEWPORTS.find((v) => v.id === viewport)!;
  const rootRef = useRef<HTMLDivElement>(null);
  const [isFs, setIsFs] = useState(false);
  // During a mid-session reboot (deps install, undo, rework) the old dev server
  // is already dead but `url` still points at it — showing the iframe then is a
  // guaranteed white screen for the whole install. Show the loader instead.
  const busyBoot = phase === "generating" || phase === "installing" || phase === "starting";
  // Files landing means this app is being rewritten under the preview, whether
  // the turn is streaming here or in another tab — the poller fills the same list.
  const writing = build.actions.filter((a) => a.icon === "file").length;

  // Network watchdog: server-ready is an in-container event — it fires green
  // even when the user's network (corporate proxy, ad-blocker) blocks
  // *.webcontainer-api.io, leaving a silently white iframe. Probe the preview
  // origin once per (re)load; a stale result never shows because the hint is
  // keyed to the exact url+load it probed.
  const [probeFailed, setProbeFailed] = useState<string | null>(null);
  useEffect(() => {
    if (!url || phase !== "ready") return;
    const key = `${url}#${previewKey}`;
    let cancelled = false;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 10_000);
    fetch(url, { mode: "no-cors", cache: "no-store", signal: ctrl.signal })
      .then(() => {
        if (!cancelled) setProbeFailed(null);
      })
      .catch(() => {
        if (!cancelled) setProbeFailed(key);
      })
      .finally(() => clearTimeout(timer));
    return () => {
      cancelled = true;
      ctrl.abort();
      clearTimeout(timer);
    };
  }, [url, previewKey, phase]);
  const netHint = probeFailed !== null && probeFailed === `${url}#${previewKey}`;

  // ——— Wand bridge ———
  // The preview is cross-origin, so selection lives in the iframe (the script the
  // canonical vite.config injects) and only crosses back as normalized rects.
  const tell = useCallback((msg: Record<string, unknown>) => {
    frameRef.current?.contentWindow?.postMessage(msg, "*");
  }, []);

  // The iframe ref lives here, so anything that needs to talk to the demo gets
  // the channel from here rather than reaching for the element itself.
  useEffect(() => {
    onBridge?.(tell);
  }, [onBridge, tell]);

  // Re-announce on every (re)load too: a fresh document starts with the wand off.
  useEffect(() => {
    tell({ __fittWand: wandOn });
  }, [wandOn, previewKey, url, tell]);
  useEffect(() => {
    tell({ __fittWandBusy: wandBusy });
  }, [wandBusy, tell]);

  // Esc must work from the studio side too — the iframe only sees it when the
  // demo has focus, and a user who just clicked the composer does not.
  useEffect(() => {
    if (!wandOn || !onWandExit) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      tell({ __fittWand: false });
      onWandExit();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [wandOn, onWandExit, tell]);

  useEffect(() => {
    if (!onWandPick && !onWandExit) return;
    const onMessage = (e: MessageEvent) => {
      const d = e.data as
        | { __fittWandPick?: boolean; __fittWandExit?: boolean; rect?: WandTarget["rect"] }
        | null;
      if (!d) return;
      if (d.__fittWandExit) {
        onWandExit?.();
        return;
      }
      if (!d.__fittWandPick || !d.rect) return;
      const frame = frameRef.current?.getBoundingClientRect();
      if (!frame) return;
      // Normalized inside the iframe → page pixels, so the composer lands on the
      // element even with the panel resized or a banner pushing things down.
      onWandPick?.(d as unknown as WandTarget, {
        x: frame.left + d.rect.x * frame.width,
        y: frame.top + d.rect.y * frame.height,
        w: d.rect.w * frame.width,
        h: d.rect.h * frame.height,
      });
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [onWandPick, onWandExit]);

  // Selection housekeeping driven by the studio (composer closed / patch applied).
  const nudge = wandNudge?.clear ?? 0;
  useEffect(() => {
    if (nudge) tell({ __fittWandClear: true });
  }, [nudge, tell]);
  const repaint = wandNudge?.repaint ?? 0;
  useEffect(() => {
    if (repaint) tell({ __fittWandRepaint: true });
  }, [repaint, tell]);

  // Highest-priority problem only. Missing files outrank the compile error they
  // cause (naming the files is what the user can act on); a runtime error
  // outranks the network hint, which is a guess.
  const [showAlso, setShowAlso] = useState(false);
  const liveError = runtimeError && !busyBoot ? runtimeError : null;
  const problem: {
    tone: "halt" | "warn";
    title: string;
    body: string;
    detail?: string;
    also?: string;
    action?: { label: string; run: () => void };
    /** What a case about this problem should say (absent for a network hint — nothing to fix on our side). */
    report?: { kind: CaseKind; error: string };
    dismiss?: () => void;
  } | null = missingShell.length
    ? {
        /**
         * Pages with no shell to render them.
         *
         * The sweep says a build is in progress; when it ends there is nothing
         * left saying the preview is not the thing that was just built. A turn
         * that wrote twenty screens and no src/App.tsx leaves the container
         * serving whatever App.tsx was already on disk — on a first build, the
         * scaffold's "กำลังรอบทสนทนา". Silent, and indistinguishable from a
         * build that simply has not started.
         */
        tone: "warn",
        title: `ยังไม่มีไฟล์หลักของแอป ${missingShell.length} ไฟล์`,
        body: `${missingShell.join(" · ")} — มีหน้าจอที่สร้างไว้แล้ว แต่ยังไม่มีไฟล์ที่ประกอบเข้าด้วยกันและเป็นจุดเริ่มของแอป ${
          missingShell.includes("src/main.tsx")
            ? "หน้านี้จึงโหลดสคริปต์ไม่ขึ้น"
            : "หน้านี้จึงยังเป็นหน้าเดิม"
        } — สั่ง AI ให้เขียนให้ครบ`,
        detail: missingShell.join("\n"),
        action: onRebuildShell ? { label: "เขียนไฟล์หลักให้ครบ", run: onRebuildShell } : undefined,
        report: { kind: "preview", error: `ยังไม่มีไฟล์หลักของแอป: ${missingShell.join(", ")}` },
      }
    : missingFiles.length
    ? {
        tone: "warn",
        title: `ไฟล์หาย ${missingFiles.length}`,
        body: `${missingFiles.map((m) => m.expected).join(" · ")} — ถูก import ไว้แต่ยังไม่ถูกสร้าง`,
        detail: missingFiles.map((m) => `${m.expected}  ← ${m.from}`).join("\n"),
        also: liveError?.message,
        action: onCreateMissingFiles
          ? { label: "สร้างไฟล์ที่ขาด", run: onCreateMissingFiles }
          : undefined,
        report: {
          kind: "preview",
          error: `ไฟล์หาย: ${missingFiles.map((m) => `${m.expected} ← ${m.from}`).join(", ")}${
            liveError ? `\n${liveError.message}` : ""
          }`,
        },
      }
    : liveError
      ? {
          tone: "halt",
          title: "แอปมี error",
          body: liveError.message,
          detail: liveError.message,
          action: onFixError ? { label: "ให้ AI แก้เลย", run: onFixError } : undefined,
          report: { kind: "runtime", error: liveError.message },
          dismiss: onDismissError,
        }
      : netHint
        ? {
            tone: "warn",
            title: "เปิด preview ไม่ถึงเซิร์ฟเวอร์",
            body: "ถ้าจอว่างเปล่า เครือข่าย/ส่วนขยาย (proxy บริษัท, ad-blocker) อาจบล็อก webcontainer-api.io — ลองปิดตัวบล็อกหรือเปลี่ยนเครือข่ายแล้วโหลดหน้าใหม่",
          }
        : null;

  // Fullscreen the whole panel (toolbar stays usable; Esc exits via the browser).
  useEffect(() => {
    const onChange = () => setIsFs(document.fullscreenElement === rootRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const toggleFs = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void rootRef.current?.requestFullscreen?.();
  };

  return (
    <div ref={rootRef} className="flex min-h-0 flex-1 flex-col bg-night">
      {/* Toolbar */}
      <div className="flex h-10 shrink-0 items-center gap-2 border-b border-night-edge bg-night-panel px-3">
        <div className="flex items-center rounded-sm border border-night-edge p-0.5">
          {VIEWPORTS.map((v) => (
            <button
              key={v.id}
              onClick={() => setViewport(v.id)}
              title={v.label}
              className={`rounded-[2px] px-2 py-1 transition ${
                viewport === v.id ? "bg-shine text-night" : "text-chalk-dim hover:text-chalk"
              }`}
            >
              <v.icon size={13} />
            </button>
          ))}
        </div>
        <div className="flex min-w-0 flex-1 items-center gap-2 rounded-sm border border-night-edge bg-night px-2.5 py-1">
          {url && phase === "ready" && (
            <span className="live-dot h-1.5 w-1.5 shrink-0 rounded-full bg-go" />
          )}
          <span className="truncate font-mono text-[0.6875rem] text-chalk-dim">
            {url ?? "รอ dev server…"}
          </span>
        </div>
        {onToggleWand && (
          <button
            onClick={onToggleWand}
            disabled={!url || phase !== "ready"}
            title="Wand — ชี้ element ในระบบแล้วแก้ตรงจุด"
            className={`wand-btn flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 font-display text-[0.6875rem] font-semibold transition disabled:opacity-40 ${
              wandOn ? "wand-btn-on" : ""
            }`}
          >
            <Wand2 size={13} />
            Wand
          </button>
        )}
        <button
          onClick={onRefresh}
          disabled={!url}
          title="โหลด preview ใหม่"
          className="rounded-sm border border-night-edge p-1.5 text-chalk-dim transition hover:text-chalk disabled:opacity-40"
        >
          <RotateCw size={13} />
        </button>
        <button
          onClick={toggleFs}
          disabled={!url}
          title={isFs ? "ออกจากเต็มจอ" : "ดูเต็มจอ"}
          className="rounded-sm border border-night-edge p-1.5 text-chalk-dim transition hover:text-chalk disabled:opacity-40"
        >
          {isFs ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
        </button>
        <button
          onClick={onPopOut}
          disabled={!url}
          title="เปิดในแท็บใหม่"
          className="rounded-sm border border-night-edge p-1.5 text-chalk-dim transition hover:text-chalk disabled:opacity-40"
        >
          <ExternalLink size={13} />
        </button>
      </div>

      {/* Wand mode is a modal state over someone's app — say so, and always show
          the way out (Esc is the shortcut, this is the affordance).
          Hidden while a spell runs: the element wears the rainbow, which says
          "working here" far better than a fourth line of chrome repeating it. */}
      {wandOn && !wandBusy && (
        <div className="flex shrink-0 items-center gap-2.5 border-b border-shine/30 bg-shine/10 px-3 py-2">
          <Wand2 size={13} className="shrink-0 text-shine" />
          <span className="min-w-0 flex-1 text-[0.6875rem] leading-relaxed text-chalk">
            โหมด Wand — เลื่อนเมาส์บนระบบแล้ว<b className="text-shine">คลิก element</b>ที่อยากแก้
          </span>
          <button
            onClick={onWandExit}
            className="shrink-0 rounded-md border border-shine/40 px-2 py-0.5 font-display text-[0.6875rem] text-chalk transition hover:bg-shine hover:text-night"
          >
            ออก (Esc)
          </button>
        </div>
      )}

      {/* ONE problem bar. A missing file and the compile error it causes are the
          same problem stated twice, and stacking bars pushes the demo off screen —
          so the most actionable diagnosis wins the slot and the rest stays one
          click away. */}
      {problem && (
        <div
          className={`flex shrink-0 items-center gap-2.5 border-b px-3 py-2 ${
            problem.tone === "halt"
              ? "border-halt/40 bg-halt/10"
              : "border-amber-400/40 bg-amber-400/10"
          }`}
        >
          <span
            className={`shrink-0 font-mono text-[0.6875rem] font-semibold ${
              problem.tone === "halt" ? "text-halt" : "text-amber-300"
            }`}
          >
            ⚠ {problem.title}
          </span>
          <span
            className="min-w-0 flex-1 truncate font-mono text-[0.6875rem] text-chalk-dim"
            title={problem.detail}
          >
            {problem.body}
          </span>
          {/* The cause we suppressed is still one click away, never lost. */}
          {problem.also && (
            <button
              onClick={() => setShowAlso((v) => !v)}
              className="shrink-0 rounded-md border border-night-edge px-2 py-0.5 font-display text-[0.6875rem] text-chalk-dim transition hover:text-chalk"
            >
              {showAlso ? "ซ่อน error" : "ดู error"}
            </button>
          )}
          {problem.action && (
            <button
              onClick={problem.action.run}
              className="shrink-0 rounded-md bg-shine px-2.5 py-1 font-display text-[0.75rem] font-semibold text-night transition hover:brightness-110"
            >
              ✦ {problem.action.label}
            </button>
          )}
          {problem.report && (
            <button
              onClick={() => onReport(problem.report!.kind, problem.report!.error)}
              title="ส่งเรื่องนี้ให้ทีมดูแล พร้อมข้อความ error และล็อก"
              className="inline-flex shrink-0 items-center gap-1 rounded-md bg-red-600 px-2.5 py-1 font-display text-[0.75rem] font-semibold text-white transition hover:bg-red-500"
            >
              <Flag size={12} /> รายงาน
            </button>
          )}
          {problem.dismiss && (
            <button
              onClick={problem.dismiss}
              aria-label="ปิดแจ้งเตือน"
              className="shrink-0 rounded-md px-1.5 py-1 text-[0.75rem] text-chalk-dim transition hover:text-chalk"
            >
              ✕
            </button>
          )}
        </div>
      )}
      {problem?.also && showAlso && (
        <pre className="scroll-thin max-h-28 shrink-0 overflow-auto border-b border-night-edge bg-night px-3 py-2 font-mono text-[0.625rem] leading-relaxed text-chalk-dim">
          {problem.also}
        </pre>
      )}

      {/* Stage */}
      <div className="bg-grid flex min-h-0 flex-1 items-stretch justify-center overflow-hidden p-0">
        {!supported ? (
          <CenterNote
            title="เบราว์เซอร์นี้ไม่รองรับ live preview"
            body="ถ้าเพิ่งเปิดหน้านี้ อาจยังโหลดไม่เสร็จ — ลองโหลดหน้าใหม่ดูก่อน ต้องใช้ Chrome/Edge เวอร์ชันล่าสุด (cross-origin isolation) · ระหว่างนี้ดูและแก้โค้ดได้ในแท็บ Code"
            action={
              <button
                onClick={() => window.location.reload()}
                className="mt-4 inline-flex items-center gap-2 rounded-lg bg-halt px-5 py-2.5 text-sm font-semibold text-white shadow-lg transition hover:brightness-110"
              >
                <RotateCw size={15} /> โหลดหน้าใหม่
              </button>
            }
          />
        ) : url && !busyBoot ? (
          <div
            className="relative my-0 flex h-full justify-center transition-all"
            style={{ width: isFs || !active.width ? "100%" : `${active.width}px` }}
          >
            <iframe
              ref={frameRef}
              key={previewKey}
              src={url}
              onLoad={() => tell({ __fittWand: wandOn })}
              sandbox="allow-scripts allow-same-origin allow-forms"
              className={`h-full w-full bg-chalk ${!isFs && active.width ? "border-x border-night-edge" : ""}`}
              title="Demo preview"
            />
            {/*
              A build with a server already running never flips the phase — the
              files stream into the live container and hot-reload in place, which
              is the point. But until enough of them land the iframe still shows
              whatever was there before, and on a first build that is the
              scaffold saying "กำลังรอบทสนทนา" while eighteen files are being
              written beside it. So the preview is marked as being worked on
              rather than replaced: the sweep says something is happening, the
              chip says what.
            */}
            {writing > 0 && (
              <div className="pointer-events-none absolute inset-0 z-10">
                <div className="preview-sweep absolute inset-0" />
                <span className="glass absolute bottom-3 left-3 inline-flex items-center gap-2 rounded-full py-1.5 pl-2.5 pr-3 text-[0.71875rem] text-chalk shadow-lg">
                  <Loader2 size={12} className="animate-spin text-shine" />
                  กำลังสร้างหน้านี้ใหม่ · {writing} ไฟล์
                </span>
              </div>
            )}
          </div>
        ) : phase === "error" ? (
          /*
            The build saves its files BEFORE the preview boots, so this screen
            usually means the preview failed (an install, the dev server), not
            the work. Saying so is the difference between "my work is gone" and
            "the preview needs another go".
          */
          <CenterNote
            title={needsReload ? "ตัวพรีวิวเริ่มทำงานไม่ได้" : failedAt === "preview" ? "เปิด preview ไม่ขึ้น" : "สร้างไม่สำเร็จ"}
            body={
              needsReload
                ? `${savedFiles > 0 ? `งานไม่ได้หาย ไฟล์ ${savedFiles} ไฟล์บันทึกไว้แล้ว — ` : ""}ต้องโหลดหน้าใหม่จึงจะเริ่มได้อีก มักเกิดจากหน่วยความจำเครื่องไม่พอหรือเน็ตสะดุด ปิดแท็บและโปรแกรมอื่นก่อนโหลดใหม่`
                : savedFiles > 0
                  ? `งานไม่ได้หาย ไฟล์ ${savedFiles} ไฟล์บันทึกไว้แล้ว — ดูสาเหตุได้ที่แถบด้านล่าง ลองเปิดใหม่ หรือส่งเรื่องให้ทีม`
                  : "ดูสาเหตุได้ที่แถบด้านล่าง ลองเปิดใหม่ หรือส่งเรื่องให้ทีม"
            }
            action={
              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {needsReload ? (
                  <button
                    onClick={() => window.location.reload()}
                    className="inline-flex items-center gap-1.5 rounded-full bg-shine px-4 py-2 font-display text-[0.8125rem] font-semibold text-night transition hover:brightness-110"
                  >
                    <RotateCw size={14} /> โหลดหน้าใหม่
                  </button>
                ) : onRestart && (
                  <button
                    onClick={onRestart}
                    className="inline-flex items-center gap-1.5 rounded-full bg-shine px-4 py-2 font-display text-[0.8125rem] font-semibold text-night transition hover:brightness-110"
                  >
                    <RotateCw size={14} /> ลองเปิดใหม่
                  </button>
                )}
                {savedFiles > 0 && (
                  <button
                    onClick={onShowCode}
                    className="inline-flex items-center gap-1.5 rounded-full border border-night-edge px-4 py-2 font-display text-[0.8125rem] text-chalk transition hover:bg-chalk/5"
                  >
                    <Code2 size={14} /> ดูโค้ด
                  </button>
                )}
                <button
                  onClick={() => onReport(failedAt, null)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-4 py-2 font-display text-[0.8125rem] font-semibold text-white transition hover:bg-red-500"
                >
                  <Flag size={14} /> รายงานปัญหา
                </button>
              </div>
            }
          />
        ) : (
          <BuildFlow
            phase={phase}
            workflow={build.workflow}
            approved={build.approved}
            has={build.has}
            actions={build.actions}
          />
        )}
      </div>
    </div>
  );
}

function CenterNote({
  title,
  body,
  pulse,
  action,
}: {
  title: string;
  body?: string;
  pulse?: boolean;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 self-center px-8 text-center">
      <div className="max-w-sm rounded-2xl border border-night-edge bg-night-panel px-8 py-6">
        <p className={`font-display text-[0.9375rem] text-chalk ${pulse ? "animate-pulse" : ""}`}>
          {title}
        </p>
        {body && <p className="mt-1.5 text-[0.8125rem] leading-relaxed text-chalk-dim">{body}</p>}
        {action}
      </div>
    </div>
  );
}
