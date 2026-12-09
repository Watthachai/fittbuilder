/**
 * What reading a receipt gives back, and the reader that asks FITT Builder for it.
 *
 * The module runs in two places — the marketplace's /erp and a project taken
 * from it, whose preview runs on *.webcontainer-api.io. The AI document service
 * answers browsers on neither, so both send the file to FITT Builder's
 * /api/erp/receipt-reading, which holds the key. The key is never in this file.
 */

/** One line of a receipt, in satang. The amount is what the receipt says; the unit price is derived from it. */
export type ReadingItem = { name: string; qty: number; unitSatang: number; amountSatang: number };

/** Anything else printed on the receipt that the service picked out: a branch, a cashier, a tax id. */
export type ExtraField = { section: string; label: string; value: string };

export type Reading = {
  /** "AI" when the document service read the file; "ตัวอย่าง" for the stored reading of a sample receipt. */
  origin: "AI" | "ตัวอย่าง";
  merchant: string;
  receiptNo: string;
  /** YYYY-MM-DD as printed, or "" when it could not be read. */
  date: string;
  totalSatang: number;
  items: ReadingItem[];
  extra: ExtraField[];
  /**
   * What a person should check before sending: "merchant", "date", "total" when
   * the service could not read them, "รายการ" when the lines do not add up to the total.
   */
  needsReview: string[];
  /** What the service answered, kept so the person can see exactly what was read. */
  raw?: unknown;
  requestId?: string;
};

/** Why a reading did not happen. Each has its own sentence on screen. */
export type ReaderFailure = "NO_KEY" | "DAILY_CAP" | "PROVIDER_BUDGET" | "TIMEOUT" | "RATE" | "FAILED";

export type ReaderAnswer =
  | { ok: true; reading: Reading }
  | { ok: false; reason: ReaderFailure; message: string; retryAfter?: number };

export type ReceiptReader = (file: File) => Promise<ReaderAnswer>;

const FAILURES: ReaderFailure[] = ["NO_KEY", "DAILY_CAP", "PROVIDER_BUDGET", "TIMEOUT", "RATE", "FAILED"];

/**
 * Where a project's preview sends receipts. Written absolute on purpose: when a
 * project is mounted, the studio moves this origin to the one serving it
 * (lib/asset-retarget.ts), the same way the media and API relays move.
 */
export const AI_READING_URL = "https://fitt-builder.fittbsa.com/api/erp/receipt-reading";

/** A reader that posts the file to a receipt-reading address and turns the answer into a reading or a reason. */
export function readerAt(url: string): ReceiptReader {
  return async (file) => {
    const form = new FormData();
    form.append("file", file);
    let res: Response;
    try {
      res = await fetch(url, { method: "POST", body: form });
    } catch {
      return { ok: false, reason: "FAILED", message: "ติดต่อ FITT Builder ไม่ได้ ตรวจอินเทอร์เน็ตแล้วลองอีกครั้ง" };
    }
    const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (res.ok) {
      const reading = body.reading as Reading;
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
}

/** The reader a project's preview uses. */
export const aiReader = readerAt(AI_READING_URL);
