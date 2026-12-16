import { useState } from "react";
import type { ReactNode } from "react";
import { ArrowRight, Clock, Inbox, MessageCircle, Timer, TriangleAlert, UserX } from "lucide-react";
import { Badge, Button, Card, ColumnChart, FIELD, Note, PageHead, Reveal, StatStrip } from "../ui";
import { useData } from "../kit";
import { AGENTS, CONVERSATIONS, PLATFORMS, PLATFORM_ORDER, SETTINGS, agentOf, contactOf, duration, slaOf, waitingSince } from "./data";
import { PlatformDot, SlaBadge, clock, focusChat, since, useNow } from "./bits";
import { InboxSection } from "./inbox";
import { ContactsSection, OrdersSection } from "./people";
import { AuditSection, AutomationsSection, ChannelsSection, QuickRepliesSection, RoutingSection } from "./setup";
import { LINE, useLineSync } from "./line";

/**
 * รวมแชทลูกค้า — LINE, Facebook, Instagram, TikTok, TikTok Shop, Shopee and
 * Lazada in one inbox. Who is working is picked at the top: what a person may
 * do follows their role, the way the prototype's menu did.
 */

/** Who is working, kept while moving between sections (each section is its own page). */
let acting = "a2";

const TABS = ["กล่องข้อความรวม", "ลูกค้า", "ออเดอร์ Marketplace", "ข้อความตอบด่วน", "กฎแจกงานและ SLA", "ระบบอัตโนมัติ", "ตั้งค่าช่องทาง", "บันทึกประวัติ"];

export default function ChScreen({ section, onOpenSection }: { section?: string; onOpenSection?: (index: number) => void }) {
  const tab = section && TABS.includes(section) ? section : undefined;
  useData();
  const now = useNow();
  const line = useLineSync();
  const [actingId, setActing] = useState(acting);
  const setActingId = (id: string) => {
    acting = id;
    setActing(id);
  };
  const me = agentOf(actingId)!;
  const openInbox = () => onOpenSection?.(0);

  const picker = (
    <label className="flex items-center gap-2 text-[12.5px] text-slate-500 dark:text-slate-400">
      ทำงานในฐานะ
      <select className={FIELD + " py-1.5"} value={actingId} onChange={(e) => setActingId(e.target.value)}>
        {AGENTS.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name} · {a.role}
          </option>
        ))}
      </select>
    </label>
  );

  const doors = (
    <div hidden data-fitt-index>
      <button data-fitt-screen="ภาพรวมแชทลูกค้า" />
      {TABS.map((t) => (
        <button key={t} data-fitt-screen={t} />
      ))}
    </div>
  );

  const lineNote = LINE ? (
    line.error ? (
      <Note tone="bad">LINE จริง ({LINE.name}): {line.error}</Note>
    ) : (
      <Note tone="ok">
        เชื่อม LINE OA จริงแล้ว: {LINE.name} {LINE.basicId}
        {line.lastAt ? ` · อัปเดตล่าสุด ${clock(line.lastAt)}` : " · กำลังอ่านแชท…"}
      </Note>
    )
  ) : null;

  if (!tab) {
    return (
      <>
        <Overview me={me.name} role={me.role} picker={picker} now={now} lineNote={lineNote} onOpenSection={onOpenSection} />
        {doors}
      </>
    );
  }

  return (
    <div>
      <PageHead title="รวมแชทลูกค้า" meta={`${tab} · ${me.name} (${me.role})`} right={<div className="flex flex-wrap items-center gap-2">{picker}</div>} />
      {lineNote && <div className="mb-3">{lineNote}</div>}
      {tab === "กล่องข้อความรวม" && <InboxSection actingId={actingId} now={now} />}
      {tab === "ลูกค้า" && <ContactsSection actingId={actingId} onOpenInbox={openInbox} />}
      {tab === "ออเดอร์ Marketplace" && <OrdersSection onOpenInbox={openInbox} />}
      {tab === "ข้อความตอบด่วน" && <QuickRepliesSection actingId={actingId} />}
      {tab === "กฎแจกงานและ SLA" && <RoutingSection actingId={actingId} />}
      {tab === "ระบบอัตโนมัติ" && <AutomationsSection actingId={actingId} />}
      {tab === "ตั้งค่าช่องทาง" && <ChannelsSection actingId={actingId} />}
      {tab === "บันทึกประวัติ" && <AuditSection />}
      {doors}
    </div>
  );
}

function Overview({
  me,
  role,
  picker,
  now,
  lineNote,
  onOpenSection,
}: {
  me: string;
  role: string;
  picker: ReactNode;
  now: number;
  lineNote: ReactNode;
  onOpenSection?: (index: number) => void;
}) {
  const open = CONVERSATIONS.filter((c) => c.status !== "ปิดแล้ว");
  const over = open.filter((c) => slaOf(c, now).state === "เกินเวลา");
  const nobody = open.filter((c) => c.agentId === null);
  const answered = CONVERSATIONS.filter((c) => c.firstResponseAt !== null);
  const avg = answered.length ? answered.reduce((n, c) => n + (c.firstResponseAt! - c.openedAt), 0) / answered.length : 0;
  const waiting = open
    .map((c) => ({ c, since: waitingSince(c) }))
    .filter((x): x is { c: (typeof open)[number]; since: number } => x.since !== null)
    .sort((a, b) => a.since - b.since);

  const go = (id: string) => {
    focusChat(id);
    onOpenSection?.(0);
  };

  return (
    <div>
      <PageHead
        title="ภาพรวมแชทลูกค้า"
        meta={`${me} · ${role} · ข้อมูล ณ ${clock(now)}`}
        right={
          <div className="flex flex-wrap items-center gap-2">
            {picker}
            {onOpenSection && (
              <Button icon={<Inbox size={15} />} onClick={() => onOpenSection(0)}>
                เปิดกล่องข้อความ
              </Button>
            )}
          </div>
        }
      />
      {lineNote && <div className="mb-3">{lineNote}</div>}
      <Reveal>
        <StatStrip
          title="แชทวันนี้"
          icon={<MessageCircle size={15} />}
          cells={[
            { icon: <Inbox size={15} />, label: "แชทที่เปิดอยู่", value: open.length, sub: `รอลูกค้าตอบ ${open.filter((c) => c.status === "รอลูกค้า").length}`, tone: "info" },
            { icon: <TriangleAlert size={15} />, label: "เกินเวลา SLA", value: over.length, sub: `เป้าตอบภายใน ${SETTINGS.firstResponseMinutes} นาที`, tone: over.length ? "bad" : "ok" },
            { icon: <UserX size={15} />, label: "ยังไม่มีผู้รับผิดชอบ", value: nobody.length, sub: "รอหัวหน้าทีมมอบหมาย", tone: nobody.length ? "warn" : "ok" },
            { icon: <Timer size={15} />, label: "ตอบครั้งแรกเฉลี่ย", value: duration(avg), sub: `จาก ${answered.length} แชท` },
          ]}
        />
      </Reveal>

      <div className="mt-3 grid gap-3 xl:grid-cols-3">
        <Card
          className="xl:col-span-2"
          title="ลูกค้าที่รอคำตอบนานที่สุด"
          action={
            onOpenSection && (
              <Button variant="ghost" icon={<ArrowRight size={14} />} onClick={() => onOpenSection(0)}>
                ดูทั้งหมด
              </Button>
            )
          }
        >
          <div className="px-4 py-3">
            {waiting.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-slate-400">ไม่มีลูกค้ารอคำตอบ</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {waiting.slice(0, 6).map(({ c, since: at }) => (
                  <li key={c.id}>
                    <button onClick={() => go(c.id)} className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <PlatformDot platform={c.platform} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13.5px] font-medium text-slate-800 dark:text-slate-100">
                          {contactOf(c.contactId)?.name}
                          {c.real && <span className="ml-1.5 text-[11px] text-emerald-600">LINE จริง</span>}
                        </div>
                        <div className="truncate text-[12px] text-slate-500">{c.messages.filter((m) => m.dir === "in").at(-1)?.text}</div>
                      </div>
                      <span className="hidden text-[12px] text-slate-500 sm:inline">{agentOf(c.agentId)?.name ?? "ยังไม่มีผู้รับผิดชอบ"}</span>
                      <span className="text-[12px] text-slate-400">รอ {since(at, now)}</span>
                      <SlaBadge c={c} now={now} />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>

        <div className="space-y-3">
          <Card title="แชทที่เปิดอยู่ตามช่องทาง">
            <div className="px-4 py-3">
              <ColumnChart data={PLATFORM_ORDER.map((p) => ({ label: PLATFORMS[p].name, value: open.filter((c) => c.platform === p).length }))} height={150} />
            </div>
          </Card>
          <Card title="งานของทีม">
            <ul className="space-y-2 px-4 py-3">
              {AGENTS.filter((a) => a.role !== "ผู้ดูอย่างเดียว").map((a) => {
                const mine = open.filter((c) => c.agentId === a.id);
                const late = mine.filter((c) => slaOf(c, now).state === "เกินเวลา").length;
                return (
                  <li key={a.id} className="flex items-center gap-2 text-[12.5px]">
                    <span className={"h-2 w-2 rounded-full " + (a.status === "ออนไลน์" ? "bg-emerald-500" : a.status === "ไม่ว่าง" ? "bg-amber-500" : "bg-slate-300")} />
                    <span className="min-w-0 flex-1 truncate text-slate-700 dark:text-slate-200">{a.name}</span>
                    <span className="text-slate-500">{mine.length} แชท</span>
                    {late > 0 && <Badge tone="bad">เกิน {late}</Badge>}
                  </li>
                );
              })}
            </ul>
          </Card>
          {!LINE && (
            <Card title="LINE จริง">
              <p className="flex gap-2 px-4 py-3 text-[12.5px] text-slate-500">
                <Clock size={14} className="mt-0.5 shrink-0" />
                ข้อมูลในหน้านี้เป็นตัวอย่าง สร้างโปรเจกต์จากระบบนี้แล้วกด “เชื่อม LINE” ในสตูดิโอ เพื่อให้คนที่ทัก LINE OA ของคุณเข้ามาในกล่องข้อความนี้จริง
              </p>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
