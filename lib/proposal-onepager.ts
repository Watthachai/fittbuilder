import type { ProposalDoc } from "@/lib/proposal";
import { moduleShortName, type DealFacts } from "@/lib/proposal-facts";

/**
 * The proposal's first page: the summary a decision-maker reads in two or
 * three minutes, in the customer's own words, before anything about screens.
 *
 * Its 11 sections and their line budgets come from the reference template the
 * owner adopted (spec 2026-12-13). Sections 1 and 2 are the letterhead and the
 * subject, which the document already owns; the rest are stored here as data,
 * not HTML, so the paper, the Word file and the checks read the same thing.
 */
export interface OnePager {
  /** 3 สรุป — the customer's change first, then what we propose. */
  summary: string;
  /** 4 สิ่งที่เราได้ยิน — the customer's words, at most 3. */
  heard: string[];
  /** 5 สิ่งที่ใช้ตัดสินใจ — phrases on one line. */
  criteria: string;
  /** 6 ใช้ระบบเดิมต่อ หรือเริ่มตอนนี้ — at most 3 rows. */
  compare: { topic: string; today: string; start: string }[];
  /** 7 งานที่ยากที่สุด — one example in 3 steps; `demoCase` names the ready case it shows, or "". */
  hardest: { title: string; steps: string[]; demoCase: string };
  /** 8 ทำไมต้องเป็นเรา — 4 points; the first is always that the system is designed around the customer's way of working. */
  whyUs: { lead: string; text: string }[];
  /** 9 เริ่มแบบเสี่ยงน้อย — 4 points, no price. */
  lowRisk: { lead: string; text: string }[];
  /** 10 ไม่รวม — the two main items; the paper adds where the full list is. */
  excludedShort: string;
  /** 11 ขั้นต่อไป — who meets, what they see. */
  nextStep: string;
  /** การติดตั้งและบริการ, printed after the scope. */
  service: string[];
  /** Which fact fields each item came from ("heard.0" → ["heard.0"]); kept, never printed. */
  sources: Record<string, string[]>;
}

export const emptyOnePager = (): OnePager => ({
  summary: "",
  heard: [],
  criteria: "",
  compare: [],
  hardest: { title: "", steps: [], demoCase: "" },
  whyUs: [],
  lowRisk: [],
  excludedShort: "",
  nextStep: "",
  service: [],
  sources: {},
});

const str = (v: unknown) => (typeof v === "string" ? v : "");
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.map(obj) : []);
const leads = (v: unknown) => list(v).map((x) => ({ lead: str(x.lead), text: str(x.text) }));

export function parseOnePager(v: unknown): OnePager {
  const o = obj(v);
  const h = obj(o.hardest);
  return {
    summary: str(o.summary),
    heard: strs(o.heard),
    criteria: str(o.criteria),
    compare: list(o.compare).map((r) => ({ topic: str(r.topic), today: str(r.today), start: str(r.start) })),
    hardest: { title: str(h.title), steps: strs(h.steps), demoCase: str(h.demoCase) },
    whyUs: leads(o.whyUs),
    lowRisk: leads(o.lowRisk),
    excludedShort: str(o.excludedShort),
    nextStep: str(o.nextStep),
    service: strs(o.service),
    sources: Object.fromEntries(Object.entries(obj(o.sources)).map(([k, v2]) => [k, strs(v2)])),
  };
}

/** Page 1 prints once any of its body is written. */
export function hasOnePager(doc: ProposalDoc): boolean {
  // The classic layout prints the proposal as it was, whatever page 1 holds.
  if (doc.layout === "classic") return false;
  const p = doc.onePager;
  return (
    p.summary.trim() !== "" ||
    p.heard.some((x) => x.trim()) ||
    p.compare.some((r) => r.topic.trim() || r.today.trim() || r.start.trim()) ||
    p.whyUs.some((x) => x.lead.trim() || x.text.trim()) ||
    p.lowRisk.some((x) => x.lead.trim() || x.text.trim())
  );
}

/** Lines each section may take on page 1, from the reference template. */
export const LINE_BUDGETS = {
  header: 3,
  subject: 1,
  summary: 2,
  heard: 5,
  criteria: 1,
  compare: 9,
  hardest: 5,
  whyUs: 7,
  lowRisk: 7,
  excluded: 1,
  nextStep: 2,
} as const;
export type SectionId = keyof typeof LINE_BUDGETS;

/** Page 1 must end this far from the sheet's top edge (the reference's renderer limit). */
export const PAGE_ONE_LIMIT_MM = 283;

export const pxToMm = (px: number): number => (px * 25.4) / 96;

/** Sections whose rendered height is more lines than their budget. */
export function sectionsOver(heights: { id: SectionId; px: number }[], linePx: number): { id: SectionId; lines: number; budget: number }[] {
  return heights.flatMap(({ id, px }) => {
    const lines = Math.ceil(px / linePx - 0.25);
    return lines > LINE_BUDGETS[id] ? [{ id, lines, budget: LINE_BUDGETS[id] }] : [];
  });
}

/** Every text on page 1, in reading order. */
function pageOneTexts(doc: ProposalDoc): string[] {
  const p = doc.onePager;
  return [
    doc.subject,
    p.summary,
    ...p.heard,
    p.criteria,
    ...p.compare.flatMap((r) => [r.topic, r.today, r.start]),
    p.hardest.title,
    ...p.hardest.steps,
    ...p.whyUs.flatMap((x) => [x.lead, x.text]),
    ...p.lowRisk.flatMap((x) => [x.lead, x.text]),
    p.excludedShort,
    p.nextStep,
  ];
}

/** Replace every `from` with its `to` in every text of page 1 and the service list. */
export function applyPhraseRules(p: OnePager, rules: { from: string; to: string }[]): { onePager: OnePager; changed: number } {
  let changed = 0;
  const fix = (s: string) => {
    let out = s;
    for (const r of rules) {
      if (!r.from.trim()) continue;
      const parts = out.split(r.from);
      changed += parts.length - 1;
      out = parts.join(r.to);
    }
    return out;
  };
  const lead = (x: { lead: string; text: string }) => ({ lead: fix(x.lead), text: fix(x.text) });
  const onePager: OnePager = {
    ...p,
    summary: fix(p.summary),
    heard: p.heard.map(fix),
    criteria: fix(p.criteria),
    compare: p.compare.map((r) => ({ topic: fix(r.topic), today: fix(r.today), start: fix(r.start) })),
    hardest: { ...p.hardest, title: fix(p.hardest.title), steps: p.hardest.steps.map(fix) },
    whyUs: p.whyUs.map(lead),
    lowRisk: p.lowRisk.map(lead),
    excludedShort: fix(p.excludedShort),
    nextStep: fix(p.nextStep),
    service: p.service.map(fix),
  };
  return { onePager, changed };
}

export type CheckKind = "forbidden" | "demo" | "money" | "absolute" | "coverage";
export interface Check {
  kind: CheckKind;
  text: string;
}

export const ABSOLUTE_WORDS = ["ทุก", "ครบวงจร", "เสร็จแล้ว", "ไม่มีปัญหา"];
const MONEY = /\d[\d,]*(?:\.\d+)?\s*(?:บาท|฿)|฿\s*\d/;

/** What code can tell about a written page 1. Shown to the person; none blocks printing. */
export function onePagerChecks(doc: ProposalDoc): Check[] {
  const p = doc.onePager;
  const facts = doc.facts;
  const page = pageOneTexts(doc).join("\n");
  const checks: Check[] = [];

  const everywhere = [page, ...p.service].join("\n");
  for (const word of new Set(facts.forbidden.map((w) => w.trim()).filter(Boolean))) {
    if (everywhere.includes(word)) checks.push({ kind: "forbidden", text: `ห้ามใส่ “${word}”` });
  }

  const demoText = [p.hardest.title, ...p.hardest.steps, p.nextStep].join("\n");
  const ready = p.hardest.demoCase.trim() !== "" && facts.demoReady.includes(p.hardest.demoCase);
  if (demoText.includes("ลอง") && !ready) {
    checks.push({ kind: "demo", text: "พูดเกินเดโม — คำว่า “ลอง” ใช้ได้เฉพาะเคสที่ลูกค้ากดได้จริง" });
  }

  if (MONEY.test(page)) checks.push({ kind: "money", text: "มีตัวเลขราคาในหน้าแรก — ให้ชี้ไปที่ใบเสนอราคาแทน" });

  for (const word of ABSOLUTE_WORDS) {
    if (page.includes(word)) checks.push({ kind: "absolute", text: `คำกว้าง “${word}” — ตรวจหลักฐาน` });
  }

  const inRollout = new Set(facts.rollout.flatMap((s) => s.modules.map(moduleShortName)));
  for (const m of doc.modules) {
    const short = moduleShortName(m.name);
    if (!inRollout.has(short)) checks.push({ kind: "coverage", text: `ไม่ครบ: ${short} ยังไม่อยู่ในลำดับเปิดใช้` });
  }
  return checks;
}

const MONTHS_ABBR = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];

/** "2026-11-26" → "26 พ.ย. 2569", as the meeting is named on page 1; anything else stays as typed. */
/**
 * The fixed words page 1 prints around the written texts. One place, so the
 * paper, the Word file and the reviewer's copy say the same thing; worded as
 * polite, complete phrases rather than clipped labels (owner, 2026-12-13).
 */
export function pageOneLabels(f: Pick<DealFacts, "meeting" | "customerShort" | "ourShort">) {
  const who = f.meeting.who.trim();
  const when = f.meeting.date.trim();
  return {
    summary: "สรุป",
    heard: `สิ่งที่เราได้รับฟังจาก${who}${when ? ` (${thaiDateAbbr(when)})` : ""}`,
    criteria: `สิ่งที่${who}ให้ความสำคัญ:`,
    compare: "เทียบระหว่างใช้วิธีเดิมต่อไป กับเริ่มใช้ระบบตอนนี้",
    compareHeads: ["หัวข้อ", "ถ้าใช้วิธีเดิมต่อไป", "เมื่อเริ่มใช้ระบบใหม่"] as const,
    hardest: `งานที่ยากที่สุดของ${f.customerShort} และระบบช่วยได้อย่างไร`,
    hardestCase: (title: string, ready: boolean) => `ตัวอย่าง: ${title}${ready ? " — ทดลองใช้ได้จริงในเดโม" : ""}`,
    whyUs: `ทำไมต้องเป็น ${f.ourShort}`,
    lowRisk: "เริ่มต้นได้โดยมีความเสี่ยงน้อย",
    excluded: (items: string) => `ไม่รวมในข้อเสนอนี้: ${items} (รายการทั้งหมดอยู่ท้ายขอบเขตงาน)`,
    nextStep: "ขั้นตอนถัดไป:",
  };
}

export function thaiDateAbbr(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return iso;
  const month = Number(m[2]);
  if (month < 1 || month > 12) return iso;
  return `${Number(m[3])} ${MONTHS_ABBR[month - 1]} ${Number(m[1]) + 543}`;
}
