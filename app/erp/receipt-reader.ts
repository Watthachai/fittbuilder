import type { ReaderAnswer, ReaderFailure, ReceiptReader } from "@/demo/modules/ex/reader";

/**
 * The product's receipt reader: the file goes to our server, which holds the AI
 * document service's key and the daily caps (app/api/erp/receipt-reading). The
 * browser never sees the key. Handed to every module screen; only the expense
 * module reads it. A project taken from the marketplace has no reader at all.
 */

const FAILURES: ReaderFailure[] = ["SIGN_IN", "NO_KEY", "DAILY_CAP", "PROVIDER_BUDGET", "TIMEOUT", "RATE", "FAILED"];

export const readReceiptOnline: ReceiptReader = async (file) => {
  const form = new FormData();
  form.append("file", file);
  let res: Response;
  try {
    res = await fetch("/api/erp/receipt-reading", { method: "POST", body: form });
  } catch {
    return { ok: false, reason: "FAILED", message: "ติดต่อเซิร์ฟเวอร์ไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง" };
  }
  const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (res.ok) {
    const reading = body.reading as Extract<ReaderAnswer, { ok: true }>["reading"];
    return { ok: true, reading: { ...reading, raw: body.raw } };
  }
  const code = typeof body.code === "string" && (FAILURES as string[]).includes(body.code) ? (body.code as ReaderFailure) : "FAILED";
  return {
    ok: false,
    reason: code,
    message: typeof body.message === "string" ? body.message : `อ่านใบเสร็จไม่สำเร็จ (สถานะ ${res.status})`,
    ...(typeof body.retryAfter === "number" ? { retryAfter: body.retryAfter } : {}),
  };
};
