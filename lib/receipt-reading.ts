import type { ExtraField, Reading, ReadingItem } from "@/demo/modules/ex/reader";

/**
 * Reading a receipt with the AI document service — the rules, apart from the
 * network and the database so they can be tested alone.
 *
 * The service answers in baht with decimals and leaves out what it could not
 * read; a claim is kept in satang and must say what the person has to check.
 * Everything that turns one into the other lives here.
 */

/** Readings one person may ask for in a Bangkok day. */
export const USER_DAILY_CAP = 20;
/** Readings everyone together may ask for in a Bangkok day — the service's quota is shared. */
export const ALL_DAILY_CAP = 300;

const satang = (baht: number) => Math.round(baht * 100);

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");

const record = (v: unknown): Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};

function itemOf(raw: unknown): ReadingItem {
  const it = record(raw);
  const qty = num(it.quantity) ?? 1;
  const unit = num(it.unit_price);
  const line = num(it.line_total);
  const amountSatang = line !== null ? satang(line) : unit !== null ? satang(unit * qty) : 0;
  const unitSatang = unit !== null ? satang(unit) : qty > 0 ? Math.round(amountSatang / qty) : 0;
  return { name: text(it.name), qty, unitSatang, amountSatang };
}

function extraOf(raw: unknown): ExtraField {
  const f = record(raw);
  return { section: text(f.section), label: text(f.label), value: text(f.value) };
}

/**
 * Fields the service reads off the paper besides the ones a claim is built from,
 * shown as extra details. Seen in the service's real answers (2026-12-09).
 */
const READ_FIELDS: { key: string; label: string; money?: boolean }[] = [
  { key: "document_title", label: "ชื่อเอกสาร" },
  { key: "receipt_time", label: "เวลา" },
  { key: "subtotal", label: "ยอดก่อนภาษี", money: true },
  { key: "tax_amount", label: "ภาษี", money: true },
  { key: "payment_method", label: "ชำระโดย" },
];

function readFields(data: Record<string, unknown>): ExtraField[] {
  return READ_FIELDS.flatMap(({ key, label, money }) => {
    const v = data[key];
    if (money) {
      const n = num(v);
      return n === null ? [] : [{ section: "", label, value: n.toFixed(2) }];
    }
    const t = text(v);
    return t ? [{ section: "", label, value: t }] : [];
  });
}

/** The service's answer (`{ request_id, data: {...} }`) as the reading a claim is filled from. */
export function toReading(body: unknown): Reading {
  const top = record(body);
  const data = record(top.data);
  const total = num(data.total_paid);
  const items = Array.isArray(data.items) ? data.items.map(itemOf) : [];
  const extra = [...(Array.isArray(data.additional_fields) ? data.additional_fields.map(extraOf) : []), ...readFields(data)];
  const reading: Reading = {
    origin: "AI",
    merchant: text(data.merchant_name),
    receiptNo: text(data.receipt_number),
    date: text(data.receipt_date),
    totalSatang: total === null ? 0 : satang(total),
    items,
    extra,
    needsReview: [],
    requestId: text(top.request_id) || undefined,
  };
  if (!reading.merchant) reading.needsReview.push("merchant");
  if (!reading.date) reading.needsReview.push("date");
  if (total === null) reading.needsReview.push("total");
  else if (items.reduce((sum, it) => sum + it.amountSatang, 0) !== reading.totalSatang) reading.needsReview.push("รายการ");
  return reading;
}

/** Hex SHA-256 of the bytes: the same file is the same request, however often it is sent. */
export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

const BANGKOK_OFFSET_MS = 7 * 60 * 60 * 1000;

/** Midnight in Bangkok (UTC+7, no daylight saving) at or before `now`, as an instant. */
export function bangkokDayStart(now: Date): Date {
  const local = now.getTime() + BANGKOK_OFFSET_MS;
  const day = local - (((local % 86_400_000) + 86_400_000) % 86_400_000);
  return new Date(day - BANGKOK_OFFSET_MS);
}

/** Whether one more reading is allowed today, and if not whose cap stopped it. */
export function capVerdict(user: number, all: number): "ok" | "user" | "all" {
  if (user >= USER_DAILY_CAP) return "user";
  if (all >= ALL_DAILY_CAP) return "all";
  return "ok";
}

/* ------------------------------------------------------------------ the route */

/** A file as the route received it. */
export type UploadedFile = { bytes: Uint8Array; name: string; type: string };

/** What the document service said, after any waiting on a background job. */
export type ProviderAnswer = { status: number; body: unknown; retryAfter?: number } | { error: "timeout" | "unreachable" };

/** Everything the route needs from the outside world, handed in so the rules are tested alone. */
export interface ReadingDeps {
  /** The signed-in FITT Builder user, or null. */
  userId(): Promise<string | null>;
  /** The service's key — a server secret, never sent to a browser. */
  key: string | undefined;
  /** Readings logged since `since`: this person's, and everyone's. */
  countSince(userId: string, since: Date): Promise<{ user: number; all: number }>;
  analyze(file: UploadedFile, key: string, idempotencyKey: string): Promise<ProviderAnswer>;
  log(row: { userId: string; status: number; ms: number; bytes: number; mime: string }): Promise<void>;
  now(): Date;
}

export const ACCEPTED_TYPES = ["application/pdf", "image/jpeg", "image/png"];
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

type RouteAnswer = { status: number; body: Record<string, unknown> };

const say = (status: number, code: string, message: string, extra: Record<string, unknown> = {}): RouteAnswer => ({
  status,
  body: { code, message, ...extra },
});

const providerMessage = (body: unknown): string => text(record(record(body).error).message);

/**
 * One reading, start to finish: who is asking, whether the server can read at
 * all, whether the file is one it reads, whether today's caps allow it — and
 * only then the service, with the file's own hash as the idempotency key so a
 * retry of the same file is the same request.
 */
export async function handleReading(file: UploadedFile | null, deps: ReadingDeps): Promise<RouteAnswer> {
  if (!file) return say(400, "NO_FILE", "ไม่ได้แนบไฟล์ใบเสร็จ");
  const userId = await deps.userId();
  if (!userId) return say(401, "SIGN_IN", "เข้าสู่ระบบ FITT Builder ก่อน จึงจะอ่านใบเสร็จด้วย AI จริงได้");
  if (!deps.key) return say(503, "NO_KEY", "ระบบยังไม่ได้ตั้งค่า AI อ่านใบเสร็จ");
  if (!ACCEPTED_TYPES.includes(file.type)) return say(400, "TYPE", "อ่านได้เฉพาะไฟล์ PDF, JPG และ PNG");
  if (file.bytes.length > MAX_FILE_BYTES) return say(413, "SIZE", "ไฟล์ใหญ่เกิน 10 MB");

  const started = deps.now();
  const counts = await deps.countSince(userId, bangkokDayStart(started));
  const verdict = capVerdict(counts.user, counts.all);
  if (verdict === "user") return say(429, "DAILY_CAP", `วันนี้อ่านใบเสร็จด้วย AI ครบ ${USER_DAILY_CAP} ใบแล้ว พรุ่งนี้อ่านต่อได้`);
  if (verdict === "all") return say(429, "DAILY_CAP", "วันนี้มีการอ่านใบเสร็จด้วย AI ครบโควตาของระบบแล้ว พรุ่งนี้อ่านต่อได้");

  const answer = await deps.analyze(file, deps.key, await sha256Hex(file.bytes));
  const status = "error" in answer ? (answer.error === "timeout" ? 504 : 502) : answer.status;
  await deps.log({ userId, status, ms: deps.now().getTime() - started.getTime(), bytes: file.bytes.length, mime: file.type });

  if ("error" in answer) {
    return answer.error === "timeout"
      ? say(504, "TIMEOUT", "AI อ่านใบเสร็จไม่เสร็จภายใน 2 นาที ลองอีกครั้ง")
      : say(502, "FAILED", "ติดต่อบริการอ่านเอกสารไม่ได้ ลองอีกครั้ง");
  }
  if (answer.status === 200) {
    const reading = toReading(answer.body);
    return { status: 200, body: { reading, raw: answer.body, requestId: reading.requestId ?? null } };
  }
  if (answer.status === 429) {
    return say(429, "PROVIDER_BUDGET", providerMessage(answer.body) || "โควตาของบริการอ่านเอกสารวันนี้หมดแล้ว", {
      ...(answer.retryAfter !== undefined ? { retryAfter: answer.retryAfter } : {}),
    });
  }
  return say(502, "FAILED", providerMessage(answer.body) || `บริการอ่านเอกสารตอบกลับสถานะ ${answer.status}`);
}
