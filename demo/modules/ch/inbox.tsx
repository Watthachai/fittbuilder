import { useEffect, useMemo, useRef, useState } from "react";
import { CircleAlert, Clock, Handshake, Lock, MessageSquareText, Plus, Send, ShoppingBag, StickyNote, Tag as TagIcon, UserRound, Users, X, Zap } from "lucide-react";
import { Avatar, Badge, Button, Card, FIELD, Search, Segmented, Select } from "../ui";
import { Drawer, Field, FormModal, notify, useData } from "../kit";
import {
  AGENTS, CHANNELS, CONVERSATIONS, DEALS, DEAL_STAGES, PLATFORMS, PLATFORM_ORDER, PRIORITIES, QUICK_REPLIES,
  addNote, agentOf, assign, contactOf, createDeal, duplicatesOf, duration, fuller, expandShortcut, markRead, may, mergeContacts,
  orderTotal, ordersOf, reply, setHumanAgent, setPriority, setStatus, simulateInbound, slaOf, toggleTag, waitingSince, windowOf,
} from "./data";
import type { Conversation, DealStage, Message, Platform, Priority } from "./data";
import { PlatformBadge, PlatformDot, SlaBadge, clock, dayTime, since, takeFocus } from "./bits";
import { sendLineReply } from "./line";

/**
 * กล่องข้อความรวม — the three panes the prototype was built around: every
 * chat in one list, the conversation with the platform's reply window over
 * it, and who the customer is beside it.
 */

const VIEWS = ["ทั้งหมด", "ของฉัน", "ยังไม่มีคนรับ", "เกินเวลา SLA", "ปิดแล้ว"] as const;
type View = (typeof VIEWS)[number];
const ALL = "ทุกช่องทาง";

const lastOf = (c: Conversation): Message | undefined => [...c.messages].reverse().find((m) => !m.note);
const lastAt = (c: Conversation) => c.messages.at(-1)?.at ?? c.openedAt;

export function InboxSection({ actingId, now }: { actingId: string; now: number }) {
  const version = useData();
  const [selected, setSelected] = useState<string | null>(() => takeFocus() ?? CONVERSATIONS.find((c) => c.status !== "ปิดแล้ว")?.id ?? null);
  const [view, setView] = useState<View>("ทั้งหมด");
  const [platform, setPlatform] = useState<string>(ALL);
  const [query, setQuery] = useState("");
  const [aboutOpen, setAboutOpen] = useState(false);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CONVERSATIONS.filter((c) => {
      if (view === "ปิดแล้ว" ? c.status !== "ปิดแล้ว" : c.status === "ปิดแล้ว") return false;
      if (view === "ของฉัน" && c.agentId !== actingId) return false;
      if (view === "ยังไม่มีคนรับ" && c.agentId !== null) return false;
      if (view === "เกินเวลา SLA" && slaOf(c, now).state !== "เกินเวลา") return false;
      if (platform !== ALL && PLATFORMS[c.platform].name !== platform) return false;
      if (!q) return true;
      const who = contactOf(c.contactId);
      return `${who?.name} ${who?.company} ${c.messages.map((m) => m.text).join(" ")}`.toLowerCase().includes(q);
    }).sort((a, b) => lastAt(b) - lastAt(a));
    // `version` moves on every change to the records, which are mutated in place.
  }, [version, view, platform, query, actingId, now]);

  const counts = useMemo(
    () => ({
      ทั้งหมด: CONVERSATIONS.filter((c) => c.status !== "ปิดแล้ว").length,
      ของฉัน: CONVERSATIONS.filter((c) => c.status !== "ปิดแล้ว" && c.agentId === actingId).length,
      ยังไม่มีคนรับ: CONVERSATIONS.filter((c) => c.status !== "ปิดแล้ว" && c.agentId === null).length,
      "เกินเวลา SLA": CONVERSATIONS.filter((c) => c.status !== "ปิดแล้ว" && slaOf(c, now).state === "เกินเวลา").length,
      ปิดแล้ว: CONVERSATIONS.filter((c) => c.status === "ปิดแล้ว").length,
    }),
    [version, actingId, now]
  );

  const current = CONVERSATIONS.find((c) => c.id === selected) ?? null;

  const open = (id: string) => {
    setSelected(id);
    markRead(id);
  };

  const simulate = () => {
    try {
      const c = simulateInbound(actingId);
      notify(`ข้อความใหม่จาก ${contactOf(c.contactId)?.name} ทาง ${PLATFORMS[c.platform].name}`, "info");
      setView("ทั้งหมด");
      open(c.id);
    } catch (e) {
      notify((e as Error).message, "bad");
    }
  };

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(260px,320px)_1fr] 2xl:grid-cols-[minmax(260px,320px)_1fr_300px]">
      <Card className="flex min-h-[520px] flex-col lg:h-[calc(100vh-12rem)]">
        <div className="space-y-2 border-b border-slate-100 p-3 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Search value={query} onChange={setQuery} placeholder="ค้นชื่อ บริษัท หรือข้อความ" className="min-w-0 flex-1" />
            <Button variant="secondary" icon={<Zap size={14} />} onClick={simulate} disabled={!may(actingId, "ดูแลแชท")}>
              จำลอง
            </Button>
          </div>
          <Select value={platform} onChange={setPlatform} options={[ALL, ...PLATFORM_ORDER.map((p) => PLATFORMS[p].name)]} className="w-full" />
          <div>
            <select className={FIELD + " w-full py-2"} value={view} onChange={(e) => setView(e.target.value as View)} aria-label="มุมมอง">
              {VIEWS.map((v) => (
                <option key={v} value={v}>
                  {v} ({counts[v]})
                </option>
              ))}
            </select>
          </div>
        </div>
        <ul className="min-h-0 flex-1 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800">
          {list.length === 0 && <li className="p-6 text-center text-[13px] text-slate-400">ไม่มีแชทในมุมมองนี้</li>}
          {list.map((c) => {
            const who = contactOf(c.contactId);
            const last = lastOf(c);
            return (
              <li key={c.id}>
                <button
                  onClick={() => open(c.id)}
                  className={
                    "flex w-full gap-2.5 px-3 py-2.5 text-left transition " +
                    (c.id === selected ? "bg-violet-50 dark:bg-violet-500/10" : "hover:bg-slate-50 dark:hover:bg-slate-800/40")
                  }
                >
                  <Avatar name={who?.name ?? "?"} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className={"truncate text-[13px] text-slate-800 dark:text-slate-100 " + (c.unread > 0 ? "font-semibold" : "font-medium")}>{who?.name}</span>
                      {c.real && <Badge tone="ok">LINE จริง</Badge>}
                      <span className="ml-auto shrink-0 text-[11px] text-slate-400">{since(lastAt(c), now)}</span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <PlatformDot platform={c.platform} />
                      <span className="truncate text-[12px] text-slate-500 dark:text-slate-400">
                        {last ? `${last.dir === "out" ? "คุณ: " : ""}${last.text}` : "—"}
                      </span>
                      {c.unread > 0 && <span className="ml-auto shrink-0 rounded-full bg-violet-600 px-1.5 text-[10.5px] font-semibold text-white">{c.unread}</span>}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                      {c.status !== "ปิดแล้ว" && <SlaBadge c={c} now={now} />}
                      <span className="truncate">{agentOf(c.agentId)?.name ?? "ยังไม่มีผู้รับผิดชอบ"}</span>
                    </div>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </Card>

      {current ? (
        <ChatPane key={current.id} c={current} actingId={actingId} now={now} onAbout={() => setAboutOpen(true)} />
      ) : (
        <Card className="flex min-h-[520px] items-center justify-center lg:h-[calc(100vh-12rem)]">
          <p className="text-[13px] text-slate-400">เลือกแชทจากรายการทางซ้าย</p>
        </Card>
      )}

      {current && (
        <div className="hidden 2xl:block">
          <ContactPane c={current} actingId={actingId} />
        </div>
      )}
      <Drawer open={aboutOpen && current !== null} title="ข้อมูลลูกค้า" onClose={() => setAboutOpen(false)} width="max-w-md">
        {current && <ContactPane c={current} actingId={actingId} />}
      </Drawer>
    </div>
  );
}

/* ------------------------------------------------------------------ chat */

function ChatPane({ c, actingId, now, onAbout }: { c: Conversation; actingId: string; now: number; onAbout: () => void }) {
  useData();
  const who = contactOf(c.contactId);
  const channel = CHANNELS.find((ch) => ch.id === c.channelId);
  const w = windowOf(c, now);
  const canReply = may(actingId, "ตอบ");
  const canManage = may(actingId, "ดูแลแชท");
  const [mode, setMode] = useState<"ตอบลูกค้า" | "บันทึกภายใน">("ตอบลูกค้า");
  const [text, setText] = useState("");
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [c.messages.length]);

  const suggestions = mode === "ตอบลูกค้า" && text.startsWith("/") ? QUICK_REPLIES.filter((q) => q.shortcut.startsWith(text.trim())) : [];
  const note = mode === "บันทึกภายใน";
  const blocked = note ? (!canManage ? "ผู้ดูอย่างเดียวเขียนบันทึกไม่ได้" : null) : !canReply ? "ผู้ดูอย่างเดียวตอบแชทไม่ได้" : !w.open ? w.reason ?? null : null;

  const send = () => {
    try {
      if (note) {
        addNote(c.id, text, actingId);
      } else {
        const body = expandShortcut(text) ?? text;
        const m = reply(c.id, body, actingId);
        if (c.real) void sendLineReply(c, m);
      }
      setText("");
    } catch (e) {
      notify((e as Error).message, "bad");
    }
  };

  const waiting = waitingSince(c);

  return (
    <Card className="flex min-h-[520px] flex-col lg:h-[calc(100vh-12rem)]">
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
        <Avatar name={who?.name ?? "?"} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate text-[14px] font-semibold text-slate-900 dark:text-slate-50">{who?.name}</span>
            <PlatformBadge platform={c.platform} real={c.real} />
          </div>
          <div className="truncate text-[12px] text-slate-500">{channel?.account}{who?.company ? ` · ${who.company}` : ""}</div>
        </div>
        <Button variant="ghost" icon={<UserRound size={14} />} onClick={onAbout} className="2xl:hidden">
          ข้อมูลลูกค้า
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-2 text-[12px] dark:border-slate-800">
        <label className="flex items-center gap-1.5 text-slate-500">
          <Users size={13} />
          ผู้รับผิดชอบ
          <select
            className={FIELD + " py-1 text-[12.5px]"}
            value={c.agentId ?? ""}
            disabled={!canManage}
            onChange={(e) => assign(c.id, e.target.value || null, actingId)}
          >
            <option value="">ยังไม่มี</option>
            {AGENTS.filter((a) => a.role !== "ผู้ดูอย่างเดียว").map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1.5 text-slate-500">
          ความสำคัญ
          <select className={FIELD + " py-1 text-[12.5px]"} value={c.priority} disabled={!canManage} onChange={(e) => setPriority(c.id, e.target.value as Priority, actingId)}>
            {PRIORITIES.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
        <SlaBadge c={c} now={now} />
        <div className="ml-auto flex gap-2">
          {c.status === "ปิดแล้ว" ? (
            <Button variant="secondary" disabled={!canManage} onClick={() => setStatus(c.id, "เปิด", actingId)}>
              เปิดแชทอีกครั้ง
            </Button>
          ) : (
            <Button variant="secondary" disabled={!canManage} onClick={() => { setStatus(c.id, "ปิดแล้ว", actingId); notify("ปิดแชทแล้ว"); }}>
              ปิดแชท
            </Button>
          )}
        </div>
      </div>

      <div className="border-b border-slate-100 px-4 py-2 dark:border-slate-800">
        {w.open ? (
          <p className="flex items-center gap-1.5 text-[12px] text-slate-500">
            <Clock size={13} />
            {w.closesAt === null ? w.rule : `ตอบได้อีก ${duration(w.closesAt - now)} (ถึง ${dayTime(w.closesAt)}) · ${w.rule}`}
          </p>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <p className="flex items-center gap-1.5 text-[12px] font-medium text-rose-600 dark:text-rose-400">
              <Lock size={13} />
              {w.reason}
            </p>
            {c.platform === "facebook" && !c.humanAgentTag && (
              <Button variant="secondary" disabled={!canManage} onClick={() => setHumanAgent(c.id, true, actingId)}>
                ใช้แท็ก HUMAN_AGENT (ตอบได้ 7 วัน)
              </Button>
            )}
          </div>
        )}
        {c.humanAgentTag && <p className="mt-1 text-[11.5px] text-violet-600">เปิดแท็ก HUMAN_AGENT แล้ว ตอบได้ถึง 7 วันหลังข้อความล่าสุดของลูกค้า</p>}
      </div>

      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto bg-slate-50/60 px-4 py-3 dark:bg-slate-950/40">
        {c.messages.map((m) => (
          <Bubble key={m.id} m={m} />
        ))}
        {waiting !== null && c.status !== "ปิดแล้ว" && (
          <p className="text-center text-[11.5px] text-slate-400">ลูกค้ารอคำตอบมา {since(waiting, now)}</p>
        )}
        <div ref={end} />
      </div>

      <div className="border-t border-slate-100 p-3 dark:border-slate-800">
        <div className="mb-2 flex items-center justify-between gap-2">
          <Segmented options={["ตอบลูกค้า", "บันทึกภายใน"]} value={mode} onChange={(v) => setMode(v as typeof mode)} />
          {!note && <span className={"text-[11.5px] tabular-nums " + (text.length > w.maxChars ? "text-rose-600" : "text-slate-400")}>{text.length.toLocaleString("th-TH")} / {w.maxChars.toLocaleString("th-TH")}</span>}
        </div>
        {suggestions.length > 0 && (
          <ul className="mb-2 max-h-36 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700">
            {suggestions.map((q) => (
              <li key={q.id}>
                <button className="flex w-full items-baseline gap-2 px-3 py-1.5 text-left text-[12.5px] hover:bg-slate-50 dark:hover:bg-slate-800" onClick={() => setText(q.text)}>
                  <span className="font-mono text-violet-600">{q.shortcut}</span>
                  <span className="truncate text-slate-600 dark:text-slate-300">{q.title}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
        {blocked && <p className="mb-2 flex items-center gap-1.5 text-[12px] text-rose-600"><CircleAlert size={13} />{blocked}</p>}
        <div className="flex items-end gap-2">
          <textarea
            className={FIELD + " min-h-[44px] flex-1 resize-y " + (note ? "bg-amber-50 dark:bg-amber-500/10" : "")}
            rows={2}
            value={text}
            disabled={blocked !== null}
            placeholder={note ? "บันทึกที่เห็นเฉพาะทีม" : "พิมพ์ข้อความ หรือพิมพ์ / เพื่อเลือกข้อความตอบด่วน (Ctrl+Enter เพื่อส่ง)"}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing) {
                e.preventDefault();
                send();
              }
            }}
          />
          <Button icon={note ? <StickyNote size={15} /> : <Send size={15} />} disabled={blocked !== null || !text.trim()} onClick={send}>
            {note ? "บันทึก" : "ส่ง"}
          </Button>
        </div>
      </div>
    </Card>
  );
}

function Bubble({ m }: { m: Message }) {
  if (m.dir === "system") {
    return <p className="text-center text-[11.5px] text-slate-400">{m.text} · {clock(m.at)}</p>;
  }
  if (m.note) {
    return (
      <div className="mx-auto max-w-[85%] rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[12.5px] text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-100">
        <div className="mb-0.5 flex items-center gap-1 text-[11px] font-medium"><StickyNote size={12} />บันทึกภายใน · {m.by} · {clock(m.at)}</div>
        <div className="whitespace-pre-wrap">{m.text}</div>
      </div>
    );
  }
  const mine = m.dir === "out";
  return (
    <div className={"flex " + (mine ? "justify-end" : "justify-start")}>
      <div className="max-w-[78%]">
        <div
          className={
            "whitespace-pre-wrap rounded-2xl px-3 py-2 text-[13px] " +
            (mine
              ? m.auto
                ? "rounded-br-sm bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-100"
                : "rounded-br-sm bg-violet-600 text-white"
              : "rounded-bl-sm border border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100")
          }
        >
          {m.text}
        </div>
        <div className={"mt-0.5 flex items-center gap-1.5 text-[10.5px] text-slate-400 " + (mine ? "justify-end" : "")}>
          {mine && <span>{m.auto ? "ระบบอัตโนมัติ" : m.by}</span>}
          <span>{clock(m.at)}</span>
          {m.state === "กำลังส่ง" && <span className="text-amber-600">กำลังส่งทาง LINE…</span>}
          {m.state === "ส่งไม่สำเร็จ" && <span className="text-rose-600">ส่งไม่สำเร็จ: {m.failure}</span>}
        </div>
      </div>
    </div>
  );
}

/* --------------------------------------------------------------- contact */

function ContactPane({ c, actingId }: { c: Conversation; actingId: string }) {
  useData();
  const who = contactOf(c.contactId);
  const [tag, setTag] = useState("");
  const [dealOpen, setDealOpen] = useState(false);
  if (!who) return null;
  const canManage = may(actingId, "ดูแลแชท");
  const dups = duplicatesOf(who.id).map((d) => {
    const [keep, drop] = fuller(who, d) ? [who, d] : [d, who];
    return { d, keep, drop };
  });
  const orders = ordersOf(who.id);
  const deals = DEALS.filter((d) => d.contactId === who.id);

  return (
    <div className="space-y-3">
      <Card title="ลูกค้า">
        <div className="space-y-1.5 px-4 py-3 text-[12.5px]">
          <div className="text-[14px] font-semibold text-slate-900 dark:text-slate-50">{who.name}</div>
          {who.company && <div className="text-slate-600 dark:text-slate-300">{who.company}</div>}
          <div className="text-slate-500">{who.segment}</div>
          {who.phone && <div className="text-slate-500">โทร {who.phone}</div>}
          {who.email && <div className="truncate text-slate-500">{who.email}</div>}
          <div className="flex flex-wrap gap-1.5 pt-1">
            {who.ids.map((i) => (
              <PlatformBadge key={`${i.platform}:${i.userId}`} platform={i.platform as Platform} real={who.real && i.platform === "line"} />
            ))}
          </div>
        </div>
      </Card>

      <Card title="แท็กของแชทนี้">
        <div className="space-y-2 px-4 py-3">
          <div className="flex flex-wrap gap-1.5">
            {c.tags.length === 0 && <span className="text-[12px] text-slate-400">ยังไม่มีแท็ก</span>}
            {c.tags.map((t) => (
              <span key={t} className="inline-flex items-center gap-1 rounded-full bg-violet-50 px-2 py-0.5 text-[11.5px] text-violet-700 dark:bg-violet-500/10 dark:text-violet-300">
                <TagIcon size={11} />
                {t}
                {canManage && (
                  <button aria-label={`เอาแท็ก ${t} ออก`} onClick={() => toggleTag(c.id, t, actingId)}>
                    <X size={11} />
                  </button>
                )}
              </span>
            ))}
          </div>
          {canManage && (
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                toggleTag(c.id, tag, actingId);
                setTag("");
              }}
            >
              <input className={FIELD + " min-w-0 flex-1 py-1.5 text-[12.5px]"} value={tag} onChange={(e) => setTag(e.target.value)} placeholder="เพิ่มแท็ก" />
              <Button type="submit" variant="secondary" disabled={!tag.trim()}>
                เพิ่ม
              </Button>
            </form>
          )}
        </div>
      </Card>

      {dups.length > 0 && (
        <Card title="อาจเป็นลูกค้าคนเดียวกัน">
          <ul className="space-y-2 px-4 py-3">
            {dups.map(({ d, keep, drop }) => (
              <li key={d.id} className="flex items-center gap-2 text-[12.5px]">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium text-slate-800 dark:text-slate-100">{d.name}</div>
                  <div className="text-[11.5px] text-slate-500">{d.ids.map((i) => PLATFORMS[i.platform].name).join(", ")} · {d.phone || d.email}</div>
                </div>
                <Button
                  variant="secondary"
                  disabled={!canManage}
                  onClick={() => {
                    mergeContacts(keep.id, drop.id, actingId);
                    notify(`รวม ${drop.name} เข้ากับ ${keep.name} แล้ว แยกกลับได้ที่หน้าลูกค้า`);
                  }}
                >
                  รวมเป็น {keep.name}
                </Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="ออเดอร์ล่าสุด">
        <div className="px-4 py-3">
          {orders.length === 0 ? (
            <p className="text-[12px] text-slate-400">ไม่มีออเดอร์จาก Marketplace</p>
          ) : (
            <ul className="space-y-2">
              {orders.slice(0, 3).map((o) => (
                <li key={o.id} className="flex items-start gap-2 text-[12.5px]">
                  <ShoppingBag size={14} className="mt-0.5 shrink-0 text-slate-400" />
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-slate-800 dark:text-slate-100">{o.id}</div>
                    <div className="truncate text-[11.5px] text-slate-500">{o.items.map((i) => `${i.name} ×${i.qty}`).join(", ")}</div>
                    {o.tracking && <div className="text-[11.5px] text-slate-500">พัสดุ {o.tracking}</div>}
                  </div>
                  <div className="text-right">
                    <div className="tabular-nums text-slate-800 dark:text-slate-100">{orderTotal(o).toLocaleString("th-TH")} ฿</div>
                    <Badge tone={o.status === "ยกเลิก" ? "bad" : o.status === "สำเร็จ" ? "ok" : "info"}>{o.status}</Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      <Card
        title="ดีล"
        action={
          <Button variant="ghost" icon={<Plus size={14} />} disabled={!canManage} onClick={() => setDealOpen(true)}>
            สร้างดีล
          </Button>
        }
      >
        <div className="px-4 py-3">
          {deals.length === 0 ? (
            <p className="text-[12px] text-slate-400">ยังไม่มีดีลกับลูกค้ารายนี้</p>
          ) : (
            <ul className="space-y-2">
              {deals.map((d) => (
                <li key={d.id} className="flex items-center gap-2 text-[12.5px]">
                  <Handshake size={14} className="shrink-0 text-slate-400" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-slate-800 dark:text-slate-100">{d.title}</div>
                    <div className="text-[11.5px] text-slate-500">{d.id} · {d.by}</div>
                  </div>
                  <div className="text-right">
                    <div className="tabular-nums">{d.value.toLocaleString("th-TH")} ฿</div>
                    <Badge tone={d.stage === "ปิดการขาย" ? "ok" : d.stage === "ไม่สำเร็จ" ? "bad" : "info"}>{d.stage}</Badge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      <DealForm open={dealOpen} conversationId={c.id} actingId={actingId} onClose={() => setDealOpen(false)} />
    </div>
  );
}

function DealForm({ open, conversationId, actingId, onClose }: { open: boolean; conversationId: string; actingId: string; onClose: () => void }) {
  const [title, setTitle] = useState("");
  const [value, setValue] = useState("");
  const [stage, setStage] = useState<DealStage>("เสนอราคา");
  const save = () => {
    try {
      const d = createDeal({ conversationId, title, value: Number(value.replace(/,/g, "")), stage }, actingId);
      notify(`สร้างดีล ${d.id} แล้ว`);
      setTitle("");
      setValue("");
      onClose();
    } catch (e) {
      notify((e as Error).message, "bad");
    }
  };
  return (
    <FormModal open={open} title="สร้างดีลจากแชทนี้" subtitle="ดีลจะผูกกับลูกค้าและแชทนี้" onClose={onClose} size="sm">
      <div className="space-y-3 p-5">
        <Field label="ชื่อดีล">
          <input className={FIELD + " w-full"} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="เช่น ถุงมือนิรภัย 500 คู่" />
        </Field>
        <Field label="มูลค่า (บาท)">
          <input className={FIELD + " w-full"} inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} placeholder="0" />
        </Field>
        <Field label="ขั้นตอน">
          <Select value={stage} onChange={(v) => setStage(v as DealStage)} options={DEAL_STAGES} className="w-full" />
        </Field>
        <div className="flex justify-end gap-2 pt-1">
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button icon={<MessageSquareText size={14} />} onClick={save}>
            สร้างดีล
          </Button>
        </div>
      </div>
    </FormModal>
  );
}

