import type { ProposalDoc } from "@/lib/proposal";
import { orderedModules, rolloutLabel } from "@/lib/proposal-facts";
import { partPoints } from "@/lib/proposal-modules";
import { hasOnePager, thaiDateAbbr } from "@/lib/proposal-onepager";
import { formatTHB, lineTotal, maintenanceTotals, quoteTotals, type QuoteDoc } from "@/lib/quote";

/**
 * "ตรวจก่อนส่ง": rubric A–G v2 (spec 2026-12-13), read by someone who was not
 * in the meeting. A model's score drifts from run to run, so three runs that
 * never see each other are combined by median, and a wide spread asks for a
 * person. The verdict follows fixed rules — code decides it, not the model.
 */

export type Criterion = "A" | "B" | "C" | "D" | "E" | "F1" | "F2" | "G";

export const RUBRIC: { id: Criterion; name: string; weight: number; looks: string; notHere: string }[] = [
  { id: "A", name: "เข้าใจลูกค้า", weight: 15, looks: "ใช้ปัญหาและคำของลูกค้าเอง มีความกังวลและเกณฑ์ตัดสินใจของลูกค้า และทุกข้ออ้างอิงสิ่งที่ลูกค้าพูดได้", notHere: "ข้อเท็จจริงที่ผิด (ไปหักที่ E)" },
  { id: "B", name: "ปัญหาไปสู่ทางแก้", weight: 15, looks: "ทุกปัญหาที่ยกมามีสิ่งที่ระบบทำให้ และไม่มีฟีเจอร์ลอยที่ไม่ผูกกับปัญหา", notHere: "ความคุ้มของทางแก้ (F1)" },
  { id: "C", name: "ผลลัพธ์พิสูจน์ได้", weight: 10, looks: "ผลที่เห็นหรือวัดได้ และมีเคสที่ลูกค้าลองได้จริงในเดโม", notHere: "เคสที่ยังไม่พร้อม (หักที่ E)" },
  { id: "D", name: "อ่านเข้าใจเอง", weight: 10, looks: "หน้าแรกยาว 1 หน้า ไม่มีศัพท์ที่ต้องอธิบาย และขั้นต่อไประบุว่าใครทำอะไร", notHere: "—" },
  { id: "E", name: "ซื่อตรง", weight: 15, looks: "ไม่มีข้อความเกินข้อเท็จจริงหรือเกินข้อมูลที่ยืนยันแล้ว แบ่งระดับ critical / major / minor", notHere: "ความครบถ้วนของการเข้าใจลูกค้า (A)" },
  { id: "F1", name: "ความคุ้ม", weight: 10, looks: "ลูกค้าชั่งได้ว่าได้อะไรเทียบกับที่จ่าย ใช้ตัวเลขที่ลูกค้าพูดเอง และชี้ไปที่ใบเสนอราคา", notHere: "ความเร่งด่วนด้านเวลา (G)" },
  { id: "F2", name: "ความเสี่ยงต่ำ", weight: 10, looks: "ตอบความกังวลที่ลูกค้ายกขึ้นมาเอง เริ่มทีละส่วนได้ และเงื่อนไขชัด", notHere: "เรื่องที่เลือกไม่ใส่ (บอกว่าเป็นความเสี่ยง แต่ไม่หักซ้ำ)" },
  { id: "G", name: "ทำไมเรา ทำไมตอนนี้", weight: 15, looks: "มีหลักฐานว่าต้องเป็นเรา (เดโมของลูกค้า ความสัมพันธ์ที่มี) และมีตัวเร่งด้านเวลาที่มาจากลูกค้า", notHere: "ราคาและความคุ้ม (F1)" },
];

export type Severity = "critical" | "major" | "minor";
export type Q1 = "ไป" | "ไม่ไป";
export type Q2 = "ไป" | "ไม่ไป" | "ตอบไม่ได้";

export interface ReviewRun {
  scores: Record<Criterion, { score: number; evidence: string[] }>;
  issues: { severity: Severity; text: string; why: string }[];
  q1: { answer: Q1; reason: string };
  q2: { answer: Q2; reason: string };
  /** What the customer will ask on demo day (not scored). */
  questions: string[];
  /** What to fix first. */
  fixes: string[];
  /** B or F2 cannot be written without the customer's own answer. */
  needsCustomer: boolean;
}

export type Verdict = "ส่งได้" | "แก้ก่อนส่ง" | "เขียนใหม่" | "กลับไปคุยลูกค้า";

export interface Review {
  scores: Record<Criterion, { score: number; points: number; evidence: string[] }>;
  total: number;
  /** Highest minus lowest run total. */
  spread: number;
  runs: number;
  needsHuman: boolean;
  issues: ReviewRun["issues"];
  q1: ReviewRun["q1"];
  q2: ReviewRun["q2"];
  questions: string[];
  fixes: string[];
  needsCustomer: boolean;
  verdict: Verdict;
  /** Facts the person chose to leave out: named as risks, not deducted again. */
  declined: string[];
}

const points = (score: number, weight: number) => Math.round(((score / 5) * weight) * 2) / 2;
const runTotal = (r: ReviewRun) => RUBRIC.reduce((s, c) => s + (r.scores[c.id].score / 5) * c.weight, 0);
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
};
/** The most frequent answer; a tie goes to the most cautious, in the order given. */
function majority<T extends string>(answers: T[], cautious: T[]): T {
  const count = (a: T) => answers.filter((x) => x === a).length;
  return [...cautious].sort((a, b) => count(b) - count(a))[0];
}

export function verdictOf(r: Omit<Review, "verdict">, hasQuote: boolean): Verdict {
  if (r.scores.A.score < 3 || r.needsCustomer) return "กลับไปคุยลูกค้า";
  if (r.total < 60) return "เขียนใหม่";
  const weak = RUBRIC.some((c) => r.scores[c.id].score < 3);
  const critical = r.issues.some((i) => i.severity === "critical");
  const priceOk = r.q2.answer === "ไป" || (r.q2.answer === "ตอบไม่ได้" && !hasQuote);
  if (r.total >= 80 && !weak && !critical && r.q1.answer === "ไป" && priceOk) return "ส่งได้";
  return "แก้ก่อนส่ง";
}

export function combineRuns(runs: ReviewRun[], hasQuote: boolean, declined: string[]): Review {
  if (runs.length === 0) throw new Error("ไม่มีผลตรวจให้รวม");
  const scores = Object.fromEntries(
    RUBRIC.map((c) => {
      const score = median(runs.map((r) => r.scores[c.id].score));
      // The quotes of the run closest to the median score.
      const near = [...runs].sort((a, b) => Math.abs(a.scores[c.id].score - score) - Math.abs(b.scores[c.id].score - score))[0];
      return [c.id, { score, points: points(score, c.weight), evidence: near.scores[c.id].evidence }];
    })
  ) as Review["scores"];
  const totals = runs.map(runTotal);
  const byTotal = runs.map((r, i) => ({ r, t: totals[i] })).sort((a, b) => a.t - b.t);
  // The median run; with two, the lower — the cautious read.
  const mid = byTotal[Math.floor((byTotal.length - 1) / 2)].r;

  const criticals = runs.flatMap((r) => r.issues.filter((i) => i.severity === "critical"));
  const seen = new Set<string>();
  const issues = [...criticals, ...mid.issues.filter((i) => i.severity !== "critical")].filter((i) => {
    const key = `${i.severity}:${i.text}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  const q1Answer = majority(runs.map((r) => r.q1.answer), ["ไม่ไป", "ไป"] as Q1[]);
  const q2Answer = majority(runs.map((r) => r.q2.answer), ["ไม่ไป", "ตอบไม่ได้", "ไป"] as Q2[]);
  const reasonOf = <K extends "q1" | "q2">(k: K, answer: string) =>
    (mid[k].answer === answer ? mid[k] : runs.find((r) => r[k].answer === answer)![k]).reason;

  const partial = {
    scores,
    total: Math.round(RUBRIC.reduce((s, c) => s + scores[c.id].points, 0)),
    spread: Math.round(Math.max(...totals) - Math.min(...totals)),
    runs: runs.length,
    needsHuman: runs.length < 3 || Math.max(...totals) - Math.min(...totals) > 5,
    issues,
    q1: { answer: q1Answer, reason: reasonOf("q1", q1Answer) },
    q2: { answer: q2Answer, reason: reasonOf("q2", q2Answer) },
    questions: [...new Set(runs.flatMap((r) => r.questions).map((q) => q.trim()).filter(Boolean))].slice(0, 5),
    fixes: mid.fixes.slice(0, 3),
    needsCustomer: runs.filter((r) => r.needsCustomer).length * 2 > runs.length,
    declined,
  };
  return { ...partial, verdict: verdictOf(partial, hasQuote) };
}

/** What the paper says, in its order — what the reviewer reads. */
export function proposalText(doc: ProposalDoc): string {
  const out: string[] = [];
  const add = (s: string) => {
    if (s.trim()) out.push(s);
  };
  const p = doc.onePager;
  const f = doc.facts;
  add(`เรื่อง : ${doc.subject}`);
  if (hasOnePager(doc)) {
    add("--- หน้า 1 ---");
    add(`สรุป: ${p.summary}`);
    const heard = p.heard.filter((x) => x.trim());
    if (heard.length) {
      add(`สิ่งที่เราได้ยินจาก${f.meeting.who}${f.meeting.date ? ` (${thaiDateAbbr(f.meeting.date)})` : ""}:`);
      heard.forEach((x) => add(`- ${x}`));
    }
    if (p.criteria.trim()) add(`สิ่งที่${f.meeting.who}ใช้ตัดสินใจ: ${p.criteria}`);
    const compare = p.compare.filter((r) => r.topic.trim() || r.today.trim() || r.start.trim());
    if (compare.length) {
      add("ใช้ระบบเดิมต่อ หรือเริ่มตอนนี้:");
      compare.forEach((r) => add(`- ${r.topic} | ใช้ระบบเดิมต่อ: ${r.today} | เริ่มตอนนี้: ${r.start}`));
    }
    if (p.hardest.title.trim()) {
      const ready = p.hardest.demoCase.trim() !== "" && f.demoReady.includes(p.hardest.demoCase);
      add(`งานที่ยากที่สุดของ${f.customerShort} ระบบทำแบบนี้: ตัวอย่าง: ${p.hardest.title}${ready ? " — ลองกดได้จริงในเดโม" : ""}`);
      p.hardest.steps.filter((x) => x.trim()).forEach((x, i) => add(`${i + 1}. ${x}`));
    }
    const leads = (title: string, xs: { lead: string; text: string }[]) => {
      const kept = xs.filter((x) => x.lead.trim() || x.text.trim());
      if (!kept.length) return;
      add(title);
      kept.forEach((x) => add(`- ${x.lead} ${x.text}`));
    };
    leads(`ทำไมต้องเป็น ${f.ourShort}:`, p.whyUs);
    leads("เริ่มแบบเสี่ยงน้อย:", p.lowRisk);
    if (p.excludedShort.trim()) add(`ไม่รวม: ${p.excludedShort} · รายการทั้งหมดดูหน้า 2`);
    if (p.nextStep.trim()) add(`ขั้นต่อไป: ${p.nextStep}`);
    add("--- หน้า 2 เป็นต้นไป ---");
  }
  const points2 = doc.points.filter((x) => x.problem.trim() || x.feature.trim());
  if (points2.length) {
    add("รายละเอียดแต่ละงาน:");
    points2.forEach((x) => add(`- ${x.title ? `${x.title}: ` : ""}ปัญหาที่พบวันนี้: ${x.problem} | สิ่งที่ระบบทำให้: ${x.feature} | ผลที่ได้: ${x.outcome}`));
  }
  const excluded = doc.excluded.filter((x) => x.trim());
  if (excluded.length) add(`ไม่รวมในเฟสนี้: ${excluded.join(" · ")}`);
  const modules = orderedModules(doc.modules, f);
  if (modules.length) {
    add("ขอบเขตงาน:");
    modules.forEach((m, i) => {
      const label = rolloutLabel(f, m.name);
      add(`${i + 1} ${m.name}${label ? ` [${label}]` : ""}`);
      m.parts.forEach((part) => add(`  - ${part.name}: ${partPoints(part).join(" · ")}`));
    });
  }
  const service = p.service.filter((x) => x.trim());
  if (service.length) {
    add("การติดตั้งและบริการ:");
    service.forEach((x) => add(`- ${x}`));
  }
  return out.join("\n");
}

/** A short stable fingerprint of what the paper says (FNV-1a, 32-bit). */
export function reviewRevision(doc: ProposalDoc): string {
  let h = 0x811c9dc5;
  for (const ch of proposalText(doc)) {
    h ^= ch.codePointAt(0)!;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

export interface StoredReview {
  at: string;
  /** reviewRevision of the paper that was read. */
  revision: string;
  review: Review;
}

const VERDICTS: Verdict[] = ["ส่งได้", "แก้ก่อนส่ง", "เขียนใหม่", "กลับไปคุยลูกค้า"];

/** Untrusted jsonb back into a stored review, or null when it is not one. */
export function parseStoredReview(v: unknown): StoredReview | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const o = v as Record<string, unknown>;
  const r = o.review as Record<string, unknown> | undefined;
  if (typeof o.at !== "string" || typeof o.revision !== "string" || !r || typeof r !== "object") return null;
  if (typeof r.total !== "number" || !VERDICTS.includes(r.verdict as Verdict) || !r.scores || typeof r.scores !== "object") return null;
  if (!RUBRIC.every((c) => typeof (r.scores as Record<string, { score?: unknown }>)[c.id]?.score === "number")) return null;
  return o as unknown as StoredReview;
}

/** The paper changed after it was reviewed. */
export const isStale = (doc: ProposalDoc): boolean => doc.review !== null && doc.review.revision !== reviewRevision(doc);

/** The quotation as the reviewer's Q2 needs it: number, lines, totals, the monthly fee. "" without one. */
export function quoteBrief(quote: QuoteDoc | null): string {
  if (!quote) return "";
  const t = quoteTotals(quote);
  const lines = [`ใบเสนอราคาเลขที่ ${quote.quoteNo || "(ยังไม่ออกเลข)"}`];
  for (const r of quote.rows) {
    if (!r.name.trim()) continue;
    lines.push(quote.lumpSum.enabled ? `- ${r.name}` : `- ${r.name}: ${formatTHB(lineTotal(r, quote.ratePerDay))} บาท`);
  }
  if (quote.lumpSum.enabled) lines.push(`ราคาเหมา ${formatTHB(t.subtotal)} บาท`);
  if (t.discount > 0) lines.push(`ส่วนลด ${formatTHB(t.discount)} บาท`);
  lines.push(`ยอดก่อนภาษี ${formatTHB(t.net)} บาท`, `ภาษีมูลค่าเพิ่ม ${formatTHB(t.vat)} บาท`, `รวมทั้งสิ้น ${formatTHB(t.grand)} บาท`);
  if (quote.ma.enabled) {
    const ma = maintenanceTotals(quote.ma);
    lines.push(`ค่าดูแลรายเดือน ${formatTHB(ma.monthly)} บาท${ma.includedMonths > 0 ? ` (${ma.includedMonths} เดือนแรกรวมในราคาโครงการ)` : ""}`);
  }
  return lines.join("\n");
}
