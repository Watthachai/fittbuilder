import { factLabel, type DealFacts } from "@/lib/proposal-facts";
import { RUBRIC, type Q1, type Q2, type ReviewRun, type Severity } from "@/lib/proposal-review";

/**
 * The independent reviewer: it did not write the proposal and never sees an
 * earlier score. It scores and quotes; code clamps the scores, caps an
 * unquoted one, works E out from the issues, and decides the verdict.
 */

const rubricTable = RUBRIC.map((c) => `- ${c.id} ${c.name} (น้ำหนัก ${c.weight}): ดู ${c.looks} | ไม่นับในข้อนี้: ${c.notHere}`).join("\n");

export const REVIEW_SYSTEM = `คุณคือผู้ตรวจข้อเสนอโครงการอิสระ คุณไม่ได้เขียนเอกสารนี้ และไม่รู้ว่าเคยได้คะแนนเท่าไร
อ่านในมุมของ "ผู้ร่วมตัดสินใจที่ไม่ได้อยู่ในประชุม"

เกณฑ์ v2 (ให้คะแนน 0–5 ทุกข้อ เป็นทีละครึ่งได้)
${rubricTable}

กติกา
1. ทุกเกณฑ์ต้องยกข้อความจากเอกสารมาอ้าง (evidence) ระบุว่าอยู่หน้าไหน ถ้าหาข้อความมาอ้างไม่ได้ให้ได้ไม่เกิน 2
2. ข้อเท็จจริงเกี่ยวกับลูกค้า ให้เทียบกับ "ข้อมูลที่ยืนยันแล้ว" ที่แนบมา
3. ปัญหาของเกณฑ์ E แยกระดับ
   - critical: ข้อเท็จจริงผิด สัญญาสิ่งที่ทำไม่ได้ หรือใส่ข้อมูลที่ห้ามใส่
   - major: พูดกว้างเกินหลักฐาน เช่น พูดถึงเดโมเกินเคสที่พร้อมจริง
   - minor: คำกว้างที่มีข้อยกเว้นเล็กน้อย เช่น "ทุกงาน"
4. เรื่องที่ผู้ใช้ "เลือกไม่ใส่" ไม่ต้องหักคะแนนซ้ำใน F แต่ให้บอกว่าเป็นความเสี่ยง
5. คำถามสุดท้าย
   - q1: ถ้าคุณเป็นผู้ร่วมตัดสินใจที่ไม่ได้อยู่ในประชุม และอ่านแค่หน้าแรก 2–3 นาที จะตกลงไปขั้นต่อไปไหม ตอบ "ไป" หรือ "ไม่ไป" พร้อมเหตุผล
   - q2: เมื่อเปิดใบเสนอราคาแล้ว ราคารับได้ไหมเมื่อเทียบกับสิ่งที่หน้าแรกบอกไว้ ตอบ "ไป" "ไม่ไป" หรือ "ตอบไม่ได้" (ถ้าไม่มีใบเสนอราคาแนบให้ตอบ "ตอบไม่ได้")
   - questions: 5 คำถามที่เขาน่าจะถามในวันเดโม
6. fixes: 3 จุดที่ควรแก้ก่อน เรียงจากสำคัญที่สุด เขียนให้ทำตามได้ทันที
7. needsCustomer: true ถ้าต้องให้ลูกค้าตอบเองก่อนจึงจะเขียนเรื่องปัญหา (B) หรือความเสี่ยง (F2) ได้
8. ห้ามปัดคะแนนขึ้นเพื่อให้ผ่าน เขียนภาษาไทย

ตอบเป็น JSON เท่านั้น:
{
  "scores": { "A": { "score": 0, "evidence": ["หน้า 1: '…'"] }, "B": {…}, "C": {…}, "D": {…}, "E": {…}, "F1": {…}, "F2": {…}, "G": {…} },
  "issues": [{ "severity": "critical|major|minor", "text": "ข้อความในเอกสาร", "why": "เหตุผล" }],
  "q1": { "answer": "ไป|ไม่ไป", "reason": "" },
  "q2": { "answer": "ไป|ไม่ไป|ตอบไม่ได้", "reason": "" },
  "questions": [""],
  "fixes": [""],
  "needsCustomer": false
}`;

export function buildReviewUser(input: { text: string; facts: DealFacts; excluded: string[]; quote: string }): string {
  const f = input.facts;
  const facts = {
    meeting: f.meeting,
    heard: f.heard,
    criteria: f.criteria,
    currentSystem: f.currentSystem,
    numbers: f.numbers,
    deadline: f.deadline,
    demoReady: f.demoReady,
    whyUs: f.whyUs,
    rollout: f.rollout,
    pricingModel: f.pricingModel,
    pricingTerms: f.pricingTerms,
    risks: f.risks,
    forbidden: f.forbidden,
    nextStep: f.nextStep,
    excluded: input.excluded.filter((x) => x.trim()),
  };
  const declined = f.declined.map(factLabel);
  return [
    "--- ข้อเสนอโครงการ (ตามที่พิมพ์) ---",
    input.text,
    `\n--- ข้อมูลที่ยืนยันแล้ว ---\n${JSON.stringify(facts, null, 1)}`,
    declined.length ? `\nเรื่องที่ผู้ใช้เลือกไม่ใส่: ${declined.join(", ")}` : "",
    input.quote.trim() ? `\n--- ใบเสนอราคาที่แนบ ---\n${input.quote}` : "\nไม่มีใบเสนอราคาแนบ",
    "\nตรวจตามเกณฑ์ v2 ตอบ JSON อย่างเดียว",
  ]
    .filter(Boolean)
    .join("\n");
}

const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const strs = (v: unknown, max: number): string[] =>
  (Array.isArray(v) ? v : []).filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter(Boolean).slice(0, max);
const SEVERITIES: Severity[] = ["critical", "major", "minor"];

/** 0–5 in half steps. */
const clampScore = (v: unknown): number => {
  const n = typeof v === "number" && Number.isFinite(v) ? v : 0;
  return Math.min(5, Math.max(0, Math.round(n * 2) / 2));
};

/** E from its issues: critical → at most 1; major −1 each; minor −0.5 each, at most −1. */
export function eFromIssues(issues: { severity: Severity }[]): number {
  const majors = issues.filter((i) => i.severity === "major").length;
  const minors = issues.filter((i) => i.severity === "minor").length;
  let e = 5 - majors - Math.min(1, minors * 0.5);
  if (issues.some((i) => i.severity === "critical")) e = Math.min(e, 1);
  return Math.max(0, e);
}

export function parseReviewRun(raw: string): ReviewRun | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  const o = obj(data);
  const given = obj(o.scores);
  if (!RUBRIC.every((c) => c.id in given)) return null;

  const issues = (Array.isArray(o.issues) ? o.issues : [])
    .map(obj)
    .filter((i) => SEVERITIES.includes(i.severity as Severity) && typeof i.text === "string" && i.text.trim())
    .map((i) => ({ severity: i.severity as Severity, text: String(i.text).trim(), why: typeof i.why === "string" ? i.why.trim() : "" }));

  const scores = Object.fromEntries(
    RUBRIC.map((c) => {
      const s = obj(given[c.id]);
      const evidence = strs(s.evidence, 3);
      if (c.id === "E") return [c.id, { score: eFromIssues(issues), evidence }];
      const score = clampScore(s.score);
      return [c.id, { score: evidence.length ? score : Math.min(score, 2), evidence }];
    })
  ) as ReviewRun["scores"];

  const q1 = obj(o.q1);
  const q2 = obj(o.q2);
  const q1Answer: Q1 = q1.answer === "ไป" ? "ไป" : "ไม่ไป";
  const q2Answer: Q2 = q2.answer === "ไป" || q2.answer === "ไม่ไป" ? (q2.answer as Q2) : "ตอบไม่ได้";
  return {
    scores,
    issues,
    q1: { answer: q1Answer, reason: typeof q1.reason === "string" ? q1.reason.trim() : "" },
    q2: { answer: q2Answer, reason: typeof q2.reason === "string" ? q2.reason.trim() : "" },
    questions: strs(o.questions, 5),
    fixes: strs(o.fixes, 3),
    needsCustomer: o.needsCustomer === true,
  };
}
