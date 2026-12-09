/**
 * What reading a receipt gives back, and the shape of whatever does the reading.
 *
 * The module owns these types because it runs in two places. In the product the
 * reader is handed in and goes to a server that holds the AI service's key; in a
 * project taken from the marketplace nothing is handed in, and the screens work
 * from the sample readings and from what the person types. Either way the claim
 * form is filled from a `Reading`, so the screens never care where it came from.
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
export type ReaderFailure = "SIGN_IN" | "NO_KEY" | "DAILY_CAP" | "PROVIDER_BUDGET" | "TIMEOUT" | "RATE" | "FAILED";

export type ReaderAnswer =
  | { ok: true; reading: Reading }
  | { ok: false; reason: ReaderFailure; message: string; retryAfter?: number };

export type ReceiptReader = (file: File) => Promise<ReaderAnswer>;
