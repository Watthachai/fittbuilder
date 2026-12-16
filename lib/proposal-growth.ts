import type { ProposalDoc } from "@/lib/proposal";
import { moduleShortName, orderedModules } from "@/lib/proposal-facts";

/**
 * Page 3 of a proposal with a first page: "ระบบเดียว ที่โตไปกับ{ลูกค้า}", after the
 * owner's v20 proposal (spec addendum 2026-12-14), worded as the owner's page-3 v19
 * (2026-12-16). Four boxes around the
 * customer's data — what opens first, the AI that grows on it, the adjustments
 * the monthly service covers, the modules that come later — a banner, and, for
 * a system on the customer's own server, what that hardware buys them.
 *
 * Boxes 2 and 3 start from the company's standing offer; box 4 is typed per
 * deal. Absent (null) on the document until someone adds the page.
 */
export interface GrowthPage {
  title: string;
  subtitle: string;
  /** Box 1's "เริ่มต้น" row, e.g. moving the old data in; "" prints none. */
  start: string;
  /** Box 1: the modules that open in the first phase, in order. */
  phase: string[];
  /** Box 2: what AI adds, each with its short English tag. */
  ai: { text: string; tag: string }[];
  /** Box 3: what the monthly service adjusts. */
  adjust: string[];
  /** Box 4: modules that can come later. */
  next: string[];
  banner: string;
  /** The customer's own server; null for a system not installed on their premises. */
  hardware: { users: number; price: number } | null;
}

/** The four boxes' headings and tags — the same words on paper, in Word and in the editor. */
export const GROWTH_BOX = {
  phase: (n: number) => `วางรากฐานด้วย ${n} โมดูลหลัก`,
  phaseTag: "รวมในข้อเสนอนี้",
  ai: "ต่อยอด AI สู่การทำงานจริง",
  adjust: "พัฒนาต่อเนื่อง ปรับได้เสมอ",
  includedTag: "รวมในค่าบริการรายเดือนแล้ว",
  next: "ขยายโมดูลใหม่ ครอบคลุมทุกส่วนงาน",
  nextTag: "เสนอราคาแยกเมื่อพร้อม",
} as const;

export const GROWTH_AI: GrowthPage["ai"] = [
  { text: "รู้ล่วงหน้าว่าวัตถุดิบจะขาด", tag: "AI Forecast" },
  { text: "ถ่ายรูปบิล ระบบกรอกให้เอง", tag: "OCR" },
  { text: "ถามสต็อกได้เหมือนคุยกับคน", tag: "AI Chat" },
];

/** The last AI line, in the customer's name (the owner's v19). */
export const growthEdge = (who: string) => `สร้างอาวุธลับ ที่คู่แข่งของ${who}ยังไม่มี`;

export const GROWTH_ADJUST = [
  "เมื่อหน้างานเปลี่ยน ระบบสามารถปรับตามได้",
  "ลดขั้นตอนการทำงานให้สั้นลง",
  "เพิ่มรายงานที่ผู้บริหารอยากเห็น",
  "ปรับสิทธิ์การมองเห็นตามตำแหน่ง",
];

export const GROWTH_NEXT_FIRST = "ใช้ข้อมูลร่วมกันทุกระบบที่มี ไม่ต้องคีย์ซ้ำ";
export const GROWTH_BANNER = "นอกจากการขยายโมดูลใหม่ ทุกอย่างรวมในค่าบริการรายเดือน";

/** The page as first added: titled for the customer, box 1 from the rollout. */
export function newGrowth(doc: ProposalDoc): GrowthPage {
  const who = doc.facts.customerShort.trim() || doc.customerName.trim();
  return {
    title: `ระบบเดียว ที่โตไปกับ${who} ต่อยอด AI ได้โดยไม่ต้องเปลี่ยนโปรแกรมอีก`,
    subtitle: "ทุกฝ่าย ทุกข้อมูล อยู่ในระบบเดียวกัน",
    start: "",
    phase: orderedModules(doc.modules, doc.facts).map((m) => moduleShortName(m.name)),
    ai: [...GROWTH_AI.map((x) => ({ ...x })), { text: growthEdge(who), tag: "" }],
    adjust: [...GROWTH_ADJUST],
    next: [GROWTH_NEXT_FIRST],
    banner: GROWTH_BANNER,
    hardware: null,
  };
}

const str = (v: unknown) => (typeof v === "string" ? v : "");
const strs = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const positive = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);

export function parseGrowth(raw: unknown): GrowthPage | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const o = raw as Record<string, unknown>;
  const h = o.hardware && typeof o.hardware === "object" ? (o.hardware as Record<string, unknown>) : null;
  const users = positive(h?.users);
  const price = positive(h?.price);
  return {
    title: str(o.title),
    subtitle: str(o.subtitle),
    start: str(o.start),
    phase: strs(o.phase),
    ai: (Array.isArray(o.ai) ? o.ai : []).flatMap((x) =>
      x && typeof x === "object" && !Array.isArray(x) ? [{ text: str((x as Record<string, unknown>).text), tag: str((x as Record<string, unknown>).tag) }] : []
    ),
    adjust: strs(o.adjust),
    next: strs(o.next),
    banner: str(o.banner),
    hardware: users && price ? { users, price } : null,
  };
}

const baht = (n: number) => `ประมาณ ${n.toLocaleString("en-US")} บาท`;

/** The hardware strip: three steps, in the customer's name. */
export function hardwareStrip(g: GrowthPage, customerShort: string) {
  const hw = g.hardware ?? { users: 0, price: 0 };
  return {
    title: `ลงทุนฮาร์ดแวร์ของ${customerShort}เอง ได้อะไรกลับมา`,
    tag: "Local Server / Local AI",
    steps: [
      // Titles break where the owner's v20 breaks them ("\n"; the paper keeps it).
      { icon: "server", title: "เตรียม Server\nเพียงเครื่องเดียว", text: `พร้อมการ์ดจอ เพื่อการใช้งาน ${hw.users} คน`, strong: baht(hw.price) },
      { icon: "lock", title: `ข้อมูลปลอดภัย\nอยู่บนเครื่องของ${customerShort}`, text: "ฐานข้อมูล ไฟล์ และ AI อยู่ในเครื่องเดียว", strong: "ไม่ออกนอกบริษัท" },
      { icon: "coin", title: "ใช้ AI กี่คน กี่ครั้ง\nก็ไม่มีค่าใช้จ่ายเพิ่ม", text: "รัน Local AI ในเครื่องนี้ ยิ่งใช้มาก ยิ่งคุ้มค่า", strong: "ยิ่งคืนทุนเร็ว" },
    ] as const,
  };
}

/** "สิ่งที่ลูกค้าต้องจัดเตรียม" at the end of the paper — only for the customer's own server. */
export function prepareLine(g: GrowthPage | null): string {
  if (!g?.hardware) return "";
  return `เครื่อง PC ใหม่พร้อมการ์ดจอ 1 เครื่อง สำหรับใช้เป็น Server และ AI Server ของระบบ ราคา${baht(g.hardware.price)} (ไม่รวมในค่าบริการรายเดือน) ทีมเราช่วยแนะนำสเปกก่อนซื้อและติดตั้งระบบให้`;
}

/** A module's title in the scope: Thai first, English after ("Module: Sales (งานขาย)" → "งานขาย (Sales)"). */
export function moduleTitle(name: string): string {
  const m = name.match(/^\s*module\s*:\s*(.+?)\s*\(([^()]+)\)\s*$/i);
  if (m) return `${m[2].trim()} (${m[1].trim()})`;
  return name.replace(/^\s*module\s*:\s*/i, "").trim();
}

/** The scope's opening line, listing its parts in rollout order; "" for a single part. */
export function scopeIntro(moduleNames: string[]): string {
  const names = moduleNames.map(moduleShortName).filter(Boolean);
  if (names.length < 2) return "";
  const list = `${names.slice(0, -1).join(" ")} และ${names[names.length - 1]}`;
  return `ขอบเขตงานมี ${names.length} ส่วน ได้แก่ ${list} เรียงตามลำดับการเปิดใช้งาน`;
}
