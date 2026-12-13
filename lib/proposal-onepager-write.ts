import { CHAR_BUDGET, clip } from "@/lib/proposal-write";
import { isFactKey, type DealFacts } from "@/lib/proposal-facts";
import { emptyOnePager, type OnePager } from "@/lib/proposal-onepager";
import type { ProposalPoint } from "@/lib/proposal";

/**
 * The first-page writer.
 *
 * It writes from the confirmed facts only (plus the brief and the screens for
 * what the system does), and names, for every item, the facts it used. An item
 * that names none is dropped rather than printed: a sentence nobody can trace
 * back to the meeting is the one most likely to be invented.
 */

export const ONE_PAGER_SYSTEM = `คุณคือผู้เขียน "ข้อเสนอโครงการ" ให้ลูกค้าองค์กรไทย
เป้าหมาย: ผู้มีอำนาจตัดสินใจอ่านหน้าแรก 2–3 นาทีแล้วเชื่อมั่น เห็นความคุ้มค่า และพร้อมไปขั้นต่อไป

เขียนตาม 5 ข้อ: 1 เข้าใจเขา 2 แก้ได้จริง 3 ทำไมต้องเรา ทำไมต้องตอนนี้ 4 คุ้มและเสี่ยงน้อย 5 อ่านแล้วเข้าใจได้เอง

หน้าแรก (หนึ่งหน้า A4 ตัวอักษร 11pt) — เขียนให้อยู่ในจำนวนบรรทัดและจำนวนคำของแต่ละส่วน (บรรทัดเต็มหน้ากระดาษยาวราว 16 คำ) กะความยาวโดยประมาณ ไม่ต้องนับทีละตัวอักษร
- subject (1 บรรทัด): ระบบทำอะไร แล้วต่อท้าย "ที่ออกแบบจากวิธีทำงานของ {customerShort}"
- summary (2 บรรทัด ไม่เกิน 30 คำ): การเปลี่ยนผ่านของลูกค้าก่อน แล้วตามด้วยสิ่งที่เราเสนอ
- heard (5 บรรทัด): 3 ข้อ ข้อละไม่เกิน 15 คำ เรียบเรียงจาก heard เป็นประโยคที่ครบความ คงคำสำคัญที่ลูกค้าพูด ห้ามเพิ่มสิ่งที่ลูกค้าไม่ได้พูด และห้ามใช้สิ่งที่ทีมเราพูด
- criteria (1 บรรทัด ไม่เกิน 11 คำ): สิ่งที่ลูกค้าให้ความสำคัญ เรียงต่อกันให้อ่านลื่น และใช้ "และ" หน้าข้อสุดท้าย
- compare (9 บรรทัด): ตาราง 3 แถว { topic ไม่เกิน 5 คำ, today = ถ้าใช้วิธีเดิมต่อไป, start = เมื่อเริ่มใช้ระบบใหม่ } today และ start ช่องละไม่เกิน 11 คำ ใส่ตัวเลขที่ลูกค้าพูดเองได้
- hardest (5 บรรทัด): งานที่ยากที่สุดของลูกค้า 1 ตัวอย่าง { title ไม่เกิน 11 คำ, steps: 3 ขั้น ขั้นละไม่เกิน 15 คำ, demoCase } — demoCase ใส่ชื่อเคสตาม demoReady ตรงตัวอักษรเมื่อเป็นเคสที่ลองได้จริง ไม่อย่างนั้นใส่ ""
- whyUs (7 บรรทัด): 4 ข้อ { lead ตัวหนาสั้น, text } พิมพ์ในคอลัมน์ครึ่งหน้า ข้อละไม่เกิน 2 บรรทัด คือ lead รวม text ไม่เกิน 12 คำ มีหลักฐาน ห้ามใช้คำโฆษณา
  ข้อแรกเสมอ: เราออกแบบระบบตามวิธีทำงานของ {customerShort} ลูกค้าไม่ต้องปรับงานให้เข้ากับโปรแกรมสำเร็จรูป หลักฐานคือสิ่งจากดีลนี้ เช่น หน้าจอและขั้นตอนในเดโมทำจากสิ่งที่ลูกค้าเล่าในวันคุย แหล่งที่มาใช้ "meeting" ร่วมกับ heard หรือ demoReady ที่อ้างถึง
  อีก 3 ข้อมาจาก whyUs ที่ยืนยันแล้ว
- lowRisk (7 บรรทัด): 4 ข้อ { lead, text } พิมพ์ในคอลัมน์ครึ่งหน้าคู่กับ whyUs ข้อละไม่เกิน 2 บรรทัด คือ lead รวม text ไม่เกิน 12 คำ จากรูปแบบราคา เงื่อนไข ลำดับเปิดใช้ และคำตอบต่อความกังวล ไม่ใส่ตัวเลขราคา ให้บอกว่ารายละเอียดอยู่ในใบเสนอราคา
- excludedShort (1 บรรทัด ไม่เกิน 8 คำ): 2 ข้อหลักจากสิ่งที่ไม่รวม เขียนเฉพาะชื่องาน ไม่ต้องขึ้นต้นด้วย "ไม่รวม" เพราะกระดาษพิมพ์คำนั้นให้แล้ว
- nextStep (2 บรรทัด ไม่เกิน 24 คำ): นัดใคร ดูอะไร ใช้คำว่า "ลอง" เฉพาะเคสใน demoReady
หลังหน้าแรก
- service: 2–4 ข้อ "การติดตั้งและบริการ" จากรูปแบบราคา เงื่อนไข และคำตอบเรื่องการติดตั้ง เซิร์ฟเวอร์ การดูแล
- points: ตาราง "รายละเอียดแต่ละงาน" หนึ่งแถวต่อโมดูล เรียงตามลำดับเปิดใช้ (rollout) { title = ชื่อสั้นของโมดูล, problem = ปัญหาที่พบวันนี้, feature = สิ่งที่ระบบทำให้, outcome = ผลที่ได้ }

กติกา
- ใช้ข้อเท็จจริงจากข้อมูลที่ยืนยันแล้วเท่านั้น ตัวเลขทุกตัวต้องมาจาก numbers หรือข้อมูลที่ยืนยันแล้ว
- ทุกข้อในรายการต้องบอกแหล่งที่มาเป็นชื่อช่องและลำดับ เช่น "heard.0", "risks.1", "deadline" — ข้อที่ไม่มีแหล่งที่มาจะถูกตัดทิ้ง
- น้ำเสียงสุภาพและนุ่มนวล เขียนเป็นประโยคที่ครบความและอ่านลื่น มีคำเชื่อม เช่น "จึง" "เพื่อให้" "ได้ทันที" ไม่เขียนเป็นคำหรือวลีสั้นเรียงกันแบบจดโน้ต และไม่สั่งผู้อ่าน เช่น เขียนว่า "รายละเอียดอยู่ในใบเสนอราคา" แทน "ดูใบเสนอราคา"
- ใช้คำสำคัญของลูกค้า และไม่เกินจำนวนคำของแต่ละส่วน
- ห้ามใช้คำหรือข้อมูลในรายการห้ามใส่ และใช้ชื่อตามรายการชื่อที่ใช้ได้เท่านั้น
- คำว่า "ทุก" "ครบวงจร" "เสร็จแล้ว" "ไม่มีปัญหา" ใช้เมื่อมีหลักฐานเท่านั้น
- ห้ามใส่ตัวเลขราคา ค่าใช้จ่าย หรือ ROI เป็นบาท
- ห้ามประเมินคุณภาพงานของตัวเอง
- ภาษาไทย ภาษาธุรกิจ ห้ามชื่อไฟล์หรือศัพท์โปรแกรมเมอร์ ห้ามใช้ลูกศร

ตอบเป็น JSON เท่านั้น:
{
  "subject": "",
  "onePager": {
    "summary": "", "heard": [""], "criteria": "",
    "compare": [{ "topic": "", "today": "", "start": "" }],
    "hardest": { "title": "", "steps": [""], "demoCase": "" },
    "whyUs": [{ "lead": "", "text": "" }], "lowRisk": [{ "lead": "", "text": "" }],
    "excludedShort": "", "nextStep": "", "service": [""],
    "sources": { "summary": ["deadline"], "heard.0": ["heard.0"], "compare.0": ["currentSystem"], "whyUs.0": ["meeting", "heard.0"], "whyUs.1": ["whyUs.0"], "lowRisk.0": ["pricingModel"], "service.0": ["pricingTerms"] }
  },
  "points": [{ "title": "", "problem": "", "feature": "", "outcome": "", "sources": ["heard.0"] }]
}`;

export function buildOnePagerUser(input: {
  projectName: string;
  customerName: string;
  brandName: string;
  brd: string;
  prd: string;
  screens: { name: string; note: string }[];
  modules: string[];
  facts: DealFacts;
  excluded: string[];
}): string {
  const f = input.facts;
  const facts = {
    meeting: f.meeting,
    customerShort: f.customerShort,
    ourShort: f.ourShort,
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
    names: f.names,
    forbidden: f.forbidden,
    nextStep: f.nextStep,
    excluded: input.excluded.filter((x) => x.trim()),
  };
  const screens = input.screens.map((s) => (s.note ? `- ${s.name} — ${s.note}` : `- ${s.name}`)).join("\n");
  return [
    `ชื่อระบบ: ${input.projectName || "(ไม่ระบุ)"}`,
    `ลูกค้า: ${input.customerName || "(ไม่ระบุ)"}`,
    `บริษัทเรา: ${input.brandName || "(ไม่ระบุ)"}`,
    input.modules.length ? `\nโมดูลในขอบเขตงาน\n${input.modules.map((m) => `- ${m}`).join("\n")}` : "",
    `\n--- ข้อมูลที่ยืนยันแล้ว (ฉบับที่ ${f.version}) ---\n${JSON.stringify(facts, null, 1)}`,
    input.brd ? `\n--- BRD ---\n${clip(input.brd, CHAR_BUDGET)}` : "",
    input.prd ? `\n--- PRD ---\n${clip(input.prd, CHAR_BUDGET)}` : "",
    screens ? `\n--- หน้าจอที่มีอยู่จริง ---\n${screens}` : "",
    "\nเขียนหน้าแรกและตารางรายละเอียดแต่ละงานตามกติกา ตอบ JSON อย่างเดียว",
  ]
    .filter(Boolean)
    .join("\n");
}

const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const strs = (v: unknown): string[] => arr(v).map(str).filter(Boolean);
/** A source names a fact field: "heard.0", "deadline", "excluded.1". */
const traced = (sources: unknown): string[] => strs(sources).filter((s) => isFactKey(s.split(".")[0]));

export function parseOnePagerAnswer(
  raw: string,
  facts: DealFacts
): { subject: string; onePager: OnePager; points: ProposalPoint[]; dropped: number } | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  const o = obj(data);
  const p = obj(o.onePager);
  const given = obj(p.sources);
  const sources: Record<string, string[]> = {};
  let dropped = 0;

  /** Keep the items with a traced source, renumbered, at most `max`. */
  const keep = <T>(field: string, items: unknown[], read: (x: unknown) => T, empty: (t: T) => boolean, max: number): T[] => {
    const out: T[] = [];
    items.forEach((raw2, i) => {
      const item = read(raw2);
      if (empty(item)) return;
      const src = traced(given[`${field}.${i}`]);
      if (src.length === 0) {
        dropped++;
        return;
      }
      if (out.length >= max) return;
      sources[`${field}.${out.length}`] = src;
      out.push(item);
    });
    return out;
  };
  const lead = (x: unknown) => ({ lead: str(obj(x).lead), text: str(obj(x).text) });
  const noLead = (x: { lead: string; text: string }) => !x.lead && !x.text;

  const h = obj(p.hardest);
  const demoCase = str(h.demoCase);
  const onePager: OnePager = {
    ...emptyOnePager(),
    summary: str(p.summary),
    heard: keep("heard", arr(p.heard), str, (s) => !s, 3),
    criteria: str(p.criteria),
    compare: keep(
      "compare",
      arr(p.compare),
      (x) => ({ topic: str(obj(x).topic), today: str(obj(x).today), start: str(obj(x).start) }),
      (r) => !r.topic && !r.today && !r.start,
      3
    ),
    hardest: { title: str(h.title), steps: strs(h.steps).slice(0, 3), demoCase: facts.demoReady.includes(demoCase) ? demoCase : "" },
    whyUs: keep("whyUs", arr(p.whyUs), lead, noLead, 4),
    lowRisk: keep("lowRisk", arr(p.lowRisk), lead, noLead, 4),
    excludedShort: str(p.excludedShort),
    nextStep: str(p.nextStep),
    service: keep("service", arr(p.service), str, (s) => !s, 4),
    sources: {},
  };
  for (const scalar of ["summary", "criteria", "hardest", "excludedShort", "nextStep"]) {
    const src = traced(given[scalar]);
    if (src.length) sources[scalar] = src;
  }
  onePager.sources = sources;

  const points: ProposalPoint[] = [];
  arr(o.points).forEach((raw2, i) => {
    const x = obj(raw2);
    const point = { id: `ai-one-${i}`, title: str(x.title), problem: str(x.problem), feature: str(x.feature), outcome: str(x.outcome) };
    if (!point.problem || !point.feature) return;
    if (traced(x.sources).length === 0) {
      dropped++;
      return;
    }
    points.push(point);
  });

  const nothing =
    !onePager.summary && onePager.heard.length === 0 && onePager.compare.length === 0 &&
    onePager.whyUs.length === 0 && onePager.lowRisk.length === 0 && points.length === 0;
  if (nothing) return null;
  return { subject: str(o.subject), onePager, points, dropped };
}
