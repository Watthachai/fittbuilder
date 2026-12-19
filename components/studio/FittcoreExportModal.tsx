"use client";

import { useEffect, useState } from "react";
import { sendMode } from "@/lib/systems";
import { systemOf, type SystemView } from "@/lib/systems-client";
import { Braces, ChevronDown, FileText, Rocket, Send, Server, X } from "lucide-react";
import Markdown from "./Markdown";
import Overlay from "@/components/ui/Overlay";
import GlassSurface from "@/components/ui/GlassSurface";
import type { VersionKey } from "@/lib/version-keys";
import type { ProjectRecord } from "@/lib/types";
import { docsFromFiles } from "@/lib/define";
import {
  buildFittcorePayload,
  buildFittcoreSpec,
  fittcoreBodyPreview,
  FITTCORE_TAG,
  type GatewayIngestResult,
} from "@/lib/fittcore";
import { currentUser } from "@/lib/current-user";
import { emitSystemLog } from "@/lib/team-chat-bus";
import { toast } from "@/lib/toast";
import CloudDelivery, { saveDelivery, type DeliveryChoice } from "./CloudDelivery";

/** Human-readable KB from a raw byte/char count. */
function kb(chars: number): string {
  return `${(chars / 1024).toFixed(chars < 102_400 ? 1 : 0)} KB`;
}

/**
 * PREVIEW-then-send modal for handing a project off to the FITT Code Runner.
 * Shows exactly what will be POSTed (summary + per-file list + the human spec),
 * then on confirm sends `buildFittcorePayload(project)` to /api/fittcore and
 * reports the Runner's queued build (build #, branch).
 */
export default function FittcoreExportModal({
  open,
  onClose,
  project,
  orgName,
  activeVersion,
  onSent,
}: {
  open: boolean;
  onClose: () => void;
  project: ProjectRecord;
  orgName?: string;
  /** Which tier is being handed off — marks zip_name so Code Runner can tell
   *  the paid build from the free one (same project_id, different product). */
  activeVersion: VersionKey;
  /** Fired on a successful hand-off so the studio can persist the "sent" state. */
  onSent?: (result: GatewayIngestResult) => void;
}) {
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<GatewayIngestResult | null>(null);
  const [showSpec, setShowSpec] = useState(false);
  const [showBody, setShowBody] = useState(false);
  const [delivery, setDelivery] = useState<DeliveryChoice>({ target: "local", admin_email: "" });
  // The customer system this project is a module of (undefined while loading).
  // A failed load blocks sending: sent without its system, a module would become a repo of its own.
  const [system, setSystem] = useState<SystemView | null | undefined>(undefined);
  const [systemError, setSystemError] = useState<string | null>(null);
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setSystemError(null);
    void systemOf(project.id)
      .then((s) => !cancelled && setSystem(s))
      .catch((e: unknown) => !cancelled && setSystemError(e instanceof Error ? e.message : "โหลดข้อมูลระบบไม่ได้"));
    return () => {
      cancelled = true;
    };
  }, [open, project.id]);

  if (!open) return null;
  const mode = sendMode(system ?? null, project.id);

  const allFiles = project.files ?? {};
  const files = Object.entries(allFiles)
    .map(([path, content]) => ({ path, size: content.length }))
    .sort((a, b) => a.path.localeCompare(b.path));
  const totalChars = files.reduce((n, f) => n + f.size, 0);
  const docs = docsFromFiles(project.files);
  const promptCount = project.messages.filter((m) => m.role === "user").length;
  const bodyPreview = JSON.stringify(fittcoreBodyPreview(project, orgName, activeVersion, system ?? null), null, 2);

  const close = () => {
    if (sending) return;
    setResult(null);
    setShowSpec(false);
    setShowBody(false);
    onClose();
  };

  const send = async () => {
    setSending(true);
    try {
      // The choice is the project's, kept in FITT Builder; Code Runner's deploy side
      // asks for it when the image is ready. Save it first, or do not send.
      const saveError = await saveDelivery(project.id, delivery);
      if (saveError) throw new Error(saveError);
      const payload = await buildFittcorePayload(project, orgName, activeVersion, system ?? null);
      const res = await fetch("/api/fittcore", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as Partial<GatewayIngestResult> & { error?: string };
      if (!res.ok || !data.jobId) throw new Error(data.error ?? `ส่งไม่สำเร็จ (HTTP ${res.status})`);

      const ok = data as GatewayIngestResult;
      setResult(ok);
      toast.success(
        ok.duplicate
          ? "งานนี้ถูกส่งไปแล้ว — ไม่ส่งซ้ำ (idempotent)"
          : `ส่งสำเร็จ — เข้าคิวแล้ว (${ok.state})`
      );
      // Post the hand-off to the team chat so everyone sees it was sent (who +
      // job) — this persisted message is the shared "sent to Code Runner" record.
      const user = await currentUser();
      const who = user?.name ?? user?.email ?? "สมาชิก";
      emitSystemLog(
        project.id,
        `🚀 ${who} ส่ง build ไป Code Runner แล้ว (${FITTCORE_TAG}) — job ${ok.jobId} · ${ok.state}${ok.duplicate ? " · (ซ้ำ)" : ""}`
      );
      onSent?.(ok); // let the studio persist the durable "sent" chip
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "ส่งไป Code Runner ไม่สำเร็จ");
    } finally {
      setSending(false);
    }
  };

  return (
    <Overlay open onClose={close} placement="center">
      <GlassSurface
        strong
        className="flex h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl"
      >
        {/* Header */}
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-night-edge px-5 py-3.5">
          <div className="flex min-w-0 items-start gap-3">
            <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-shine/10 text-shine">
              <Server size={16} />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="font-display text-sm font-semibold text-chalk">ส่งไป FITT Code Runner</p>
                <span className="shrink-0 rounded-full border border-amber-400/40 bg-amber-400/10 px-2 py-0.5 font-mono text-[0.625rem] font-semibold uppercase tracking-wider text-amber-300">
                  {FITTCORE_TAG}
                </span>
              </div>
              <p className="truncate font-mono text-[0.6875rem] text-chalk-dim">
                target · Watthachai/coderunner_test.git
              </p>
            </div>
          </div>
          <button
            onClick={close}
            disabled={sending}
            aria-label="ปิด"
            className="shrink-0 text-chalk-dim transition hover:text-chalk disabled:opacity-40"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-5 py-4">
          <CloudDelivery projectId={project.id} value={delivery} onChange={setDelivery} editable={!result && !sending} />
          {result ? (
            <SuccessPanel result={result} project={project} />
          ) : (
            <>
              {systemError && (
                <div className="mb-3 rounded-lg border border-rose-400/40 bg-rose-400/10 px-3 py-2.5 text-[0.8125rem] text-rose-200">
                  ยังส่งไม่ได้: โหลดข้อมูลว่าโปรเจกต์นี้อยู่ในระบบไหนไม่สำเร็จ ({systemError}) ปิดแล้วเปิดหน้าต่างนี้ใหม่
                </div>
              )}
              {system && mode.kind !== "standalone" && (
                <div
                  className={`mb-3 rounded-lg border px-3 py-2.5 text-[0.8125rem] ${
                    mode.kind === "blocked" ? "border-rose-400/40 bg-rose-400/10 text-rose-200" : "border-shine/40 bg-shine/[0.06] text-chalk"
                  }`}
                >
                  {mode.kind === "blocked" ? (
                    system.modules.find((m) => m.projectId === project.id)?.crnOwned ? (
                      <>ส่งไม่ได้: {mode.reason}</>
                    ) : (
                      <>ยังส่งไม่ได้: {mode.reason} แล้วจึงส่งโมดูลนี้เพิ่มเข้าระบบ {system.name}</>
                    )
                  ) : mode.kind === "system-base" ? (
                    <>
                      ส่งเป็น: <strong>โมดูลแรก {mode.code}</strong> ของ {system.name} — Code Runner สร้างระบบพร้อมเมนูเลือกโมดูล (A-01) และผู้ใช้กับสิทธิ์ (A-02)
                    </>
                  ) : (
                    <>
                      ส่งเป็น: <strong>เพิ่มโมดูล {mode.code}</strong> เข้าระบบ {system.name} · repo เดียวกับ B-01 · โมดูลที่ส่งไปแล้วไม่ถูกแก้
                    </>
                  )}
                </div>
              )}
              {/* Summary */}
              <div className="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-night-edge bg-night-edge sm:grid-cols-3">
                <Stat label="โปรเจกต์" value={project.name} />
                <Stat label="project_id" value={project.id} mono />
                <Stat label="org_id" value={project.orgId || "—"} mono />
                <Stat label="ไฟล์ (ใน zip)" value={`${files.length} ไฟล์`} />
                <Stat label="ขนาดรวม (ก่อนบีบ)" value={kb(totalChars)} />
                <Stat label="prompts" value={`${promptCount} ข้อความ`} />
                <Stat label="Idea" value={docs.idea ? "มี" : "—"} />
                <Stat label="BRD" value={docs.brd ? "มี" : "—"} />
                <Stat label="PRD" value={docs.prd ? "มี" : "—"} />
                <Stat label="tag" value={FITTCORE_TAG} />
                {orgName ? <Stat label="org_name" value={orgName} /> : null}
              </div>

              {/* File list */}
              <p className="mb-1.5 mt-4 font-display text-xs font-semibold text-chalk-dim">
                ไฟล์ที่จะ zip แล้วส่ง ({files.length}) — agent ฝั่ง Code Runner จะแตกไฟล์เอง
              </p>
              <ul className="scroll-thin max-h-64 overflow-y-auto rounded-lg border border-night-edge bg-night">
                {files.map((f) => (
                  <li
                    key={f.path}
                    className="flex items-center justify-between gap-3 border-b border-night-edge px-3 py-1.5 text-[0.75rem] last:border-b-0"
                  >
                    <span className="truncate font-mono text-chalk/85">{f.path}</span>
                    <span className="shrink-0 font-mono text-[0.6875rem] text-chalk-dim">
                      {kb(f.size)}
                    </span>
                  </li>
                ))}
                {files.length === 0 && (
                  <li className="px-3 py-2 text-[0.75rem] text-chalk-dim">(ยังไม่มีไฟล์)</li>
                )}
              </ul>

              {/* Collapsible human spec */}
              <button
                onClick={() => setShowSpec((v) => !v)}
                className="mt-4 flex w-full items-center gap-2 rounded-lg border border-night-edge bg-night px-3 py-2 text-left text-xs text-chalk/80 transition hover:text-chalk"
              >
                <FileText size={13} className="text-shine" />
                <span className="flex-1 font-display font-semibold">ดู spec แบบเต็ม (Markdown)</span>
                <ChevronDown
                  size={15}
                  className={`shrink-0 text-chalk-dim transition ${showSpec ? "rotate-180" : ""}`}
                />
              </button>
              {showSpec && (
                <div className="scroll-thin mt-2 max-h-96 overflow-y-auto rounded-lg border border-night-edge bg-night px-4 py-3">
                  <Markdown>{buildFittcoreSpec(project)}</Markdown>
                </div>
              )}

              {/* Collapsible raw body preview (the actual wire shape) */}
              <button
                onClick={() => setShowBody((v) => !v)}
                className="mt-2 flex w-full items-center gap-2 rounded-lg border border-night-edge bg-night px-3 py-2 text-left text-xs text-chalk/80 transition hover:text-chalk"
              >
                <Braces size={13} className="text-shine" />
                <span className="flex-1 font-display font-semibold">ดู body (JSON) ที่จะ POST</span>
                <ChevronDown
                  size={15}
                  className={`shrink-0 text-chalk-dim transition ${showBody ? "rotate-180" : ""}`}
                />
              </button>
              {showBody && (
                <div className="mt-2 rounded-lg border border-night-edge bg-night">
                  <p className="border-b border-night-edge px-3 py-1.5 font-mono text-[0.625rem] text-chalk-dim">
                    POST /api/fittcore → Gateway /v1/ingest · idea/brd/zip ถูกย่อในตัวอย่างนี้
                  </p>
                  <pre className="scroll-thin max-h-96 overflow-auto px-3 py-2.5 font-mono text-[0.6875rem] leading-relaxed text-chalk/85">
                    {bodyPreview}
                  </pre>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-night-edge bg-night px-5 py-3">
          {result ? (
            <button
              onClick={close}
              className="inline-flex items-center gap-1.5 rounded-lg bg-shine px-4 py-2 font-display text-sm font-semibold text-night transition hover:bg-shine-soft"
            >
              เสร็จสิ้น
            </button>
          ) : (
            <>
              <button
                onClick={close}
                disabled={sending}
                className="rounded-lg border border-night-edge px-4 py-2 text-sm text-chalk-dim transition hover:border-shine hover:text-chalk disabled:opacity-40"
              >
                ยกเลิก
              </button>
              <button
                onClick={() => void send()}
                disabled={sending || files.length === 0 || system === undefined || systemError !== null || mode.kind === "blocked"}
                className="inline-flex items-center gap-1.5 rounded-lg bg-shine px-4 py-2 font-display text-sm font-semibold text-night transition hover:bg-shine-soft disabled:cursor-not-allowed disabled:opacity-40"
              >
                {sending ? (
                  <>
                    <Rocket size={14} className="animate-pulse" /> กำลังส่ง…
                  </>
                ) : (
                  <>
                    <Send size={14} /> ยืนยันส่ง
                  </>
                )}
              </button>
            </>
          )}
        </div>
      </GlassSurface>
    </Overlay>
  );
}

function Stat({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="bg-night-panel px-3 py-2">
      <p className="font-mono text-[0.625rem] uppercase tracking-wider text-chalk-dim">{label}</p>
      <p className={`truncate text-[0.8125rem] text-chalk ${mono ? "font-mono text-[0.6875rem]" : ""}`} title={value}>
        {value}
      </p>
    </div>
  );
}

function SuccessPanel({ result, project }: { result: GatewayIngestResult; project: ProjectRecord }) {
  return (
    <div>
      <div className="flex items-center gap-3 rounded-lg border border-shine/40 bg-shine/[0.06] px-4 py-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-shine/15 text-shine">
          <Rocket size={18} />
        </span>
        <div>
          <p className="font-display text-sm font-semibold text-chalk">
            {result.duplicate ? "งานนี้ถูกส่งไปแล้ว — ไม่ส่งซ้ำ" : "เข้าคิว build แล้ว"}
          </p>
          <p className="text-[0.75rem] text-chalk-dim">
            สถานะ: {result.state}
            {result.duplicate ? " · idempotent (ยิงซ้ำ key เดิม)" : ""}
          </p>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-night-edge bg-night-edge">
        <Stat label="job_id" value={result.jobId} mono />
        <Stat label="state" value={result.state} mono />
        <Stat label="project_id" value={project.id} mono />
        <Stat label="org_id" value={project.orgId || "—"} mono />
      </div>
      <p className="mt-3 rounded-lg border border-night-edge bg-night px-3 py-2 text-[0.75rem] text-chalk-dim">
        build #, branch และ git remote จะทราบเมื่อ Runner เริ่ม build งานนี้ (ดูสถานะจาก job ภายหลัง)
      </p>
    </div>
  );
}
