"use client";

import { useEffect, useState } from "react";
import { CircleCheck, Copy, MessageCircle, TriangleAlert, X } from "lucide-react";
import Overlay from "@/components/ui/Overlay";
import GlassSurface from "@/components/ui/GlassSurface";
import type { LineLink } from "@/lib/line/link";

/**
 * "เชื่อม LINE OA" for a project made from the chat module (รวมแชทลูกค้า).
 *
 * The channel secret and token go to /api/line/connect once and stay on the
 * server; what comes back is the demo's link (address + key), which the studio
 * writes into src/modules/ch/line-link.ts as a new, undoable version.
 */

type Status =
  | { connected: false }
  | { connected: true; name: string; basicId: string; picture: string | null; connectedAt: string; webhookUrl: string };

type Connected = { channel: { name: string; basicId: string }; link: LineLink; webhook: { url: string; ok: boolean; reason: string | null } };

const FIELD =
  "w-full rounded-lg border border-night-edge bg-night px-3 py-2 font-mono text-xs text-chalk outline-none transition placeholder:text-chalk-dim/60 focus:border-shine";
const BUTTON =
  "inline-flex items-center gap-1.5 rounded-sm border border-night-edge px-3 py-1.5 text-xs text-chalk transition hover:border-shine disabled:opacity-40";

export default function LineConnect({
  projectId,
  linkedInProject,
  onLink,
  onClose,
}: {
  projectId: string;
  /** Whether the project's line-link.ts currently carries a link. */
  linkedInProject: boolean;
  /** Write the link (or null to disconnect) into the project's files. */
  onLink: (link: LineLink | null) => void;
  onClose: () => void;
}) {
  const [status, setStatus] = useState<Status | null>(null);
  const [secret, setSecret] = useState("");
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Connected | null>(null);
  const [reconnect, setReconnect] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const r = await fetch(`/api/line/connect?project=${encodeURIComponent(projectId)}`, { cache: "no-store" });
      const body = (await r.json().catch(() => ({}))) as Status & { error?: string };
      if (cancelled) return;
      if (!r.ok) setError(body.error ?? "อ่านสถานะการเชื่อม LINE ไม่สำเร็จ");
      else setStatus(body);
    })();
    return () => {
      cancelled = true;
    };
  }, [projectId]);

  async function connect() {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch("/api/line/connect", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ projectId, secret, token }),
      });
      const body = (await r.json().catch(() => ({}))) as Connected & { error?: string };
      if (!r.ok) {
        setError(body.error ?? `เชื่อมไม่สำเร็จ (สถานะ ${r.status})`);
        return;
      }
      onLink(body.link);
      setResult(body);
      setSecret("");
      setToken("");
      setReconnect(false);
      setStatus({ connected: true, name: body.channel.name, basicId: body.channel.basicId, picture: null, connectedAt: new Date().toISOString(), webhookUrl: body.webhook.url });
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    setError(null);
    try {
      const r = await fetch(`/api/line/connect?project=${encodeURIComponent(projectId)}`, { method: "DELETE" });
      if (!r.ok && r.status !== 204) {
        const body = (await r.json().catch(() => ({}))) as { error?: string };
        setError(body.error ?? "ยกเลิกการเชื่อมไม่สำเร็จ");
        return;
      }
      onLink(null);
      setResult(null);
      setStatus({ connected: false });
    } finally {
      setBusy(false);
    }
  }

  const showForm = status !== null && (!status.connected || reconnect);

  return (
    <Overlay open onClose={onClose} placement="center" blur>
      <GlassSurface strong className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-xl">
        <div className="flex shrink-0 items-center justify-between border-b border-night-edge px-4 py-3">
          <div className="flex items-center gap-2">
            <MessageCircle size={15} className="text-shine" />
            <h2 className="font-display text-[0.9375rem] font-semibold text-chalk">เชื่อม LINE OA</h2>
          </div>
          <button onClick={onClose} aria-label="ปิด" className="rounded-sm border border-night-edge p-1.5 text-chalk-dim transition hover:text-chalk">
            <X size={14} />
          </button>
        </div>

        <div className="scroll-thin flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 text-xs text-chalk-dim">
          <p>
            คนที่ทัก LINE OA จะเข้ามาในกล่องข้อความของระบบรวมแชทในเดโมนี้ภายในไม่กี่วินาที และคำตอบที่พิมพ์ในเดโมจะส่งถึงเขาใน LINE
          </p>
          <p className="rounded border border-amber-300/30 bg-amber-300/10 px-3 py-2 text-amber-200">
            ใครเปิดเดโมนี้ได้ (ในสตูดิโอหรือลิงก์แชร์) จะเห็นและตอบแชท LINE ของ OA นี้ได้ จึงควรใช้ OA ที่ทำไว้สำหรับเดโม ข้อความเก็บไว้ 30 วัน และเดโมตอบได้ภายใน 24 ชม. หลังลูกค้าทักล่าสุด
          </p>

          {error && <p className="rounded border border-halt/40 bg-halt/10 px-3 py-2 text-halt">{error}</p>}
          {status === null && !error && <p>กำลังอ่านสถานะ…</p>}

          {status?.connected && !reconnect && (
            <section className="flex flex-col gap-2 rounded-lg border border-night-edge p-3">
              <div className="flex items-center gap-2 text-chalk">
                <CircleCheck size={14} className="text-go" />
                เชื่อมอยู่กับ <span className="font-semibold">{status.name}</span> {status.basicId}
              </div>
              {!linkedInProject && (
                <p className="text-amber-200">ไฟล์ของโปรเจกต์นี้ไม่มีกุญแจของการเชื่อมแล้ว (อาจกดย้อนกลับไป) กด “ออกกุญแจใหม่” เพื่อให้เดโมอ่านแชทได้อีกครั้ง</p>
              )}
              <WebhookLine url={status.webhookUrl} />
              <div className="flex flex-wrap gap-2 pt-1">
                <button className={BUTTON} disabled={busy} onClick={() => setReconnect(true)}>
                  {linkedInProject ? "เชื่อม OA อื่น" : "ออกกุญแจใหม่"}
                </button>
                <button className={BUTTON + " hover:border-halt hover:text-halt"} disabled={busy} onClick={() => void disconnect()}>
                  ยกเลิกการเชื่อม
                </button>
              </div>
            </section>
          )}

          {result && (
            <section className={`rounded-lg border px-3 py-2 ${result.webhook.ok ? "border-go/40 bg-go/10 text-go" : "border-amber-300/40 bg-amber-300/10 text-amber-200"}`}>
              {result.webhook.ok ? (
                <p>ตั้ง Webhook ให้ OA แล้ว และ LINE ส่งข้อความทดสอบมาถึงแล้ว ลองทัก {result.channel.basicId} จากมือถือได้เลย</p>
              ) : (
                <p className="flex gap-1.5">
                  <TriangleAlert size={13} className="mt-0.5 shrink-0" />
                  เชื่อมแล้ว แต่ Webhook ยังไม่ผ่าน: {result.webhook.reason} — วางที่อยู่ข้างล่างใน LINE Developers Console แล้วกด Verify
                </p>
              )}
            </section>
          )}

          {showForm && (
            <section className="flex flex-col gap-3">
              <ol className="list-decimal space-y-1 pl-4">
                <li>ใน LINE Developers Console เปิด channel แบบ Messaging API ของ OA</li>
                <li>แท็บ Basic settings คัดลอก Channel secret</li>
                <li>แท็บ Messaging API กด Issue ที่ Channel access token (long-lived) แล้วคัดลอก</li>
                <li>ใน LINE Official Account Manager ตั้งค่าการตอบกลับ ปิดข้อความตอบกลับอัตโนมัติ และเปิด Webhook</li>
              </ol>
              <label className="flex flex-col gap-1">
                <span className="text-chalk">Channel secret</span>
                <input className={FIELD} type="password" autoComplete="off" spellCheck={false} value={secret} onChange={(e) => setSecret(e.target.value)} />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-chalk">Channel access token</span>
                <input className={FIELD} type="password" autoComplete="off" spellCheck={false} value={token} onChange={(e) => setToken(e.target.value)} />
              </label>
              <div className="flex gap-2">
                <button
                  className="inline-flex items-center gap-1.5 rounded-sm bg-shine px-3 py-1.5 text-xs font-semibold text-night transition disabled:opacity-40"
                  disabled={busy || !secret.trim() || !token.trim()}
                  onClick={() => void connect()}
                >
                  {busy ? "กำลังเชื่อม…" : "เชื่อม LINE"}
                </button>
                {reconnect && (
                  <button className={BUTTON} onClick={() => setReconnect(false)}>
                    ยกเลิก
                  </button>
                )}
              </div>
              <p>FITT Builder เก็บ secret และ token ไว้บนเซิร์ฟเวอร์เท่านั้น ไม่ใส่ในไฟล์ของโปรเจกต์</p>
            </section>
          )}
        </div>
      </GlassSurface>
    </Overlay>
  );
}

function WebhookLine({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-2 rounded-lg border border-night-edge bg-night px-3 py-2">
      <span className="shrink-0 text-chalk-dim">Webhook</span>
      <span className="min-w-0 flex-1 truncate font-mono text-[0.6875rem] text-chalk-dim">{url}</span>
      <button
        onClick={() => {
          void navigator.clipboard.writeText(url).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          });
        }}
        className="shrink-0 rounded-sm border border-night-edge p-1.5 text-chalk-dim transition hover:text-chalk"
        title="คัดลอกที่อยู่ Webhook"
      >
        <Copy size={12} className={copied ? "text-go" : ""} />
      </button>
    </div>
  );
}
