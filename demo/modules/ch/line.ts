import { useEffect, useSyncExternalStore } from "react";
import { notify } from "../kit";
import { LINE_LINK } from "./line-link";
import { absorbLine, connectRealLine, settleLineReply } from "./data";
import type { Conversation, LineEvent, LinePerson, Message } from "./data";

/**
 * The demo's side of a real LINE OA. FITT Builder holds the OA's secrets and
 * takes its webhooks; this file only reads what arrived and sends replies,
 * with the key the studio wrote into line-link.ts. With no link (the /erp
 * trial, or a project not connected yet) nothing here runs.
 */

export const LINE = LINE_LINK;

export type LineSync = { connected: boolean; ok: boolean; error: string | null; lastAt: number | null };

const POLL_MS = 3000;
let state: LineSync = { connected: LINE !== null, ok: false, error: null, lastAt: null };
let cursor = 0;
let running = false;
const listeners = new Set<() => void>();

function set(next: Partial<LineSync>) {
  state = { ...state, ...next };
  for (const l of listeners) l();
}

async function pollOnce() {
  if (!LINE) return;
  try {
    const r = await fetch(`${LINE.api}/events?after=${cursor}`, { headers: { authorization: `Bearer ${LINE.key}` } });
    const body = (await r.json().catch(() => ({}))) as { events?: LineEvent[]; people?: LinePerson[]; oa?: { name: string; basicId: string }; error?: string };
    if (!r.ok) {
      set({ ok: false, error: body.error ?? `อ่านแชท LINE ไม่ได้ (สถานะ ${r.status})` });
      return;
    }
    const events = body.events ?? [];
    if (events.length > 0) {
      cursor = events[events.length - 1].id;
      const fresh = absorbLine(events, body.people ?? [], Date.now(), body.oa ?? { name: LINE.name, basicId: LINE.basicId });
      if (fresh > 0) notify(`ข้อความใหม่จาก LINE ${fresh} ข้อความ`, "info");
    }
    set({ ok: true, error: null, lastAt: Date.now() });
  } catch {
    set({ ok: false, error: "ติดต่อ FITT Builder ไม่ได้ จะลองใหม่อัตโนมัติ" });
  }
}

function loop() {
  setTimeout(async () => {
    if (typeof document === "undefined" || document.visibilityState === "visible") await pollOnce();
    loop();
  }, POLL_MS);
}

/** Starts reading the OA once per page (every screen shares it) and reports how it is going. */
export function useLineSync(): LineSync {
  useEffect(() => {
    if (!LINE || running) return;
    running = true;
    connectRealLine({ name: LINE.name, basicId: LINE.basicId });
    // Started once for the page and never stopped: every screen of the module reads the same chats.
    void pollOnce().then(loop);
  }, []);
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
    () => state
  );
}

/** Send a reply already shown as "กำลังส่ง" to the person on LINE, then mark it sent or failed. */
export async function sendLineReply(c: Conversation, m: Message) {
  if (!LINE || !c.lineUserId) return;
  try {
    const r = await fetch(`${LINE.api}/send`, {
      method: "POST",
      headers: { authorization: `Bearer ${LINE.key}`, "content-type": "application/json" },
      body: JSON.stringify({ to: c.lineUserId, text: m.text }),
    });
    const body = (await r.json().catch(() => ({}))) as { event?: { id: number }; error?: string };
    if (!r.ok || !body.event) {
      const failure = body.error ?? `ส่งไม่สำเร็จ (สถานะ ${r.status})`;
      settleLineReply(c.id, m.id, { failure });
      notify(failure, "bad");
      return;
    }
    settleLineReply(c.id, m.id, { eventId: body.event.id });
  } catch {
    settleLineReply(c.id, m.id, { failure: "ติดต่อ FITT Builder ไม่ได้" });
    notify("ส่งข้อความ LINE ไม่สำเร็จ ติดต่อ FITT Builder ไม่ได้", "bad");
  }
}
