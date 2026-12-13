import { CHAR_BUDGET, clip } from "@/lib/proposal-write";
import {
  FACT_FIELDS,
  isAnswerPath,
  isFactKey,
  parseFacts,
  type DealFacts,
  type FactKey,
  type FactQuestion,
} from "@/lib/proposal-facts";

/**
 * The questions round before a proposal's first page is written.
 *
 * The model drafts what it can from the brief, the screens and the meeting
 * summaries, and asks what it cannot know. Everything it drafts is marked for
 * a person to check; nothing it says is a fact until someone confirms it. The
 * FITT Voice summary is a lead, not a source: summaries have carried another
 * customer's details before (spec 2026-12-13).
 */

export const MAX_QUESTIONS = 7;

/** Meeting summaries run long (up to 40,000 characters each); the round reads this much of them. */
export const VOICE_CHARS = 30_000;

export const FACTS_SYSTEM = `คุณคือผู้ช่วยเซลล์ที่เตรียม "ข้อมูลจากการคุยกับลูกค้า" ก่อนเขียนหน้าแรกของข้อเสนอโครงการ

งาน
1. ร่างค่าของช่องที่ "ยังว่าง" จากข้อมูลที่ให้มา (BRD/PRD หน้าจอ สรุปการประชุม บริบทองค์กร) — ร่างเฉพาะสิ่งที่มีหลักฐานในข้อมูล ถ้าไม่มีให้เว้นไว้แล้วถามแทน
2. ถามสิ่งที่ยังไม่รู้ ไม่เกิน ${MAX_QUESTIONS} ข้อ ถามแบบมีตัวเลือกเมื่อทำได้ และบอกสั้น ๆ ว่าถามไปเพื่ออะไร

กติกา
- ช่องที่เขียนว่า "ห้ามเสนอ" ผู้ใช้เลือกไม่ใส่ ห้ามร่างและห้ามถามเรื่องนั้น
- ช่องที่ "รู้แล้ว" ห้ามร่างใหม่
- "สิ่งที่ลูกค้าพูด" ต้องเป็นคำของลูกค้า ห้ามใช้สิ่งที่ทีมเราพูด
- ตัวเลขเก็บตามที่ลูกค้าพูด ห้ามปัดหรือคำนวณต่อ
- สรุปการประชุมใช้ชี้ว่าลูกค้าน่าจะพูดอะไร ไม่ใช่ข้อเท็จจริง ชื่อคนหรือบริษัทที่ไม่เกี่ยวกับโปรเจกต์นี้ห้ามใส่
- ความกังวลที่ลูกค้ายกขึ้นมาทุกข้อ ต้องมีคำถามว่าจะตอบลูกค้าอย่างไร (path: risks.<ลำดับ>.answer)
- สิ่งที่ทีมเราเคยรับปากว่าจะทำ ต้องถามว่ายังยืนยันไหม
- ถามเรื่องเดโมเป็นรายเคส ห้ามถามรวมว่า "เดโมพร้อมไหม" ตัวเลือกให้มาจากหน้าจอหรือเส้นทางที่มีจริง
- สิ่งเดียวกันใช้ชื่อเดียว
- ห้ามใส่ตัวเลขราคา
- ภาษาไทย ภาษาธุรกิจ ไม่ใช้ศัพท์โปรแกรมเมอร์

path ของคำถามที่ใช้ได้: ชื่อช่อง (เช่น criteria, demoReady, deadline) หรือส่วนย่อย meeting.who, meeting.date, nextStep.who, nextStep.what, risks.<ลำดับ>.answer, rollout.<ลำดับ>.when

ตอบเป็น JSON เท่านั้น:
{
  "suggestions": {
    "meeting": { "who": "", "date": "YYYY-MM-DD" },
    "customerShort": "", "ourShort": "",
    "heard": [""], "criteria": [""], "currentSystem": "", "numbers": [""], "deadline": "",
    "demoReady": [""], "whyUs": [""],
    "rollout": [{ "modules": ["ชื่อโมดูลตามรายการ"], "when": "", "label": "" }],
    "pricingModel": "", "pricingTerms": "",
    "risks": [{ "raised": "", "answer": "" }],
    "names": [""], "forbidden": [""],
    "nextStep": { "who": [""], "what": "" }
  },
  "excluded": ["สิ่งที่ไม่รวมในเฟสนี้"],
  "questions": [{ "path": "", "question": "", "options": [""], "multi": false, "why": "" }]
}
ใส่เฉพาะช่องที่ร่างได้ ช่องที่ไม่รู้ให้ละไว้`;

const show = (v: unknown): string => (typeof v === "string" ? v : JSON.stringify(v));

/** How the model sees a field: known, declined, or wanted. */
function fieldLine(facts: DealFacts, key: FactKey, label: string, excluded: string[]): string {
  if (facts.declined.includes(key)) return `- ${key} (${label}): ห้ามเสนอ — ผู้ใช้เลือกไม่ใส่`;
  const value = key === "excluded" ? excluded.filter((x) => x.trim()) : facts[key];
  const empty =
    (Array.isArray(value) && value.length === 0) ||
    (typeof value === "string" && !value.trim()) ||
    (key === "meeting" && !facts.meeting.who.trim()) ||
    (key === "nextStep" && !facts.nextStep.what.trim());
  return empty ? `- ${key} (${label}): ยังว่าง` : `- ${key} (${label}): รู้แล้ว: ${show(value)}`;
}

export function buildFactsUser(input: {
  projectName: string;
  customerName: string;
  brandName: string;
  brd: string;
  prd: string;
  voice: string;
  orgContext: string;
  screens: { name: string; note: string }[];
  journey: string[];
  modules: string[];
  facts: DealFacts;
  excluded: string[];
}): string {
  const screens = input.screens.map((s) => (s.note ? `- ${s.name} — ${s.note}` : `- ${s.name}`)).join("\n");
  const fields = FACT_FIELDS.map((f) => fieldLine(input.facts, f.key, f.label, input.excluded)).join("\n");
  return [
    `ชื่อระบบ: ${input.projectName || "(ไม่ระบุ)"}`,
    `ลูกค้า: ${input.customerName || "(ไม่ระบุ)"}`,
    `บริษัทเรา: ${input.brandName || "(ไม่ระบุ)"}`,
    input.modules.length ? `\nโมดูลในขอบเขตงาน\n${input.modules.map((m) => `- ${m}`).join("\n")}` : "",
    `\n--- ช่องข้อมูล ---\n${fields}`,
    input.orgContext ? `\n--- บริบทองค์กรของลูกค้า ---\n${input.orgContext}` : "",
    input.voice ? `\n--- สรุปการประชุมจาก FITT Voice (ใช้ชี้เท่านั้น ไม่ใช่ข้อเท็จจริง) ---\n${clip(input.voice, VOICE_CHARS)}` : "",
    input.brd ? `\n--- BRD ---\n${clip(input.brd, CHAR_BUDGET)}` : "",
    input.prd ? `\n--- PRD ---\n${clip(input.prd, CHAR_BUDGET)}` : "",
    screens ? `\n--- หน้าจอที่มีอยู่จริง ---\n${screens}` : "",
    input.journey.length ? `\n--- เส้นทางที่เดินระบบจริง ---\n${input.journey.join("\n")}` : "",
    "\nร่างช่องที่ยังว่างและถามสิ่งที่ยังไม่รู้ตามกติกา ตอบ JSON อย่างเดียว",
  ]
    .filter(Boolean)
    .join("\n");
}

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const strs = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter(Boolean) : [];

/**
 * Keep what is usable: suggestions only for facts the person did not decline,
 * at most 7 questions, and only questions whose path a question may fill.
 * The exclusions come back apart — they live on the document, not in the facts.
 */
export function parseFactsAnswer(
  raw: string,
  facts: DealFacts
): { suggestions: Partial<DealFacts>; excluded: string[]; questions: FactQuestion[] } | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  const o = obj(data);
  if (Object.keys(o).length === 0) return null;

  const given = obj(o.suggestions);
  const parsed = parseFacts(given);
  const suggestions: Partial<DealFacts> = {};
  for (const key of Object.keys(given)) {
    if (!isFactKey(key) || key === "excluded" || facts.declined.includes(key)) continue;
    (suggestions as Record<string, unknown>)[key] = parsed[key];
  }

  const questions: FactQuestion[] = (Array.isArray(o.questions) ? o.questions : [])
    .map(obj)
    .filter((q) => typeof q.path === "string" && isAnswerPath(q.path) && typeof q.question === "string" && q.question.trim())
    .filter((q) => !facts.declined.includes(String(q.path).split(".")[0] as FactKey))
    .slice(0, MAX_QUESTIONS)
    .map((q, i) => ({
      id: `q-${i + 1}`,
      path: String(q.path),
      question: String(q.question).trim(),
      options: strs(q.options),
      multi: q.multi === true,
      why: typeof q.why === "string" ? q.why.trim() : "",
    }));

  return { suggestions, excluded: strs(o.excluded), questions };
}
