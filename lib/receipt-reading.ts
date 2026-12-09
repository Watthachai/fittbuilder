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

/** The service's answer (`{ request_id, data: {...} }`) as the reading a claim is filled from. */
export function toReading(body: unknown): Reading {
  const top = record(body);
  const data = record(top.data);
  const total = num(data.total_paid);
  const items = Array.isArray(data.items) ? data.items.map(itemOf) : [];
  const extra = Array.isArray(data.additional_fields) ? data.additional_fields.map(extraOf) : [];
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
