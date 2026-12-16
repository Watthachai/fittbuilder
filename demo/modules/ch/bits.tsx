import { useEffect, useState } from "react";
import { Badge } from "../ui";
import { PLATFORMS, slaOf } from "./data";
import type { Conversation, Platform } from "./data";

/** The time, moved on every `every` ms, so countdowns and "เมื่อ … ที่แล้ว" stay true while a screen is open. */
export function useNow(every = 30_000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), every);
    return () => clearInterval(t);
  }, [every]);
  return now;
}

export function PlatformDot({ platform }: { platform: Platform }) {
  return <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: PLATFORMS[platform].color }} aria-hidden />;
}

export function PlatformBadge({ platform, real }: { platform: Platform; real?: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
      <PlatformDot platform={platform} />
      {PLATFORMS[platform].name}
      {real && <span className="text-emerald-600 dark:text-emerald-400">· จริง</span>}
    </span>
  );
}

export const clock = (at: number) => new Date(at).toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });

export const dayTime = (at: number) =>
  new Date(at).toLocaleString("th-TH", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** "เมื่อสักครู่", "12 นาที", "3 ชม.", "2 วัน" */
export function since(at: number, now: number): string {
  const m = Math.max(0, Math.round((now - at) / 60_000));
  if (m < 1) return "เมื่อสักครู่";
  if (m < 60) return `${m} นาที`;
  if (m < 24 * 60) return `${Math.floor(m / 60)} ชม.`;
  return `${Math.floor(m / (24 * 60))} วัน`;
}

export function SlaBadge({ c, now }: { c: Conversation; now: number }) {
  const s = slaOf(c, now);
  return (
    <Badge tone={s.tone} dot>
      {s.text}
    </Badge>
  );
}

/* Which chat the inbox opens on when another screen sends someone there. */
let focus: string | null = null;
export const focusChat = (id: string) => {
  focus = id;
};
export const takeFocus = (): string | null => {
  const f = focus;
  focus = null;
  return f;
};
