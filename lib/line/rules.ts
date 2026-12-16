import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * What FITT Builder does when it stands between a LINE Official Account and a
 * demo (spec docs/superpowers/specs/2026-12-16-omnichannel-line-design.md).
 * Pure: no network, no database — the routes bring those.
 */

/** One thing a person did with the OA that the inbox shows. */
export type InboundEvent = {
  /** LINE's webhookEventId — the same event redelivered keeps it. */
  eventId: string;
  kind: "message" | "follow" | "unfollow";
  /** The person's LINE user id (always a person: group and room events are dropped). */
  userId: string;
  /** The message text, a Thai label for anything that is not text, "" for follow/unfollow. */
  text: string;
  /** Usable once, within a minute of the webhook (LINE). Null when the event has none. */
  replyToken: string | null;
  /** When it happened, in ms (LINE's timestamp, not when it reached us). */
  at: number;
};

/** What a project's demo needs to reach its OA through FITT Builder. */
export type LineLink = { api: string; key: string; name: string; basicId: string };

/**
 * LINE signs every webhook: base64 HMAC-SHA256 of the raw body, keyed with the
 * channel secret, in `x-line-signature`. Anything that does not match — a
 * missing header, another secret, a body changed by one byte — is not LINE.
 */
export function verifySignature(rawBody: string | Uint8Array, signature: string | null, secret: string): boolean {
  if (!signature) return false;
  const expected = createHmac("sha256", secret).update(rawBody).digest();
  const given = Buffer.from(signature, "base64");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

const LABELS: Record<string, string> = {
  image: "[รูปภาพ]",
  sticker: "[สติกเกอร์]",
  video: "[วิดีโอ]",
  audio: "[ข้อความเสียง]",
  file: "[ไฟล์]",
  location: "[ตำแหน่งที่ตั้ง]",
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === "string" ? v : "");

/**
 * The events of a webhook body that become chat: a person's message, follow
 * and unfollow. Groups, rooms and every other event type are left out, and so
 * is anything without LINE's event id (it could not be told apart from a
 * redelivery). LINE's own check request has no events and gives nothing.
 */
export function eventsOf(body: unknown): InboundEvent[] {
  if (!isRecord(body) || !Array.isArray(body.events)) return [];
  const out: InboundEvent[] = [];
  for (const e of body.events) {
    if (!isRecord(e) || !isRecord(e.source)) continue;
    const eventId = str(e.webhookEventId);
    const userId = str(e.source.userId);
    if (!eventId || e.source.type !== "user" || !userId) continue;
    const at = typeof e.timestamp === "number" ? e.timestamp : 0;
    const replyToken = str(e.replyToken) || null;
    if (e.type === "message" && isRecord(e.message)) {
      const type = str(e.message.type);
      const text = type === "text" ? str(e.message.text) : (LABELS[type] ?? "[ข้อความ]");
      out.push({ eventId, kind: "message", userId, text, replyToken, at });
    } else if (e.type === "follow") {
      out.push({ eventId, kind: "follow", userId, text: "", replyToken, at });
    } else if (e.type === "unfollow") {
      out.push({ eventId, kind: "unfollow", userId, text: "", replyToken: null, at });
    }
  }
  return out;
}

/** LINE allows a reply token once, within one minute; 55 s leaves room for the request itself. */
export const REPLY_WINDOW_MS = 55_000;

/**
 * Answer with the person's reply token while it is fresh and unused, otherwise
 * push. `lastInbound` is that person's latest message on the channel.
 */
export function sendWay(
  lastInbound: { replyToken: string | null; receivedAt: number; replyUsedAt: number | null } | null,
  now: number
): "reply" | "push" {
  if (!lastInbound?.replyToken || lastInbound.replyUsedAt !== null) return "push";
  return now - lastInbound.receivedAt < REPLY_WINDOW_MS ? "reply" : "push";
}

/** The key a demo shows FITT Builder: 32 random bytes. Only its hash is stored. */
export const newDemoKey = (): string => randomBytes(32).toString("base64url");

export const keyHash = (key: string): string => createHash("sha256").update(key, "utf8").digest("hex");

/** Where a project made from the chat module keeps its link to LINE. */
export const LINE_LINK_PATH = "src/modules/ch/line-link.ts";

/**
 * The project's `src/modules/ch/line-link.ts`. With no link it is exactly the
 * file the module ships (a test holds the two together), so disconnecting puts
 * the project back as it was made. Every value goes in through JSON.stringify.
 */
export function lineLinkSource(link: LineLink | null): string {
  const value =
    link === null
      ? "null"
      : `{\n  api: ${JSON.stringify(link.api)},\n  key: ${JSON.stringify(link.key)},\n  name: ${JSON.stringify(link.name)},\n  basicId: ${JSON.stringify(link.basicId)},\n}`;
  return `// การเชื่อม LINE OA ของโปรเจกต์นี้ — FITT Builder เขียนไฟล์นี้เมื่อกด "เชื่อม LINE" ในสตูดิโอ อย่าแก้เอง
// null = ยังไม่ได้เชื่อม: ช่อง LINE ในกล่องข้อความใช้ข้อมูลตัวอย่างเหมือนช่องทางอื่น
// กุญแจในไฟล์นี้ให้เดโมอ่านและตอบแชทของ OA นี้ผ่าน FITT Builder ได้ ใครเปิดเดโมนี้ได้ก็ใช้ได้ จึงควรเชื่อม OA ที่ใช้สำหรับเดโม

export type LineLink = {
  /** ที่อยู่ของ OA นี้บน FITT Builder */
  api: string;
  /** กุญแจของเดโม (FITT Builder เก็บไว้แค่ค่าแฮช) */
  key: string;
  /** ชื่อ LINE OA */
  name: string;
  /** LINE ID ของ OA เช่น @abc1234 */
  basicId: string;
};

export const LINE_LINK: LineLink | null = ${value};
`;
}
