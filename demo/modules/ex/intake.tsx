import { useState } from "react";
import type { ReactNode } from "react";
import { ArrowDown, CircleCheck, CircleX, Link2, Mail, MessageCircle, Send, Split, UserSearch } from "lucide-react";
import { Badge, Button, Card, FIELD, Note } from "../ui";
import { notify } from "../kit";
import { employeeOf } from "../pa/data";
import { LINE_LINKED, SAMPLES, lineChat, linkLine, receiveEmail } from "./data";
import type { Receipt, SampleId } from "./data";
import { LineChat } from "./line-chat";

/**
 * How a receipt gets in when the employee does not open the system: a photo to
 * the company's LINE, or an e-mail to the receipts mailbox. Both are simulated —
 * no LINE or mail server is connected — but the rules are the real ones: LINE
 * only knows people who linked their account, and an e-mail is split into one
 * receipt per attachment and parked for accounting when the sender is unknown.
 */

const UNKNOWN_SENDER = "billing@unknown-vendor.example";

type Step = { icon: ReactNode; title: string; detail: string; branches?: { tone: "ok" | "bad"; label: string; detail: string }[] };

function Flow({ steps }: { steps: Step[] }) {
  return (
    <ol className="space-y-1">
      {steps.map((s, i) => (
        <li key={s.title}>
          <div className="flex gap-3 rounded-xl border border-slate-200 bg-white px-3.5 py-3 dark:border-slate-800 dark:bg-slate-900">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-300">
              {s.icon}
            </span>
            <div className="min-w-0">
              <div className="text-[13.5px] font-semibold text-slate-900 dark:text-slate-50">{s.title}</div>
              <div className="text-[12.5px] leading-relaxed text-slate-500 dark:text-slate-400">{s.detail}</div>
              {s.branches && (
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {s.branches.map((b) => (
                    <div
                      key={b.label}
                      className={
                        "rounded-lg px-3 py-2 text-[12px] " +
                        (b.tone === "ok"
                          ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300"
                          : "bg-rose-50 text-rose-800 dark:bg-rose-500/10 dark:text-rose-300")
                      }
                    >
                      <div className="flex items-center gap-1.5 font-semibold">
                        {b.tone === "ok" ? <CircleCheck size={13} /> : <CircleX size={13} />}
                        {b.label}
                      </div>
                      <div className="mt-0.5 leading-relaxed">{b.detail}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          {i < steps.length - 1 && (
            <div className="flex justify-center py-0.5 text-slate-300 dark:text-slate-600">
              <ArrowDown size={16} />
            </div>
          )}
        </li>
      ))}
    </ol>
  );
}

const LINE_FLOW: Step[] = [
  { icon: <MessageCircle size={16} />, title: "ส่งรูปใบเสร็จเข้า LINE ของบริษัท", detail: "พนักงานถ่ายรูปใบเสร็จแล้วส่งเข้าแชต LINE Official ของบริษัท" },
  {
    icon: <UserSearch size={16} />,
    title: "ตรวจว่าเชื่อมบัญชี LINE กับพนักงานแล้วหรือยัง",
    detail: "ระบบรู้ว่าใบเสร็จเป็นของใครจากบัญชี LINE ที่เชื่อมไว้",
    branches: [
      { tone: "ok", label: "เชื่อมแล้ว", detail: "ใบเสร็จเข้ากล่องรับใบเสร็จของพนักงานคนนั้นทันที" },
      { tone: "bad", label: "ยังไม่เชื่อม", detail: "ตอบกลับให้เชื่อมบัญชีก่อน แล้วส่งใบเสร็จใหม่" },
    ],
  },
  { icon: <CircleCheck size={16} />, title: "อ่านใบเสร็จแล้วสร้างใบเบิก", detail: "พนักงานเปิดใบเสร็จ ตรวจผลอ่าน แล้วส่งใบเบิกให้ฝ่ายบัญชี" },
];

const MAIL_FLOW: Step[] = [
  { icon: <Mail size={16} />, title: "อีเมลเข้ากล่อง receipts@ ของบริษัท", detail: "พนักงานหรือร้านค้าส่งใบเสร็จเป็นไฟล์แนบ" },
  { icon: <Split size={16} />, title: "แยกไฟล์แนบ 1 ไฟล์ = ใบเสร็จ 1 ใบ", detail: "อีเมลเดียวที่แนบมาหลายไฟล์จะกลายเป็นใบเสร็จหลายใบ เบิกแยกกันได้" },
  {
    icon: <UserSearch size={16} />,
    title: "จับคู่อีเมลผู้ส่งกับทะเบียนพนักงาน",
    detail: "ใช้อีเมลที่อยู่ในทะเบียนพนักงานของระบบบุคคล",
    branches: [
      { tone: "ok", label: "พบพนักงาน", detail: "ใบเสร็จเข้ากล่องรับใบเสร็จของพนักงานคนนั้น" },
      { tone: "bad", label: "ไม่รู้จักผู้ส่ง", detail: "ใบเสร็จรอในคิว “ใบเสร็จรอมอบหมาย” ให้ฝ่ายบัญชีระบุเจ้าของ" },
    ],
  },
  { icon: <CircleCheck size={16} />, title: "อ่านใบเสร็จแล้วสร้างใบเบิก", detail: "เมื่อมีเจ้าของแล้ว พนักงานสร้างใบเบิกจากใบเสร็จได้ตามปกติ" },
];

export function IntakeSection({ actingId }: { actingId: number }) {
  const me = employeeOf(actingId);
  const linked = LINE_LINKED.includes(actingId);
  const [sample, setSample] = useState<SampleId>("rounding");
  const [lineReply, setLineReply] = useState<{ ok: boolean; text: string } | null>(null);
  const [chat, setChat] = useState<{ sample: SampleId; sent: { receipt?: Receipt; reply: string } } | null>(null);

  const sendLine = () => {
    const sent = lineChat(actingId, sample);
    setChat({ sample, sent });
    if (sent.receipt) {
      setLineReply({ ok: true, text: `รับใบเสร็จ ${sent.receipt.no} แล้ว เข้ากล่องรับใบเสร็จของ${me.name}` });
      notify(`รับใบเสร็จจาก LINE แล้ว (${sent.receipt.no})`);
    } else {
      setLineReply({ ok: false, text: sent.reply });
    }
  };

  const mailFromMe = () => {
    const got = receiveEmail(me.personal.email, ["tax-invoice", "rounding"]);
    notify(`รับอีเมลจาก ${me.personal.email} แยกเป็นใบเสร็จ ${got.length} ใบ (${got.map((r) => r.no).join(", ")})`);
  };

  const mailFromStranger = () => {
    const [r] = receiveEmail(UNKNOWN_SENDER, ["faded"]);
    notify(`ไม่รู้จักผู้ส่ง ${UNKNOWN_SENDER} — ใบเสร็จ ${r.no} รอฝ่ายบัญชีมอบหมาย`, "warn");
  };

  return (
    <div className="grid gap-3 xl:grid-cols-2">
      <Card
        title={
          <span className="flex items-center gap-2">
            <MessageCircle size={15} className="text-emerald-500" />
            ส่งใบเสร็จผ่าน LINE
          </span>
        }
        action={
          linked ? (
            <Badge tone="ok" dot>
              เชื่อม LINE แล้ว
            </Badge>
          ) : (
            <Badge tone="warn" dot>
              ยังไม่เชื่อม LINE
            </Badge>
          )
        }
      >
        <div className="px-4 py-3">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <select className={FIELD} value={sample} onChange={(e) => setSample(e.target.value as SampleId)}>
                {(Object.keys(SAMPLES) as SampleId[]).map((id) => (
                  <option key={id} value={id}>
                    {SAMPLES[id].title}
                  </option>
                ))}
              </select>
              <Button variant="primary" icon={<Send size={15} />} onClick={sendLine}>
                จำลองส่งผ่าน LINE
              </Button>
              {!linked && (
                <Button
                  variant="secondary"
                  icon={<Link2 size={15} />}
                  onClick={() => {
                    linkLine(actingId);
                    setLineReply(null);
                    notify(`เชื่อมบัญชี LINE ของ${me.name}แล้ว`);
                  }}
                >
                  เชื่อมบัญชี LINE
                </Button>
              )}
            </div>
            {lineReply && <Note tone={lineReply.ok ? "ok" : "bad"}>{lineReply.text}</Note>}
            <Flow steps={LINE_FLOW} />
          </div>
        </div>
      </Card>

      <Card
        title={
          <span className="flex items-center gap-2">
            <Mail size={15} className="text-sky-500" />
            ส่งใบเสร็จทางอีเมล
          </span>
        }
      >
        <div className="px-4 py-3">
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" icon={<Mail size={15} />} onClick={mailFromMe}>
                จำลองอีเมลจากพนักงาน (2 ไฟล์แนบ)
              </Button>
              <Button variant="secondary" icon={<UserSearch size={15} />} onClick={mailFromStranger}>
                จำลองอีเมลจากผู้ส่งที่ไม่รู้จัก
              </Button>
            </div>
            <p className="text-[12.5px] text-slate-500 dark:text-slate-400">
              อีเมลของ{me.name}ในทะเบียนพนักงาน: <span className="font-medium text-slate-700 dark:text-slate-200">{me.personal.email}</span>
            </p>
            <Flow steps={MAIL_FLOW} />
          </div>
        </div>
      </Card>

      {chat && <LineChat sample={chat.sample} sent={chat.sent} senderName={me.name} onClose={() => setChat(null)} />}
    </div>
  );
}
