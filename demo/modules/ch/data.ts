import { commit } from "../kit";
import { COMPANY } from "../company";

/**
 * รวมแชทลูกค้า — every customer chat from seven platforms in one place.
 *
 * Ported from a workspace member's omnichannel inbox prototype onto the kit.
 * What it promised and this keeps: each platform's own reply window, a
 * first-response clock, rules for who gets a new chat, automatic welcome and
 * after-hours messages, one customer across channels (merge and undo), and a
 * record of everything staff did — which the prototype only showed as five
 * fixed samples.
 *
 * Unlike the rest of the demo this module runs on the real clock: an SLA in
 * minutes and a 24-hour window mean nothing against a fixed date, and real LINE
 * messages (line.ts) arrive now.
 */

/* ------------------------------------------------------------ platforms */

export type Platform = "facebook" | "instagram" | "line" | "tiktok" | "tiktok_shop" | "shopee" | "lazada";

export const PLATFORMS: Record<Platform, { name: string; color: string }> = {
  line: { name: "LINE", color: "#06C755" },
  facebook: { name: "Facebook", color: "#1877F2" },
  instagram: { name: "Instagram", color: "#E4405F" },
  tiktok: { name: "TikTok", color: "#111827" },
  tiktok_shop: { name: "TikTok Shop", color: "#FE2C55" },
  shopee: { name: "Shopee", color: "#EE4D2D" },
  lazada: { name: "Lazada", color: "#0F146D" },
};

export const PLATFORM_ORDER: Platform[] = ["line", "facebook", "instagram", "tiktok", "tiktok_shop", "shopee", "lazada"];

const H = 3_600_000;
const MIN = 60_000;

/**
 * How long after the customer's last message each platform lets a business
 * answer, and how long an answer may be. Meta's 24 hours (7 days with the
 * HUMAN_AGENT tag on Facebook) is the rule people trip on most.
 */
const WINDOW: Record<Platform, { hours: number | null; maxChars: number; rule: string }> = {
  line: { hours: null, maxChars: 5000, rule: "LINE ตอบได้ตลอดเวลา" },
  tiktok_shop: { hours: null, maxChars: 1000, rule: "TikTok Shop ตอบได้ตลอดเวลา" },
  facebook: { hours: 24, maxChars: 2000, rule: "Facebook ตอบได้ภายใน 24 ชม. หลังข้อความล่าสุดของลูกค้า (แท็ก HUMAN_AGENT ขยายได้ถึง 7 วัน)" },
  instagram: { hours: 24, maxChars: 1000, rule: "Instagram ตอบได้ภายใน 24 ชม. หลังข้อความล่าสุดของลูกค้า" },
  tiktok: { hours: 48, maxChars: 1000, rule: "TikTok ตอบได้ภายใน 48 ชม. หลังข้อความล่าสุดของลูกค้า" },
  shopee: { hours: 7 * 24, maxChars: 600, rule: "Shopee ตอบได้ภายใน 7 วัน และไม่เกิน 600 ตัวอักษร" },
  lazada: { hours: 30 * 24, maxChars: 1000, rule: "Lazada ตอบได้ภายใน 30 วัน" },
};

/* ------------------------------------------------------------------ people */

export type Role = "ผู้ดูแลระบบ" | "หัวหน้าทีม" | "เจ้าหน้าที่" | "ผู้ดูอย่างเดียว";
export const ROLES: Role[] = ["ผู้ดูแลระบบ", "หัวหน้าทีม", "เจ้าหน้าที่", "ผู้ดูอย่างเดียว"];

export type Agent = { id: string; name: string; role: Role; team: string; status: "ออนไลน์" | "ไม่ว่าง" | "ออฟไลน์" };

export const AGENTS: Agent[] = [
  { id: "a1", name: "สมศักดิ์ ใจดี", role: "ผู้ดูแลระบบ", team: "ฝ่ายไอที", status: "ออนไลน์" },
  { id: "a2", name: "วรรณา มีสุข", role: "หัวหน้าทีม", team: "ฝ่ายบริการลูกค้า", status: "ออนไลน์" },
  { id: "a3", name: "ธนวัฒน์ แสงทอง", role: "เจ้าหน้าที่", team: "ทีมขายองค์กร", status: "ออนไลน์" },
  { id: "a4", name: "พิมพ์ชนก ศรีงาม", role: "เจ้าหน้าที่", team: "ทีมขายออนไลน์", status: "ไม่ว่าง" },
  { id: "a5", name: "อนุชา ทองดี", role: "เจ้าหน้าที่", team: "ทีมขายออนไลน์", status: "ออนไลน์" },
  { id: "a6", name: "กาญจนา ใจเย็น", role: "ผู้ดูอย่างเดียว", team: "ฝ่ายบริหาร", status: "ออฟไลน์" },
];

export const agentOf = (id: string | null | undefined): Agent | undefined => AGENTS.find((a) => a.id === id);

type Power = "ตอบ" | "ดูแลแชท" | "ตั้งค่า" | "ช่องทาง";
const POWERS: Record<Role, Power[]> = {
  ผู้ดูแลระบบ: ["ตอบ", "ดูแลแชท", "ตั้งค่า", "ช่องทาง"],
  หัวหน้าทีม: ["ตอบ", "ดูแลแชท", "ตั้งค่า"],
  เจ้าหน้าที่: ["ตอบ", "ดูแลแชท"],
  ผู้ดูอย่างเดียว: [],
};
const REFUSAL: Record<Power, string> = {
  ตอบ: "ผู้ดูอย่างเดียวตอบแชทไม่ได้",
  ดูแลแชท: "ผู้ดูอย่างเดียวเปลี่ยนแชทไม่ได้",
  ตั้งค่า: "เฉพาะหัวหน้าทีมหรือผู้ดูแลระบบที่แก้การตั้งค่านี้ได้",
  ช่องทาง: "เฉพาะผู้ดูแลระบบที่เปิดปิดช่องทางได้",
};

/** What the person working may do — the screens disable what this says no to. */
export const may = (agentId: string, power: Power): boolean => {
  const a = agentOf(agentId);
  return a !== undefined && POWERS[a.role].includes(power);
};

function actor(agentId: string, power: Power): Agent {
  const a = agentOf(agentId);
  if (!a) throw new Error("ไม่พบผู้ใช้งาน");
  if (!POWERS[a.role].includes(power)) throw new Error(REFUSAL[power]);
  return a;
}

/* ---------------------------------------------------------------- records */

export type Segment = "ลูกค้าองค์กร" | "ลูกค้า SME" | "ลูกค้าออนไลน์" | "ตัวแทนจำหน่าย";
export const SEGMENTS: Segment[] = ["ลูกค้าองค์กร", "ลูกค้า SME", "ลูกค้าออนไลน์", "ตัวแทนจำหน่าย"];

export type Contact = {
  id: string;
  name: string;
  company: string;
  phone: string;
  email: string;
  segment: Segment;
  tags: string[];
  /** The person's id on each platform they wrote from. */
  ids: { platform: Platform; userId: string }[];
  /** Contacts merged into this one, kept whole so the merge can be undone. */
  mergedFrom: Contact[];
  /** A person who wrote to the connected LINE OA for real. */
  real?: boolean;
  picture?: string | null;
};

export type Channel = {
  id: string;
  platform: Platform;
  account: string;
  enabled: boolean;
  state: "เชื่อมต่อแล้ว" | "รออนุมัติจากแพลตฟอร์ม" | "โทเคนใกล้หมดอายุ";
  /** The LINE OA connected for real through FITT Builder. */
  real?: boolean;
};

export type MessageState = "ส่งแล้ว" | "กำลังส่ง" | "ส่งไม่สำเร็จ";

export type Message = {
  id: string;
  dir: "in" | "out" | "system";
  text: string;
  at: number;
  /** Who sent an outgoing message: a person's name, or "ระบบอัตโนมัติ". */
  by?: string;
  /** Sent by an automation — it does not count as answering the customer. */
  auto?: boolean;
  /** Seen only by staff. */
  note?: boolean;
  state?: MessageState;
  /** Why a real LINE send failed. */
  failure?: string;
  /** The event id on FITT Builder, for a real LINE message. */
  lineEventId?: number;
};

export type ConversationStatus = "เปิด" | "รอลูกค้า" | "ปิดแล้ว";
export const STATUSES: ConversationStatus[] = ["เปิด", "รอลูกค้า", "ปิดแล้ว"];
export type Priority = "ต่ำ" | "ปกติ" | "สูง" | "ด่วน";
export const PRIORITIES: Priority[] = ["ต่ำ", "ปกติ", "สูง", "ด่วน"];

export type Conversation = {
  id: string;
  channelId: string;
  platform: Platform;
  contactId: string;
  agentId: string | null;
  status: ConversationStatus;
  priority: Priority;
  tags: string[];
  messages: Message[];
  openedAt: number;
  /** When a person (not an automation) first answered. */
  firstResponseAt: number | null;
  unread: number;
  humanAgentTag: boolean;
  real?: boolean;
  lineUserId?: string;
};

export type OrderStatus = "รอชำระ" | "รอจัดส่ง" | "จัดส่งแล้ว" | "สำเร็จ" | "ยกเลิก";
export type Order = {
  id: string;
  platform: "shopee" | "lazada" | "tiktok_shop";
  contactId: string;
  status: OrderStatus;
  items: { sku: string; name: string; qty: number; price: number }[];
  tracking?: string;
  createdAt: number;
};

export type QuickReply = { id: string; shortcut: string; title: string; category: string; text: string };

export type Strategy = "วนตามคิว" | "คนที่งานน้อยที่สุด" | "ระบุคน";
export const STRATEGIES: Strategy[] = ["วนตามคิว", "คนที่งานน้อยที่สุด", "ระบุคน"];
export type Rule = { id: string; name: string; platforms: Platform[]; strategy: Strategy; agentIds: string[]; active: boolean; cursor: number };

export type Automation = { id: string; name: string; kind: "ต้อนรับ" | "นอกเวลาทำการ" | "คำสำคัญ"; keyword?: string; text: string; active: boolean };

export type DealStage = "เสนอราคา" | "ต่อรอง" | "ปิดการขาย" | "ไม่สำเร็จ";
export const DEAL_STAGES: DealStage[] = ["เสนอราคา", "ต่อรอง", "ปิดการขาย", "ไม่สำเร็จ"];
export type Deal = { id: string; contactId: string; conversationId: string; title: string; value: number; stage: DealStage; by: string; at: number };

export type AuditAction =
  | "ตอบแชท"
  | "บันทึกภายใน"
  | "มอบหมายแชท"
  | "ปิดแชท"
  | "เปลี่ยนสถานะแชท"
  | "เปลี่ยนความสำคัญ"
  | "ติดแท็ก"
  | "ขยายเวลาตอบ"
  | "รวมรายชื่อลูกค้า"
  | "แยกรายชื่อลูกค้า"
  | "สร้างดีล"
  | "เปลี่ยนการตั้งค่า"
  | "จำลองข้อความเข้า";
export const AUDIT_ACTIONS: AuditAction[] = [
  "ตอบแชท", "บันทึกภายใน", "มอบหมายแชท", "ปิดแชท", "เปลี่ยนสถานะแชท", "เปลี่ยนความสำคัญ", "ติดแท็ก", "ขยายเวลาตอบ",
  "รวมรายชื่อลูกค้า", "แยกรายชื่อลูกค้า", "สร้างดีล", "เปลี่ยนการตั้งค่า", "จำลองข้อความเข้า",
];
export type AuditEntry = { id: string; at: number; actor: string; role: Role | "ระบบ"; action: AuditAction; target: string; detail: string };

/* ------------------------------------------------------------- settings */

export const SETTINGS = {
  /** Minutes a customer may wait for the first human answer. */
  firstResponseMinutes: 60,
  /** Bangkok time, Monday to Friday. */
  businessStart: "08:30",
  businessEnd: "17:30",
  businessDays: [1, 2, 3, 4, 5] as number[],
};

const minutesOf = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** Whether a moment falls in business hours, in Bangkok time whatever the browser's zone. */
export function inBusinessHours(at: number): boolean {
  const bkk = new Date(at + 7 * H);
  if (!SETTINGS.businessDays.includes(bkk.getUTCDay())) return false;
  const m = bkk.getUTCHours() * 60 + bkk.getUTCMinutes();
  return m >= minutesOf(SETTINGS.businessStart) && m < minutesOf(SETTINGS.businessEnd);
}

/* ---------------------------------------------------------------- sample */

const T0 = Date.now();
const ago = (minutes: number) => T0 - minutes * MIN;
let idSeq = 0;
const nextId = (p: string) => `${p}-${(++idSeq).toString(36)}`;

export const CHANNELS: Channel[] = [
  { id: "ch-line", platform: "line", account: "LINE OA @tuaiyang", enabled: true, state: "เชื่อมต่อแล้ว" },
  { id: "ch-fb", platform: "facebook", account: "เพจ ตัวอย่างอุตสาหกรรม", enabled: true, state: "เชื่อมต่อแล้ว" },
  { id: "ch-ig", platform: "instagram", account: "@tuaiyang.industrial", enabled: true, state: "โทเคนใกล้หมดอายุ" },
  { id: "ch-tiktok", platform: "tiktok", account: "@tuaiyang.tools", enabled: true, state: "เชื่อมต่อแล้ว" },
  { id: "ch-ttshop", platform: "tiktok_shop", account: "TikTok Shop ตัวอย่างเครื่องมือช่าง", enabled: true, state: "รออนุมัติจากแพลตฟอร์ม" },
  { id: "ch-shopee", platform: "shopee", account: "Shopee ร้านตัวอย่างอุตสาหกรรม", enabled: true, state: "เชื่อมต่อแล้ว" },
  { id: "ch-lazada", platform: "lazada", account: "Lazada ตัวอย่างอุตสาหกรรม", enabled: true, state: "เชื่อมต่อแล้ว" },
];

export const CONTACTS: Contact[] = [
  { id: "c1", name: "คุณวิชัย ศรีสวัสดิ์", company: "บจก. ไทยเมทัลเวิร์ค", phone: "081-234-5671", email: "wichai@thaimetalwork.example", segment: "ลูกค้าองค์กร", tags: ["ลูกค้าประจำ"], ids: [{ platform: "line", userId: "line-c1" }], mergedFrom: [] },
  { id: "c2", name: "คุณปวีณา นาคสุข", company: "หจก. พีเอ็น ซัพพลาย", phone: "089-765-4320", email: "paweena@pnsupply.example", segment: "ตัวแทนจำหน่าย", tags: ["ตัวแทน"], ids: [{ platform: "line", userId: "line-c2" }], mergedFrom: [] },
  { id: "c3", name: "คุณธีรพงษ์ วงศ์ใหญ่", company: "บมจ. สยามออโต้พาร์ท", phone: "086-111-2233", email: "theerapong@siamautopart.example", segment: "ลูกค้าองค์กร", tags: ["โครงการ"], ids: [{ platform: "facebook", userId: "fb-c3" }], mergedFrom: [] },
  { id: "c4", name: "คุณอรอุมา แก้วมณี", company: "", phone: "092-345-6789", email: "", segment: "ลูกค้าออนไลน์", tags: [], ids: [{ platform: "shopee", userId: "shp-c4" }], mergedFrom: [] },
  { id: "c5", name: "คุณจิรายุ ปัญญาดี", company: "", phone: "095-678-1234", email: "", segment: "ลูกค้าออนไลน์", tags: [], ids: [{ platform: "lazada", userId: "lzd-c5" }], mergedFrom: [] },
  { id: "c6", name: "คุณสุนิสา พรหมมา", company: "ร้านสุนิสาการช่าง", phone: "083-222-3344", email: "sunisa.shop@mail.example", segment: "ลูกค้า SME", tags: [], ids: [{ platform: "instagram", userId: "ig-c6" }], mergedFrom: [] },
  { id: "c7", name: "คุณเกียรติศักดิ์ บุญมา", company: "", phone: "084-555-6677", email: "", segment: "ลูกค้าออนไลน์", tags: [], ids: [{ platform: "tiktok", userId: "tt-c7" }], mergedFrom: [] },
  { id: "c8", name: "คุณมยุรี สายทอง", company: "", phone: "087-444-1212", email: "", segment: "ลูกค้าออนไลน์", tags: [], ids: [{ platform: "tiktok_shop", userId: "tts-c8" }], mergedFrom: [] },
  { id: "c9", name: "Wichai S.", company: "", phone: "0812345671", email: "", segment: "ลูกค้าออนไลน์", tags: [], ids: [{ platform: "facebook", userId: "fb-c9" }], mergedFrom: [] },
  { id: "c10", name: "คุณภานุวัฒน์ คงดี", company: "บจก. เอ็นจิเนียริ่ง โปร", phone: "082-909-1010", email: "panuwat@engpro.example", segment: "ลูกค้า SME", tags: [], ids: [{ platform: "line", userId: "line-c10" }], mergedFrom: [] },
  { id: "c11", name: "คุณศิริพร ทองคำ", company: "", phone: "091-121-3434", email: "", segment: "ลูกค้าออนไลน์", tags: ["ซื้อซ้ำ"], ids: [{ platform: "shopee", userId: "shp-c11" }], mergedFrom: [] },
  { id: "c12", name: "คุณกมล รัตนวงศ์", company: "บจก. กรีนแพ็ค", phone: "088-787-8989", email: "kamol@greenpack.example", segment: "ลูกค้าองค์กร", tags: [], ids: [{ platform: "instagram", userId: "ig-c12" }], mergedFrom: [] },
];

export const contactOf = (id: string): Contact | undefined => CONTACTS.find((c) => c.id === id);

type Seed = [dir: "in" | "out" | "system", minutesAgo: number, text: string, by?: string];

function seedChat(id: string, channelId: string, contactId: string, agentId: string | null, status: ConversationStatus, priority: Priority, tags: string[], lines: Seed[], unread = 0): Conversation {
  const platform = CHANNELS.find((c) => c.id === channelId)!.platform;
  const messages: Message[] = lines.map(([dir, m, text, by]) => ({
    id: nextId("m"),
    dir,
    text,
    at: ago(m),
    by: dir === "out" ? (by ?? agentOf(agentId)?.name) : undefined,
    state: dir === "out" ? "ส่งแล้ว" : undefined,
  }));
  const firstOut = messages.find((m) => m.dir === "out");
  return { id, channelId, platform, contactId, agentId, status, priority, tags, messages, openedAt: messages[0].at, firstResponseAt: firstOut?.at ?? null, unread, humanAgentTag: false };
}

export const CONVERSATIONS: Conversation[] = [
  seedChat("v1", "ch-line", "c1", "a3", "เปิด", "สูง", ["ขอใบเสนอราคา"], [["in", 12, "สวัสดีครับ ต้องการสั่งถุงมือนิรภัยแบบเคลือบไนไตรล์ 500 คู่ ขอใบเสนอราคาได้ไหมครับ"]], 1),
  seedChat("v2", "ch-fb", "c3", "a3", "เปิด", "ปกติ", ["จัดส่ง"], [
    ["in", 60 * 31, "สอบถามครับ หมวกนิรภัยสีขาว 120 ใบ ส่งถึงระยองได้ภายในสัปดาห์หน้าไหมครับ"],
    ["out", 60 * 31 - 25, "ส่งได้ครับ รถของบริษัทเข้าระยองทุกวันพฤหัส ขอที่อยู่จัดส่งด้วยนะครับ"],
    ["in", 60 * 30, "นิคมอุตสาหกรรมอีสเทิร์นซีบอร์ด อาคาร C ครับ ขอใบกำกับภาษีเต็มรูปด้วย"],
  ]),
  seedChat("v3", "ch-shopee", "c4", null, "เปิด", "ด่วน", ["ติดตามพัสดุ"], [["in", 95, "สั่งรองเท้าเซฟตี้ไปเมื่อวาน ยังไม่ได้เลขพัสดุเลยค่ะ ต้องใช้วันจันทร์"]], 1),
  seedChat("v4", "ch-lazada", "c5", "a4", "รอลูกค้า", "ปกติ", [], [
    ["in", 180, "สว่านไร้สายรุ่นนี้มีแบตสำรองแถมไหมครับ"],
    ["out", 172, "มีแบตแถม 1 ก้อนครับ และรับประกัน 1 ปีเต็มครับ"],
  ]),
  seedChat("v5", "ch-ig", "c6", "a4", "เปิด", "ปกติ", ["ขอแคตตาล็อก"], [["in", 40, "รบกวนขอแคตตาล็อกอุปกรณ์เซฟตี้ทั้งหมดหน่อยค่ะ จะเอาไปเปิดหน้าร้าน"]], 2),
  seedChat("v6", "ch-tiktok", "c7", "a5", "เปิด", "ปกติ", [], [
    ["in", 60 * 47, "เห็นคลิปสายรัดพลาสติก มีขนาด 12 นิ้วไหมครับ"],
    ["out", 60 * 47 - 30, "มีครับ แพ็กละ 100 เส้น ราคา 89 บาทครับ"],
    ["in", 60 * 46, "เอา 10 แพ็กครับ ส่งเก็บเงินปลายทางได้ไหม"],
  ], 1),
  seedChat("v7", "ch-ttshop", "c8", "a5", "ปิดแล้ว", "ต่ำ", [], [
    ["in", 60 * 26, "ได้รับของแล้วนะคะ แพ็กมาดีมาก"],
    ["out", 60 * 26 - 8, "ขอบคุณมากครับ ฝากรีวิวให้ร้านด้วยนะครับ"],
  ]),
  seedChat("v8", "ch-fb", "c9", null, "เปิด", "ปกติ", [], [["in", 25, "ขอราคาส่งถุงมือไนไตรล์หน่อยครับ ซื้อประจำทาง LINE อยู่แล้ว"]], 1),
  seedChat("v9", "ch-line", "c10", "a3", "รอลูกค้า", "สูง", ["ขอใบเสนอราคา"], [
    ["in", 60 * 5, "ขอราคาน้ำมันหล่อลื่นอุตสาหกรรม ถัง 18 ลิตร 20 ถังครับ"],
    ["out", 60 * 5 - 95, "ส่งใบเสนอราคาเลขที่ QT-2612-0042 ให้ทางอีเมลแล้วครับ ยืนราคา 15 วัน"],
  ]),
  seedChat("v10", "ch-shopee", "c11", "a4", "เปิด", "ปกติ", [], [
    ["in", 75, "เทปพันเกลียวที่สั่งมาได้ 8 ม้วน แต่สั่ง 10 ม้วนค่ะ"],
  ], 1),
  seedChat("v11", "ch-line", "c2", "a3", "รอลูกค้า", "ปกติ", ["ตัวแทน"], [
    ["in", 60 * 20, "เดือนนี้มีโปรสำหรับตัวแทนไหมคะ"],
    ["out", 60 * 20 - 15, "มีค่ะ ซื้อครบ 30,000 บาทลดเพิ่ม 5% ถึงสิ้นเดือนค่ะ"],
  ]),
  seedChat("v12", "ch-ig", "c12", "a5", "เปิด", "สูง", [], [["in", 70, "บริษัทต้องการถุงมือกันบาดระดับ 5 จำนวน 2,000 คู่ ขอนัดคุยรายละเอียดได้ไหมคะ"]], 1),
];

export const conversationOf = (id: string): Conversation | undefined => CONVERSATIONS.find((c) => c.id === id);

export const ORDERS: Order[] = [
  { id: "SHP-26120418", platform: "shopee", contactId: "c4", status: "รอจัดส่ง", items: [{ sku: "SF-SH-42", name: "รองเท้าเซฟตี้หัวเหล็ก เบอร์ 42", qty: 1, price: 890 }], createdAt: ago(60 * 22) },
  { id: "SHP-26120301", platform: "shopee", contactId: "c11", status: "จัดส่งแล้ว", items: [{ sku: "TP-PTFE-12", name: "เทปพันเกลียว 12 มม.", qty: 10, price: 25 }], tracking: "TH0412335871", createdAt: ago(60 * 50) },
  { id: "LZD-88214503", platform: "lazada", contactId: "c5", status: "รอชำระ", items: [{ sku: "DR-18V", name: "สว่านไร้สาย 18V พร้อมแบต 2 ก้อน", qty: 1, price: 2590 }], createdAt: ago(200) },
  { id: "TTS-55120077", platform: "tiktok_shop", contactId: "c8", status: "สำเร็จ", items: [{ sku: "CT-12-100", name: "สายรัดพลาสติก 12 นิ้ว (100 เส้น)", qty: 3, price: 89 }], tracking: "KEX9921045", createdAt: ago(60 * 72) },
  { id: "SHP-26112876", platform: "shopee", contactId: "c11", status: "สำเร็จ", items: [{ sku: "GL-NIT-M", name: "ถุงมือไนไตรล์ ไซซ์ M (50 คู่)", qty: 2, price: 320 }], tracking: "TH0398112245", createdAt: ago(60 * 24 * 12) },
  { id: "LZD-88190012", platform: "lazada", contactId: "c5", status: "ยกเลิก", items: [{ sku: "HM-WH", name: "หมวกนิรภัย สีขาว", qty: 2, price: 159 }], createdAt: ago(60 * 24 * 9) },
];

export const ordersOf = (contactId: string) => ORDERS.filter((o) => o.contactId === contactId).sort((a, b) => b.createdAt - a.createdAt);
export const orderTotal = (o: Order) => o.items.reduce((n, i) => n + i.qty * i.price, 0);

export const QUICK_REPLIES: QuickReply[] = [
  { id: "q1", shortcut: "/greeting", title: "ทักทาย", category: "ทั่วไป", text: `สวัสดีค่ะ ${COMPANY.name} ยินดีให้บริการค่ะ สอบถามสินค้าตัวไหนได้เลยนะคะ` },
  { id: "q2", shortcut: "/quote", title: "ขอข้อมูลออกใบเสนอราคา", category: "งานขาย", text: "รบกวนแจ้งชื่อบริษัท เลขผู้เสียภาษี ที่อยู่ สินค้าและจำนวนที่ต้องการ เจ้าหน้าที่จะส่งใบเสนอราคาให้ภายในวันนี้ค่ะ" },
  { id: "q3", shortcut: "/tracking", title: "แจ้งเลขพัสดุ", category: "จัดส่ง", text: "จัดส่งแล้วค่ะ เลขพัสดุคือ [เลขพัสดุ] ติดตามได้ที่หน้าคำสั่งซื้อในแอปค่ะ" },
  { id: "q4", shortcut: "/invoice", title: "ขอใบกำกับภาษีเต็มรูป", category: "บัญชี", text: "ขอชื่อบริษัท เลขผู้เสียภาษี 13 หลัก สาขา และที่อยู่ตามภ.พ.20 เพื่อออกใบกำกับภาษีเต็มรูปค่ะ" },
  { id: "q5", shortcut: "/thanks", title: "ขอบคุณหลังปิดการขาย", category: "ทั่วไป", text: "ขอบคุณที่สั่งซื้อนะคะ หากมีปัญหาการใช้งาน ทักแชทนี้ได้ตลอดค่ะ" },
];

/** A message that is exactly a shortcut becomes the reply it stands for. */
export function expandShortcut(text: string): string | null {
  const t = text.trim();
  if (!t.startsWith("/")) return null;
  return QUICK_REPLIES.find((q) => q.shortcut === t)?.text ?? null;
}

export const RULES: Rule[] = [
  { id: "r1", name: "LINE ไปทีมขายองค์กร", platforms: ["line"], strategy: "ระบุคน", agentIds: ["a3"], active: true, cursor: 0 },
  { id: "r2", name: "Marketplace ไปคนที่งานน้อยที่สุดในทีมขายออนไลน์", platforms: ["shopee", "lazada", "tiktok_shop"], strategy: "คนที่งานน้อยที่สุด", agentIds: ["a4", "a5"], active: true, cursor: 0 },
  { id: "r3", name: "Facebook และ Instagram วนตามคิว", platforms: ["facebook", "instagram"], strategy: "วนตามคิว", agentIds: ["a3", "a4", "a5"], active: true, cursor: 0 },
  { id: "r4", name: "TikTok วนตามคิวทีมขายออนไลน์", platforms: ["tiktok"], strategy: "วนตามคิว", agentIds: ["a4", "a5"], active: true, cursor: 0 },
];

export const AUTOMATIONS: Automation[] = [
  { id: "w1", name: "ข้อความต้อนรับ", kind: "ต้อนรับ", text: "สวัสดีค่ะ ขอบคุณที่ติดต่อเรา เจ้าหน้าที่จะตอบกลับภายใน 1 ชั่วโมงในเวลาทำการค่ะ", active: true },
  { id: "w2", name: "ข้อความนอกเวลาทำการ", kind: "นอกเวลาทำการ", text: "ขณะนี้อยู่นอกเวลาทำการ (จันทร์–ศุกร์ 08:30–17:30) เจ้าหน้าที่จะติดต่อกลับในวันทำการถัดไปค่ะ", active: true },
  { id: "w3", name: "ตอบคำว่า ราคา", kind: "คำสำคัญ", keyword: "ราคา", text: "แจ้งชื่อสินค้าและจำนวนที่ต้องการได้เลยค่ะ เจ้าหน้าที่จะส่งราคาให้โดยเร็วค่ะ", active: false },
];

export const DEALS: Deal[] = [
  { id: "D-001", contactId: "c10", conversationId: "v9", title: "น้ำมันหล่อลื่นอุตสาหกรรม 20 ถัง", value: 64_000, stage: "เสนอราคา", by: "ธนวัฒน์ แสงทอง", at: ago(60 * 3) },
];

export const AUDIT: AuditEntry[] = [
  { id: "au-1", at: ago(60 * 26), actor: "อนุชา ทองดี", role: "เจ้าหน้าที่", action: "ปิดแชท", target: "แชท v7 · คุณมยุรี สายทอง", detail: "ลูกค้าได้รับของแล้ว" },
  { id: "au-2", at: ago(60 * 24), actor: "วรรณา มีสุข", role: "หัวหน้าทีม", action: "เปลี่ยนการตั้งค่า", target: "กฎ Facebook และ Instagram วนตามคิว", detail: "เพิ่มธนวัฒน์ แสงทอง เข้าคิว" },
  { id: "au-3", at: ago(60 * 5 - 95), actor: "ธนวัฒน์ แสงทอง", role: "เจ้าหน้าที่", action: "ตอบแชท", target: "แชท v9 · คุณภานุวัฒน์ คงดี", detail: "ส่งใบเสนอราคา QT-2612-0042" },
  { id: "au-4", at: ago(60 * 3), actor: "ธนวัฒน์ แสงทอง", role: "เจ้าหน้าที่", action: "สร้างดีล", target: "คุณภานุวัฒน์ คงดี", detail: "น้ำมันหล่อลื่นอุตสาหกรรม 20 ถัง · 64,000 บาท" },
];

/* ------------------------------------------------------------- the rules */

const lastInboundAt = (c: Conversation): number => {
  for (let i = c.messages.length - 1; i >= 0; i--) if (c.messages[i].dir === "in") return c.messages[i].at;
  return c.openedAt;
};

export type Window = { open: boolean; closesAt: number | null; maxChars: number; rule: string; reason?: string };

/** Whether the business may still answer on this platform, until when, and how long an answer may be. */
export function windowOf(c: Conversation, now = Date.now()): Window {
  const w = WINDOW[c.platform];
  const hours = c.platform === "facebook" && c.humanAgentTag ? 7 * 24 : w.hours;
  if (hours === null) return { open: true, closesAt: null, maxChars: w.maxChars, rule: w.rule };
  const closesAt = lastInboundAt(c) + hours * H;
  const open = now < closesAt;
  const label = hours >= 48 && hours % 24 === 0 ? `${hours / 24} วัน` : `${hours} ชม.`;
  return {
    open,
    closesAt,
    maxChars: w.maxChars,
    rule: w.rule,
    reason: open ? undefined : `เกินเวลาตอบ ${label} ของ ${PLATFORMS[c.platform].name} แล้ว ตอบได้อีกเมื่อลูกค้าทักเข้ามาใหม่`,
  };
}

/** "45 นาที", "1 ชม. 15 นาที", "3 ชม." */
export function duration(ms: number): string {
  const m = Math.max(0, Math.round(ms / MIN));
  if (m < 60) return `${m} นาที`;
  const h = Math.floor(m / 60);
  return m % 60 ? `${h} ชม. ${m % 60} นาที` : `${h} ชม.`;
}

/** The customer's oldest message no person has answered yet, or null. */
export function waitingSince(c: Conversation): number | null {
  let since: number | null = null;
  for (const m of c.messages) {
    if (m.dir === "in") since ??= m.at;
    else if (m.dir === "out" && !m.auto && !m.note) since = null;
  }
  return since;
}

export type Sla = { state: "รอตอบ" | "เกินเวลา" | "ตอบแล้ว" | "ตอบช้า"; text: string; tone: "ok" | "warn" | "bad" | "idle" };

/** The first-response clock: counting down, over, or how fast the first answer came. */
export function slaOf(c: Conversation, now = Date.now()): Sla {
  const limit = SETTINGS.firstResponseMinutes * MIN;
  const since = waitingSince(c);
  if (since !== null && c.status !== "ปิดแล้ว") {
    const waited = now - since;
    if (waited <= limit) return { state: "รอตอบ", text: `เหลือ ${duration(limit - waited)}`, tone: limit - waited <= 15 * MIN ? "warn" : "idle" };
    return { state: "เกินเวลา", text: `เกิน ${duration(waited - limit)}`, tone: "bad" };
  }
  if (c.firstResponseAt === null) return { state: "ตอบแล้ว", text: "ไม่มีข้อความรอตอบ", tone: "idle" };
  const took = c.firstResponseAt - c.openedAt;
  return took <= limit ? { state: "ตอบแล้ว", text: `ตอบใน ${duration(took)}`, tone: "ok" } : { state: "ตอบช้า", text: `ตอบช้า ${duration(took)}`, tone: "warn" };
}

/* ------------------------------------------------------------ the trail */

function log(who: Agent | "ระบบ", action: AuditAction, target: string, detail: string, at = Date.now()) {
  AUDIT.push({
    id: nextId("au"),
    at,
    actor: who === "ระบบ" ? "ระบบอัตโนมัติ" : who.name,
    role: who === "ระบบ" ? "ระบบ" : who.role,
    action,
    target,
    detail,
  });
}

const chatLabel = (c: Conversation) => `แชท ${c.id} · ${contactOf(c.contactId)?.name ?? "ลูกค้า"}`;

function chat(id: string): Conversation {
  const c = conversationOf(id);
  if (!c) throw new Error("ไม่พบแชทนี้");
  return c;
}

/* --------------------------------------------------------------- actions */

/**
 * A person answers. Refused outside the platform's window, over its length,
 * or for someone who may only look. On the real LINE OA the message starts as
 * "กำลังส่ง" and line.ts settles it.
 */
export function reply(conversationId: string, text: string, agentId: string, now = Date.now()): Message {
  const who = actor(agentId, "ตอบ");
  const c = chat(conversationId);
  const body = text.trim();
  if (!body) throw new Error("พิมพ์ข้อความก่อนส่ง");
  const w = windowOf(c, now);
  if (!w.open) throw new Error(w.reason);
  if (body.length > w.maxChars) throw new Error(`${PLATFORMS[c.platform].name} รับข้อความได้ไม่เกิน ${w.maxChars.toLocaleString("th-TH")} ตัวอักษร`);
  return commit(() => {
    const m: Message = { id: nextId("m"), dir: "out", text: body, at: now, by: who.name, state: c.real ? "กำลังส่ง" : "ส่งแล้ว" };
    c.messages.push(m);
    c.firstResponseAt ??= now;
    c.unread = 0;
    if (c.status === "เปิด") c.status = "รอลูกค้า";
    log(who, "ตอบแชท", chatLabel(c), body.length > 60 ? `${body.slice(0, 60)}…` : body, now);
    return m;
  });
}

/** Opening a chat reads it: the unread count goes. Not an action anyone needs a record of. */
export function markRead(conversationId: string) {
  const c = conversationOf(conversationId);
  if (!c || c.unread === 0) return;
  commit(() => {
    c.unread = 0;
  });
}

/** A note only staff see. It does not answer the customer. */
export function addNote(conversationId: string, text: string, agentId: string, now = Date.now()) {
  const who = actor(agentId, "ดูแลแชท");
  const c = chat(conversationId);
  const body = text.trim();
  if (!body) throw new Error("พิมพ์บันทึกก่อน");
  commit(() => {
    c.messages.push({ id: nextId("m"), dir: "out", text: body, at: now, by: who.name, note: true });
    log(who, "บันทึกภายใน", chatLabel(c), body.slice(0, 60), now);
  });
}

export function assign(conversationId: string, toAgentId: string | null, agentId: string) {
  const who = actor(agentId, "ดูแลแชท");
  const c = chat(conversationId);
  commit(() => {
    c.agentId = toAgentId;
    log(who, "มอบหมายแชท", chatLabel(c), toAgentId ? `ให้ ${agentOf(toAgentId)?.name}` : "ยกเลิกผู้รับผิดชอบ");
  });
}

export function setStatus(conversationId: string, status: ConversationStatus, agentId: string) {
  const who = actor(agentId, "ดูแลแชท");
  const c = chat(conversationId);
  commit(() => {
    const from = c.status;
    c.status = status;
    if (status === "ปิดแล้ว") c.unread = 0;
    log(who, status === "ปิดแล้ว" ? "ปิดแชท" : "เปลี่ยนสถานะแชท", chatLabel(c), `${from} → ${status}`);
  });
}

export function setPriority(conversationId: string, priority: Priority, agentId: string) {
  const who = actor(agentId, "ดูแลแชท");
  const c = chat(conversationId);
  commit(() => {
    const from = c.priority;
    c.priority = priority;
    log(who, "เปลี่ยนความสำคัญ", chatLabel(c), `${from} → ${priority}`);
  });
}

export function toggleTag(conversationId: string, tag: string, agentId: string) {
  const who = actor(agentId, "ดูแลแชท");
  const c = chat(conversationId);
  const t = tag.trim();
  if (!t) return;
  commit(() => {
    const on = !c.tags.includes(t);
    c.tags = on ? [...c.tags, t] : c.tags.filter((x) => x !== t);
    log(who, "ติดแท็ก", chatLabel(c), on ? `เพิ่ม "${t}"` : `เอา "${t}" ออก`);
  });
}

/** Facebook's HUMAN_AGENT tag: a person may answer up to 7 days after the customer's last message. */
export function setHumanAgent(conversationId: string, on: boolean, agentId: string) {
  const who = actor(agentId, "ดูแลแชท");
  const c = chat(conversationId);
  if (c.platform !== "facebook") throw new Error("แท็ก HUMAN_AGENT ใช้ได้กับ Facebook เท่านั้น");
  commit(() => {
    c.humanAgentTag = on;
    log(who, "ขยายเวลาตอบ", chatLabel(c), on ? "เปิดแท็ก HUMAN_AGENT (ตอบได้ 7 วัน)" : "ปิดแท็ก HUMAN_AGENT");
  });
}

function routeOf(platform: Platform): Rule | undefined {
  return RULES.find((r) => r.active && r.platforms.includes(platform) && r.agentIds.length > 0);
}

const openLoad = (agentId: string) => CONVERSATIONS.filter((c) => c.agentId === agentId && c.status !== "ปิดแล้ว").length;

/** Who a new chat goes to under the platform's rule, or nobody when no rule is on. */
function pickAgent(platform: Platform): string | null {
  const rule = routeOf(platform);
  if (!rule) return null;
  if (rule.strategy === "ระบุคน") return rule.agentIds[0];
  if (rule.strategy === "คนที่งานน้อยที่สุด") return [...rule.agentIds].sort((a, b) => openLoad(a) - openLoad(b))[0];
  const id = rule.agentIds[rule.cursor % rule.agentIds.length];
  rule.cursor += 1;
  return id;
}

function automaticReplies(c: Conversation, text: string, isNew: boolean, at: number) {
  if (c.real) return; // the OA answers its own greeting on LINE; a demo repeating it would only show here
  const say = (a: Automation) => c.messages.push({ id: nextId("m"), dir: "out", text: a.text, at: at + 1000, by: "ระบบอัตโนมัติ", auto: true, state: "ส่งแล้ว" });
  const on = (kind: Automation["kind"]) => AUTOMATIONS.filter((a) => a.active && a.kind === kind);
  if (!inBusinessHours(at)) on("นอกเวลาทำการ").slice(0, 1).forEach(say);
  else if (isNew) on("ต้อนรับ").slice(0, 1).forEach(say);
  for (const a of on("คำสำคัญ")) if (a.keyword && text.includes(a.keyword)) say(a);
}

/**
 * A customer writes. Into their open chat on that channel, or a new one routed
 * by the rules and greeted by the automations.
 */
export function receive(contactId: string, channelId: string, text: string, at = Date.now()): Conversation {
  const channel = CHANNELS.find((c) => c.id === channelId);
  if (!channel) throw new Error("ไม่พบช่องทางนี้");
  return commit(() => {
    let c = CONVERSATIONS.find((x) => x.contactId === contactId && x.channelId === channelId && x.status !== "ปิดแล้ว");
    const isNew = !c;
    if (!c) {
      c = { id: nextId("v"), channelId, platform: channel.platform, contactId, agentId: pickAgent(channel.platform), status: "เปิด", priority: "ปกติ", tags: [], messages: [], openedAt: at, firstResponseAt: null, unread: 0, humanAgentTag: false };
      CONVERSATIONS.push(c);
    }
    c.messages.push({ id: nextId("m"), dir: "in", text, at });
    c.unread += 1;
    if (c.status === "รอลูกค้า") c.status = "เปิด";
    automaticReplies(c, text, isNew, at);
    return c;
  });
}

const SIMULATED = [
  "สนใจถุงมือกันบาด ขอราคาส่งหน่อยค่ะ",
  "สั่งไปสองวันแล้ว ของยังไม่ถึงเลยครับ",
  "มีรองเท้าเซฟตี้เบอร์ 45 ไหมครับ",
  "ขอใบกำกับภาษีเต็มรูปของออเดอร์เมื่อวานค่ะ",
  "หมวกนิรภัยมีสีเหลืองไหมครับ ต้องการ 50 ใบ",
];

/** "จำลองข้อความเข้า": a customer on a simulated channel writes now. */
export function simulateInbound(agentId: string, now = Date.now()): Conversation {
  const who = actor(agentId, "ดูแลแชท");
  const pool = CONTACTS.filter((p) => !p.real && p.ids.some((i) => CHANNELS.some((ch) => ch.platform === i.platform && ch.enabled && !ch.real)));
  const person = pool[Math.floor(Math.random() * pool.length)];
  const id = person.ids.find((i) => CHANNELS.some((ch) => ch.platform === i.platform && ch.enabled && !ch.real))!;
  const channel = CHANNELS.find((ch) => ch.platform === id.platform && ch.enabled && !ch.real)!;
  const c = receive(person.id, channel.id, SIMULATED[Math.floor(Math.random() * SIMULATED.length)], now);
  commit(() => log(who, "จำลองข้อความเข้า", chatLabel(c), `${PLATFORMS[channel.platform].name} · ${person.name}`, now));
  return c;
}

/* ------------------------------------------------------------- contacts */

const digits = (s: string) => s.replace(/\D/g, "");

/** Other contacts that look like the same customer: the same phone or the same e-mail. */
export function duplicatesOf(contactId: string): Contact[] {
  const me = contactOf(contactId);
  if (!me) return [];
  const phone = digits(me.phone);
  const email = me.email.trim().toLowerCase();
  return CONTACTS.filter((o) => o.id !== me.id && ((phone.length >= 9 && digits(o.phone) === phone) || (email !== "" && o.email.trim().toLowerCase() === email)));
}

/** Of two records of one customer, whether `a` says more (company, e-mail, phone, tags, channels) and should be the one kept. */
export function fuller(a: Contact, b: Contact): boolean {
  const score = (c: Contact) => (c.company ? 2 : 0) + (c.email ? 2 : 0) + (c.phone ? 1 : 0) + c.tags.length + c.ids.length;
  return score(a) >= score(b);
}

/** One customer across channels: `drop`'s ids and chats move to `keep`; the merge can be undone. */
export function mergeContacts(keepId: string, dropId: string, agentId: string) {
  const who = actor(agentId, "ดูแลแชท");
  const keep = contactOf(keepId);
  const drop = contactOf(dropId);
  if (!keep || !drop || keep === drop) throw new Error("เลือกรายชื่อสองรายการที่ต่างกัน");
  commit(() => {
    keep.mergedFrom.push({ ...drop, ids: [...drop.ids], tags: [...drop.tags], mergedFrom: [...drop.mergedFrom] });
    keep.ids = [...keep.ids, ...drop.ids];
    keep.tags = [...new Set([...keep.tags, ...drop.tags])];
    keep.phone ||= drop.phone;
    keep.email ||= drop.email;
    for (const c of CONVERSATIONS) if (c.contactId === drop.id) c.contactId = keep.id;
    for (const o of ORDERS) if (o.contactId === drop.id) o.contactId = keep.id;
    CONTACTS.splice(CONTACTS.indexOf(drop), 1);
    log(who, "รวมรายชื่อลูกค้า", keep.name, `รวม ${drop.name} (${drop.ids.map((i) => PLATFORMS[i.platform].name).join(", ")})`);
  });
}

/** Undo the most recent merge into this contact: the other contact, its ids and its chats come back. */
export function unmergeContact(contactId: string, agentId: string) {
  const who = actor(agentId, "ดูแลแชท");
  const keep = contactOf(contactId);
  const back = keep?.mergedFrom.at(-1);
  if (!keep || !back) throw new Error("รายชื่อนี้ไม่ได้รวมจากรายชื่ออื่น");
  commit(() => {
    keep.mergedFrom.pop();
    const theirs = new Set(back.ids.map((i) => `${i.platform}:${i.userId}`));
    keep.ids = keep.ids.filter((i) => !theirs.has(`${i.platform}:${i.userId}`));
    CONTACTS.push(back);
    for (const c of CONVERSATIONS) {
      if (c.contactId === keep.id && back.ids.some((i) => i.platform === c.platform && (c.lineUserId === undefined || c.lineUserId === i.userId))) {
        if (!keep.ids.some((i) => i.platform === c.platform)) c.contactId = back.id;
      }
    }
    log(who, "แยกรายชื่อลูกค้า", keep.name, `แยก ${back.name} กลับเป็นรายชื่อเดิม`);
  });
}

export function createDeal(input: { conversationId: string; title: string; value: number; stage: DealStage }, agentId: string): Deal {
  const who = actor(agentId, "ดูแลแชท");
  const c = chat(input.conversationId);
  const title = input.title.trim();
  if (!title) throw new Error("ตั้งชื่อดีลก่อน");
  if (!(input.value > 0)) throw new Error("มูลค่าดีลต้องมากกว่า 0");
  return commit(() => {
    const d: Deal = { id: `D-${String(DEALS.length + 1).padStart(3, "0")}`, contactId: c.contactId, conversationId: c.id, title, value: input.value, stage: input.stage, by: who.name, at: Date.now() };
    DEALS.push(d);
    log(who, "สร้างดีล", contactOf(c.contactId)?.name ?? c.id, `${title} · ${input.value.toLocaleString("th-TH")} บาท`);
    return d;
  });
}

/* ------------------------------------------------------------- settings */

export function setRuleActive(ruleId: string, on: boolean, agentId: string) {
  const who = actor(agentId, "ตั้งค่า");
  const r = RULES.find((x) => x.id === ruleId);
  if (!r) throw new Error("ไม่พบกฎนี้");
  commit(() => {
    r.active = on;
    log(who, "เปลี่ยนการตั้งค่า", `กฎ ${r.name}`, on ? "เปิดใช้" : "ปิดใช้");
  });
}

export function saveRule(rule: Omit<Rule, "cursor">, agentId: string) {
  const who = actor(agentId, "ตั้งค่า");
  if (!rule.name.trim()) throw new Error("ตั้งชื่อกฎก่อน");
  if (rule.platforms.length === 0) throw new Error("เลือกอย่างน้อยหนึ่งช่องทาง");
  if (rule.agentIds.length === 0) throw new Error("เลือกเจ้าหน้าที่อย่างน้อยหนึ่งคน");
  commit(() => {
    const at = RULES.findIndex((r) => r.id === rule.id);
    if (at >= 0) RULES[at] = { ...rule, cursor: RULES[at].cursor };
    else RULES.push({ ...rule, id: nextId("r"), cursor: 0 });
    log(who, "เปลี่ยนการตั้งค่า", `กฎ ${rule.name}`, `${rule.strategy} · ${rule.platforms.map((p) => PLATFORMS[p].name).join(", ")}`);
  });
}

export function setAutomationActive(id: string, on: boolean, agentId: string) {
  const who = actor(agentId, "ตั้งค่า");
  const a = AUTOMATIONS.find((x) => x.id === id);
  if (!a) throw new Error("ไม่พบข้อความอัตโนมัตินี้");
  commit(() => {
    a.active = on;
    log(who, "เปลี่ยนการตั้งค่า", a.name, on ? "เปิดใช้" : "ปิดใช้");
  });
}

export function saveAutomationText(id: string, text: string, agentId: string) {
  const who = actor(agentId, "ตั้งค่า");
  const a = AUTOMATIONS.find((x) => x.id === id);
  if (!a) throw new Error("ไม่พบข้อความอัตโนมัตินี้");
  if (!text.trim()) throw new Error("ข้อความว่างไม่ได้");
  commit(() => {
    a.text = text.trim();
    log(who, "เปลี่ยนการตั้งค่า", a.name, "แก้ข้อความ");
  });
}

export function setChannelEnabled(channelId: string, on: boolean, agentId: string) {
  const who = actor(agentId, "ช่องทาง");
  const ch = CHANNELS.find((c) => c.id === channelId);
  if (!ch) throw new Error("ไม่พบช่องทางนี้");
  commit(() => {
    ch.enabled = on;
    log(who, "เปลี่ยนการตั้งค่า", ch.account, on ? "เปิดช่องทาง" : "ปิดช่องทาง");
  });
}

export function setServiceHours(input: { start: string; end: string; firstResponseMinutes: number }, agentId: string) {
  const who = actor(agentId, "ตั้งค่า");
  if (!/^\d{2}:\d{2}$/.test(input.start) || !/^\d{2}:\d{2}$/.test(input.end) || minutesOf(input.start) >= minutesOf(input.end)) {
    throw new Error("เวลาเริ่มต้องก่อนเวลาเลิก");
  }
  if (!(input.firstResponseMinutes >= 5 && input.firstResponseMinutes <= 24 * 60)) throw new Error("เวลาตอบครั้งแรกต้องอยู่ระหว่าง 5 นาทีถึง 24 ชั่วโมง");
  commit(() => {
    SETTINGS.businessStart = input.start;
    SETTINGS.businessEnd = input.end;
    SETTINGS.firstResponseMinutes = Math.round(input.firstResponseMinutes);
    log(who, "เปลี่ยนการตั้งค่า", "เวลาทำการและ SLA", `${input.start}–${input.end} · ตอบครั้งแรกภายใน ${Math.round(input.firstResponseMinutes)} นาที`);
  });
}

export function saveQuickReply(q: QuickReply, agentId: string) {
  const who = actor(agentId, "ตั้งค่า");
  const shortcut = q.shortcut.trim();
  if (!/^\/[a-z0-9-]{2,30}$/.test(shortcut)) throw new Error("คีย์ลัดขึ้นต้นด้วย / ตามด้วยอักษรอังกฤษตัวเล็ก ตัวเลข หรือ - (เช่น /greeting)");
  if (QUICK_REPLIES.some((x) => x.shortcut === shortcut && x.id !== q.id)) throw new Error(`มีคีย์ลัด ${shortcut} อยู่แล้ว`);
  if (!q.title.trim() || !q.text.trim()) throw new Error("ใส่ชื่อและข้อความให้ครบ");
  commit(() => {
    const at = QUICK_REPLIES.findIndex((x) => x.id === q.id);
    const next = { ...q, shortcut, title: q.title.trim(), text: q.text.trim() };
    if (at >= 0) QUICK_REPLIES[at] = next;
    else QUICK_REPLIES.push({ ...next, id: nextId("q") });
    log(who, "เปลี่ยนการตั้งค่า", `ข้อความตอบด่วน ${shortcut}`, at >= 0 ? "แก้ไข" : "เพิ่มใหม่");
  });
}

export function removeQuickReply(id: string, agentId: string) {
  const who = actor(agentId, "ตั้งค่า");
  const at = QUICK_REPLIES.findIndex((x) => x.id === id);
  if (at < 0) return;
  commit(() => {
    const [q] = QUICK_REPLIES.splice(at, 1);
    log(who, "เปลี่ยนการตั้งค่า", `ข้อความตอบด่วน ${q.shortcut}`, "ลบ");
  });
}

/* ------------------------------------------------------------ real LINE */

/** The connected OA as a channel of its own, next to the simulated LINE one. */
export function connectRealLine(oa: { name: string; basicId: string }): Channel {
  const existing = CHANNELS.find((c) => c.real);
  if (existing) return existing;
  const ch: Channel = { id: "ch-line-real", platform: "line", account: `${oa.name}${oa.basicId ? ` (${oa.basicId})` : ""}`, enabled: true, state: "เชื่อมต่อแล้ว", real: true };
  commit(() => CHANNELS.unshift(ch));
  return ch;
}

export type LineEvent = { id: number; direction: "in" | "out"; kind: "message" | "follow" | "unfollow"; userId: string; text: string; at: string };
export type LinePerson = { userId: string; name: string; picture: string | null };

const absorbed = new Set<number>();

/**
 * Real LINE events from FITT Builder into the inbox: each person becomes a
 * contact and one chat, each event lands once. A reply this demo sent is
 * matched to the message already shown instead of shown twice. Returns how
 * many new customer messages came in.
 */
export function absorbLine(events: LineEvent[], people: LinePerson[], now = Date.now(), oa = { name: "LINE OA", basicId: "" }): number {
  const fresh = events.filter((e) => !absorbed.has(e.id));
  if (fresh.length === 0) return 0;
  const channel = connectRealLine(oa);
  return commit(() => {
    let incoming = 0;
    for (const e of fresh) {
      absorbed.add(e.id);
      const person = people.find((p) => p.userId === e.userId);
      let contact = CONTACTS.find((p) => p.ids.some((i) => i.platform === "line" && i.userId === e.userId));
      if (!contact) {
        contact = { id: nextId("c"), name: person?.name ?? "ผู้ใช้ LINE", company: "", phone: "", email: "", segment: "ลูกค้าออนไลน์", tags: ["LINE จริง"], ids: [{ platform: "line", userId: e.userId }], mergedFrom: [], real: true, picture: person?.picture ?? null };
        CONTACTS.push(contact);
      } else if (person && contact.name === "ผู้ใช้ LINE") {
        contact.name = person.name;
        contact.picture = person.picture;
      }
      let c = CONVERSATIONS.find((x) => x.real && x.lineUserId === e.userId);
      const at = Date.parse(e.at) || now;
      if (!c) {
        c = { id: nextId("v"), channelId: channel.id, platform: "line", contactId: contact.id, agentId: pickAgent("line"), status: "เปิด", priority: "ปกติ", tags: [], messages: [], openedAt: at, firstResponseAt: null, unread: 0, humanAgentTag: false, real: true, lineUserId: e.userId };
        CONVERSATIONS.push(c);
      }
      if (e.kind === "follow") {
        c.messages.push({ id: nextId("m"), dir: "system", text: "เพิ่ม OA เป็นเพื่อน", at, lineEventId: e.id });
      } else if (e.kind === "unfollow") {
        c.messages.push({ id: nextId("m"), dir: "system", text: "บล็อกหรือเลิกเป็นเพื่อนกับ OA", at, lineEventId: e.id });
      } else if (e.direction === "in") {
        c.messages.push({ id: nextId("m"), dir: "in", text: e.text, at, lineEventId: e.id });
        c.unread += 1;
        if (c.status !== "เปิด") c.status = "เปิด";
        incoming += 1;
      } else {
        const pending = c.messages.find((m) => m.dir === "out" && m.state === "กำลังส่ง" && m.text === e.text);
        if (pending) {
          pending.state = "ส่งแล้ว";
          pending.lineEventId = e.id;
        } else {
          c.messages.push({ id: nextId("m"), dir: "out", text: e.text, at, by: "LINE OA", state: "ส่งแล้ว", lineEventId: e.id });
          c.firstResponseAt ??= at;
        }
      }
    }
    return incoming;
  });
}

/** Settle a reply sent to the real LINE OA: sent (with FITT Builder's event id) or failed with LINE's reason. */
export function settleLineReply(conversationId: string, messageId: string, result: { eventId: number } | { failure: string }) {
  const c = chat(conversationId);
  const m = c.messages.find((x) => x.id === messageId);
  if (!m) return;
  commit(() => {
    if ("eventId" in result) {
      m.state = "ส่งแล้ว";
      m.lineEventId = result.eventId;
      absorbed.add(result.eventId);
    } else {
      m.state = "ส่งไม่สำเร็จ";
      m.failure = result.failure;
    }
  });
}
