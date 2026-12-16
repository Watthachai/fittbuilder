import { useMemo, useState } from "react";
import { Bot, Download, Pencil, Plus, Trash2 } from "lucide-react";
import { Badge, Button, Card, FIELD, Note, Search, Select } from "../ui";
import { ConfirmDialog, DataTable, Field, FormModal, downloadCsv, notify, useData } from "../kit";
import type { Column } from "../kit";
import {
  AGENTS, AUDIT, AUDIT_ACTIONS, AUTOMATIONS, CHANNELS, CONVERSATIONS, PLATFORMS, PLATFORM_ORDER, QUICK_REPLIES, RULES, SETTINGS, STRATEGIES,
  may, removeQuickReply, saveAutomationText, saveQuickReply, saveRule, setAutomationActive, setChannelEnabled, setRuleActive, setServiceHours, windowOf,
} from "./data";
import type { AuditEntry, Platform, QuickReply, Rule, Strategy } from "./data";
import { PlatformBadge, PlatformDot, dayTime } from "./bits";
import { LINE } from "./line";

/** ข้อความตอบด่วน · กฎแจกงานและ SLA · ระบบอัตโนมัติ · ตั้งค่าช่องทาง · บันทึกประวัติ */

function Toggle({ on, disabled, onChange, label }: { on: boolean; disabled?: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!on)}
      className={
        "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition disabled:cursor-not-allowed disabled:opacity-50 " +
        (on ? "bg-violet-600" : "bg-slate-300 dark:bg-slate-700")
      }
    >
      <span className={"inline-block h-5 w-5 rounded-full bg-white shadow transition " + (on ? "translate-x-5" : "translate-x-0.5")} />
    </button>
  );
}

const tryDo = (fn: () => void, done?: string) => {
  try {
    fn();
    if (done) notify(done);
  } catch (e) {
    notify((e as Error).message, "bad");
  }
};

/* ---------------------------------------------------------- quick replies */

const EMPTY_REPLY: QuickReply = { id: "", shortcut: "/", title: "", category: "ทั่วไป", text: "" };

export function QuickRepliesSection({ actingId }: { actingId: string }) {
  const version = useData();
  const [editing, setEditing] = useState<QuickReply | null>(null);
  const [removing, setRemoving] = useState<QuickReply | null>(null);
  const can = may(actingId, "ตั้งค่า");
  const rows = useMemo(() => [...QUICK_REPLIES], [version]);
  const columns: Column<QuickReply>[] = [
    { key: "shortcut", header: "คีย์ลัด", cell: (q) => <span className="font-mono text-violet-600">{q.shortcut}</span>, sort: (a, b) => a.shortcut.localeCompare(b.shortcut) },
    { key: "title", header: "ชื่อ", cell: (q) => q.title },
    { key: "category", header: "หมวด", cell: (q) => q.category },
    { key: "text", header: "ข้อความ", cell: (q) => <span className="line-clamp-2 text-slate-600 dark:text-slate-300">{q.text}</span> },
  ];
  return (
    <>
      <Note tone="info">พิมพ์คีย์ลัดในช่องตอบแชท เช่น /greeting ระบบจะแนะนำข้อความให้เลือก หรือพิมพ์คีย์ลัดเต็มแล้วกดส่งเพื่อส่งข้อความนั้นทันที</Note>
      <div className="mt-3">
        <DataTable
          rows={rows}
          columns={columns}
          getId={(q) => q.id}
          onOpen={can ? (q) => setEditing({ ...q }) : undefined}
          toolbar={
            <Button icon={<Plus size={14} />} disabled={!can} onClick={() => setEditing({ ...EMPTY_REPLY })}>
              เพิ่มข้อความตอบด่วน
            </Button>
          }
          trailing={(q) =>
            can ? (
              <button aria-label={`ลบ ${q.shortcut}`} className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600" onClick={() => setRemoving(q)}>
                <Trash2 size={14} />
              </button>
            ) : null
          }
        />
      </div>
      <FormModal open={editing !== null} title={editing?.id ? `แก้ ${editing.shortcut}` : "เพิ่มข้อความตอบด่วน"} onClose={() => setEditing(null)}>
        {editing && (
          <div className="space-y-3 p-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="คีย์ลัด" hint="ขึ้นต้นด้วย / เช่น /greeting">
                <input className={FIELD + " w-full font-mono"} value={editing.shortcut} onChange={(e) => setEditing({ ...editing, shortcut: e.target.value })} />
              </Field>
              <Field label="หมวด">
                <input className={FIELD + " w-full"} value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value })} />
              </Field>
            </div>
            <Field label="ชื่อ">
              <input className={FIELD + " w-full"} value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
            </Field>
            <Field label="ข้อความ">
              <textarea className={FIELD + " w-full"} rows={4} value={editing.text} onChange={(e) => setEditing({ ...editing, text: e.target.value })} />
            </Field>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditing(null)}>
                ยกเลิก
              </Button>
              <Button onClick={() => tryDo(() => { saveQuickReply(editing, actingId); setEditing(null); }, "บันทึกข้อความตอบด่วนแล้ว")}>บันทึก</Button>
            </div>
          </div>
        )}
      </FormModal>
      <ConfirmDialog
        open={removing !== null}
        title="ลบข้อความตอบด่วน"
        body="คีย์ลัดนี้จะใช้ในช่องตอบแชทไม่ได้อีก"
        subject={removing?.shortcut}
        confirmLabel="ลบ"
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          if (removing) tryDo(() => removeQuickReply(removing.id, actingId), `ลบ ${removing.shortcut} แล้ว`);
          setRemoving(null);
        }}
      />
    </>
  );
}

/* ------------------------------------------------------- routing and SLA */

export function RoutingSection({ actingId }: { actingId: string }) {
  useData();
  const can = may(actingId, "ตั้งค่า");
  const [hours, setHours] = useState({ start: SETTINGS.businessStart, end: SETTINGS.businessEnd, minutes: String(SETTINGS.firstResponseMinutes) });
  const [editing, setEditing] = useState<Omit<Rule, "cursor"> | null>(null);
  const load = (id: string) => CONVERSATIONS.filter((c) => c.agentId === id && c.status !== "ปิดแล้ว").length;
  const staff = AGENTS.filter((a) => a.role !== "ผู้ดูอย่างเดียว");

  return (
    <div className="grid gap-3 xl:grid-cols-3">
      <div className="space-y-3 xl:col-span-2">
        {RULES.map((r) => (
          <Card
            key={r.id}
            title={r.name}
            subtitle={`${r.strategy} · ${r.platforms.map((p) => PLATFORMS[p].name).join(", ")}`}
            action={
              <div className="flex items-center gap-2">
                <Button variant="ghost" icon={<Pencil size={14} />} disabled={!can} onClick={() => setEditing({ id: r.id, name: r.name, platforms: [...r.platforms], strategy: r.strategy, agentIds: [...r.agentIds], active: r.active })}>
                  แก้
                </Button>
                <Toggle on={r.active} disabled={!can} label={`เปิดใช้กฎ ${r.name}`} onChange={(on) => tryDo(() => setRuleActive(r.id, on, actingId), on ? "เปิดใช้กฎแล้ว" : "ปิดใช้กฎแล้ว")} />
              </div>
            }
          >
            <div className="flex flex-wrap gap-2 px-4 py-3">
              {r.agentIds.map((id) => {
                const a = AGENTS.find((x) => x.id === id);
                return (
                  <span key={id} className="rounded-full border border-slate-200 px-2.5 py-1 text-[12px] text-slate-600 dark:border-slate-700 dark:text-slate-300">
                    {a?.name} · แชทเปิด {load(id)}
                  </span>
                );
              })}
            </div>
          </Card>
        ))}
        <Button
          variant="secondary"
          icon={<Plus size={14} />}
          disabled={!can}
          onClick={() => setEditing({ id: "", name: "", platforms: [], strategy: "วนตามคิว", agentIds: [], active: true })}
        >
          เพิ่มกฎแจกงาน
        </Button>
        <Note tone="idle">แชทใหม่ไปตามกฎแรกที่เปิดอยู่และตรงกับช่องทาง ถ้าไม่มีกฎใดตรง แชทจะอยู่ในมุมมอง “ยังไม่มีคนรับ” ให้หัวหน้าทีมมอบหมายเอง</Note>
      </div>

      <Card title="เวลาทำการและ SLA" subtitle="ใช้นับเวลาตอบครั้งแรกและเลือกข้อความต้อนรับหรือข้อความนอกเวลาทำการ">
        <div className="space-y-3 px-4 py-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="เริ่ม">
              <input type="time" className={FIELD + " w-full"} value={hours.start} disabled={!can} onChange={(e) => setHours({ ...hours, start: e.target.value })} />
            </Field>
            <Field label="เลิก">
              <input type="time" className={FIELD + " w-full"} value={hours.end} disabled={!can} onChange={(e) => setHours({ ...hours, end: e.target.value })} />
            </Field>
          </div>
          <p className="text-[12px] text-slate-500">วันจันทร์ถึงศุกร์ ตามเวลาประเทศไทย</p>
          <Field label="ตอบครั้งแรกภายใน (นาที)">
            <input className={FIELD + " w-full"} inputMode="numeric" value={hours.minutes} disabled={!can} onChange={(e) => setHours({ ...hours, minutes: e.target.value })} />
          </Field>
          <Button
            disabled={!can}
            onClick={() => tryDo(() => setServiceHours({ start: hours.start, end: hours.end, firstResponseMinutes: Number(hours.minutes) }, actingId), "บันทึกเวลาทำการและ SLA แล้ว")}
          >
            บันทึก
          </Button>
        </div>
      </Card>

      <FormModal open={editing !== null} title={editing?.id ? "แก้กฎแจกงาน" : "เพิ่มกฎแจกงาน"} onClose={() => setEditing(null)}>
        {editing && (
          <div className="space-y-3 p-5">
            <Field label="ชื่อกฎ">
              <input className={FIELD + " w-full"} value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
            </Field>
            <Field label="ช่องทาง">
              <div className="flex flex-wrap gap-2">
                {PLATFORM_ORDER.map((p) => (
                  <label key={p} className="flex items-center gap-1.5 text-[13px]">
                    <input
                      type="checkbox"
                      checked={editing.platforms.includes(p)}
                      onChange={(e) => setEditing({ ...editing, platforms: e.target.checked ? [...editing.platforms, p] : editing.platforms.filter((x) => x !== p) })}
                    />
                    <PlatformDot platform={p} />
                    {PLATFORMS[p].name}
                  </label>
                ))}
              </div>
            </Field>
            <Field label="วิธีแจกงาน">
              <Select value={editing.strategy} onChange={(v) => setEditing({ ...editing, strategy: v as Strategy })} options={STRATEGIES} className="w-full" />
            </Field>
            <Field label="เจ้าหน้าที่ที่รับงาน" hint="แบบระบุคน แชทไปที่คนแรกในรายการ">
              <div className="flex flex-wrap gap-2">
                {staff.map((a) => (
                  <label key={a.id} className="flex items-center gap-1.5 text-[13px]">
                    <input
                      type="checkbox"
                      checked={editing.agentIds.includes(a.id)}
                      onChange={(e) => setEditing({ ...editing, agentIds: e.target.checked ? [...editing.agentIds, a.id] : editing.agentIds.filter((x) => x !== a.id) })}
                    />
                    {a.name}
                  </label>
                ))}
              </div>
            </Field>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditing(null)}>
                ยกเลิก
              </Button>
              <Button onClick={() => tryDo(() => { saveRule(editing, actingId); setEditing(null); }, "บันทึกกฎแจกงานแล้ว")}>บันทึก</Button>
            </div>
          </div>
        )}
      </FormModal>
    </div>
  );
}

/* ------------------------------------------------------------ automations */

export function AutomationsSection({ actingId }: { actingId: string }) {
  useData();
  const can = may(actingId, "ตั้งค่า");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {AUTOMATIONS.map((a) => {
        const draft = drafts[a.id] ?? a.text;
        return (
          <Card
            key={a.id}
            title={a.name}
            subtitle={a.kind === "ต้อนรับ" ? "ส่งเมื่อลูกค้าเริ่มแชทใหม่ในเวลาทำการ" : a.kind === "นอกเวลาทำการ" ? `ส่งเมื่อลูกค้าทักนอกเวลา ${SETTINGS.businessStart}–${SETTINGS.businessEnd}` : `ส่งเมื่อข้อความมีคำว่า “${a.keyword}”`}
            action={<Toggle on={a.active} disabled={!can} label={`เปิดใช้ ${a.name}`} onChange={(on) => tryDo(() => setAutomationActive(a.id, on, actingId), on ? "เปิดใช้แล้ว" : "ปิดใช้แล้ว")} />}
          >
            <div className="space-y-2 px-4 py-3">
              <textarea className={FIELD + " w-full"} rows={3} value={draft} disabled={!can} onChange={(e) => setDrafts({ ...drafts, [a.id]: e.target.value })} />
              <div className="flex justify-end">
                <Button variant="secondary" icon={<Bot size={14} />} disabled={!can || draft === a.text} onClick={() => tryDo(() => saveAutomationText(a.id, draft, actingId), "บันทึกข้อความแล้ว")}>
                  บันทึกข้อความ
                </Button>
              </div>
            </div>
          </Card>
        );
      })}
      <Note tone="idle">ข้อความอัตโนมัติไม่นับเป็นการตอบครั้งแรกของ SLA และไม่ส่งในแชท LINE จริง เพราะ OA ตั้งข้อความทักทายของตัวเองไว้ใน LINE Official Account Manager</Note>
    </div>
  );
}

/* --------------------------------------------------------------- channels */

const STATE_TONE = { เชื่อมต่อแล้ว: "ok", รออนุมัติจากแพลตฟอร์ม: "warn", โทเคนใกล้หมดอายุ: "warn" } as const;

export function ChannelsSection({ actingId }: { actingId: string }) {
  useData();
  const can = may(actingId, "ช่องทาง");
  const sample = (p: Platform) => CONVERSATIONS.find((c) => c.platform === p) ?? null;
  return (
    <div className="space-y-3">
      {LINE ? (
        <Note tone="ok">เชื่อม LINE OA จริงแล้ว: {LINE.name} {LINE.basicId} ข้อความที่คนทักเข้า OA จะเข้ากล่องข้อความรวมภายในไม่กี่วินาที และคำตอบจากที่นี่ส่งถึงลูกค้าใน LINE</Note>
      ) : (
        <Note tone="info">ช่องทางทั้งหมดในหน้านี้เป็นข้อมูลตัวอย่าง ในโปรเจกต์ที่สร้างจากระบบนี้ กดปุ่ม “เชื่อม LINE” ในสตูดิโอเพื่อรับและตอบแชทจาก LINE OA จริงได้</Note>
      )}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {CHANNELS.map((ch) => {
          const c = sample(ch.platform);
          const rule = c ? windowOf(c).rule : "";
          return (
            <Card
              key={ch.id}
              title={
                <span className="flex items-center gap-2">
                  <PlatformBadge platform={ch.platform} real={ch.real} />
                </span>
              }
              action={
                ch.real ? (
                  <Badge tone="ok">ผ่าน FITT Builder</Badge>
                ) : (
                  <Toggle on={ch.enabled} disabled={!can} label={`เปิดช่องทาง ${ch.account}`} onChange={(on) => tryDo(() => setChannelEnabled(ch.id, on, actingId), on ? "เปิดช่องทางแล้ว" : "ปิดช่องทางแล้ว")} />
                )
              }
            >
              <div className="space-y-1.5 px-4 py-3 text-[12.5px]">
                <div className="font-medium text-slate-800 dark:text-slate-100">{ch.account}</div>
                <Badge tone={STATE_TONE[ch.state]} dot>
                  {ch.state}
                </Badge>
                {rule && <p className="text-slate-500">{rule}</p>}
                <p className="text-slate-400">แชทเปิดอยู่ {CONVERSATIONS.filter((x) => x.channelId === ch.id && x.status !== "ปิดแล้ว").length}</p>
              </div>
            </Card>
          );
        })}
      </div>
      <Card title="เมื่อเชื่อมของจริง" subtitle="สิ่งที่ระบบจริงต้องมีนอกเหนือจากหน้าจอนี้">
        <ul className="list-disc space-y-1 px-8 py-3 text-[12.5px] text-slate-600 dark:text-slate-300">
          <li>ตัวรับ webhook บนเซิร์ฟเวอร์ที่เปิดตลอดเวลา ตรวจลายเซ็นของแต่ละแพลตฟอร์ม แล้วเก็บข้อความลงฐานข้อมูล</li>
          <li>Facebook และ Instagram ใช้ Meta app ของลูกค้า (เพจของตัวเองไม่ต้องส่งแอปให้ Meta ตรวจ)</li>
          <li>TikTok Shop, Shopee และ Lazada ต้องสมัครแอปพาร์ตเนอร์ของแต่ละแพลตฟอร์มและรอการอนุมัติสิทธิ์แชท</li>
          <li>token ของแต่ละช่องทางเก็บฝั่งเซิร์ฟเวอร์เท่านั้น หน้าจอนี้เรียกผ่าน API ของระบบ</li>
        </ul>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ audit */

const ANY_ACTION = "ทุกการกระทำ";

export function AuditSection() {
  const version = useData();
  const [action, setAction] = useState(ANY_ACTION);
  const [query, setQuery] = useState("");
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return AUDIT.filter((a) => (action === ANY_ACTION || a.action === action) && (!q || `${a.actor} ${a.target} ${a.detail}`.toLowerCase().includes(q))).sort((a, b) => b.at - a.at);
  }, [version, action, query]);
  const columns: Column<AuditEntry>[] = [
    { key: "at", header: "เวลา", cell: (a) => dayTime(a.at), sort: (a, b) => a.at - b.at, width: "w-40" },
    {
      key: "actor",
      header: "ผู้ทำรายการ",
      cell: (a) => (
        <div>
          <div className="text-slate-800 dark:text-slate-100">{a.actor}</div>
          <div className="text-[11.5px] text-slate-500">{a.role}</div>
        </div>
      ),
    },
    { key: "action", header: "การกระทำ", cell: (a) => <Badge tone={a.action === "เปลี่ยนการตั้งค่า" ? "warn" : a.action === "ปิดแชท" ? "idle" : "info"}>{a.action}</Badge> },
    { key: "target", header: "รายการ", cell: (a) => a.target },
    { key: "detail", header: "รายละเอียด", cell: (a) => <span className="text-slate-600 dark:text-slate-300">{a.detail}</span> },
  ];
  return (
    <DataTable
      rows={rows}
      columns={columns}
      getId={(a) => a.id}
      empty="ยังไม่มีรายการที่ตรงกับเงื่อนไข"
      toolbar={
        <div className="flex flex-wrap items-center gap-2">
          <Search value={query} onChange={setQuery} placeholder="ค้นผู้ทำรายการ ลูกค้า หรือรายละเอียด" />
          <Select value={action} onChange={setAction} options={[ANY_ACTION, ...AUDIT_ACTIONS]} />
          <Button
            variant="secondary"
            icon={<Download size={14} />}
            onClick={() =>
              downloadCsv(
                "บันทึกประวัติ-รวมแชท.csv",
                ["เวลา", "ผู้ทำรายการ", "บทบาท", "การกระทำ", "รายการ", "รายละเอียด"],
                rows.map((a) => [new Date(a.at).toLocaleString("th-TH"), a.actor, a.role, a.action, a.target, a.detail])
              )
            }
          >
            ส่งออก CSV
          </Button>
        </div>
      }
    />
  );
}

