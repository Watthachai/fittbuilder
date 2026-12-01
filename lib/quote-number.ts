import { DOC_PREFIX } from "@/lib/doc-number";
import { choosePreset, type IssuedNumber, type PaymentPreset, type QuoteDoc, type QuoteKind } from "@/lib/quote";

/**
 * A quotation's kind, title, name and revisions (cases #53, #55).
 *
 * One deal is drafted as a yearly price, a special yearly price and a monthly
 * fee, each kept as an edition, and re-issued after it was approved. Yearly and
 * monthly run on their own numbers under the same SQP prefix; a quotation
 * approved again after it was printed is a revision of its number (SQP-0002 →
 * SQP-0002-Rev.1), and says on paper which number it replaces — always the
 * first one, as the reporter asked.
 */

export const QUOTE_KIND_LABEL: Record<QuoteKind, string> = { yearly: "รายปี", monthly: "รายเดือน" };

/** The title suffixes the panel offers in one click; any other can be typed. */
export const TITLE_SUFFIX_PICKS = ["รายปีราคาปกติ", "รายปีราคาพิเศษ", "รายเดือน"] as const;

/** The schedule a kind starts on: 60/40 for a yearly price, one instalment a month for a monthly fee. */
const KIND_PRESET: Record<QuoteKind, PaymentPreset> = { yearly: "uat", monthly: "equal" };
const MONTHS = 12;

/** "ใบเสนอราคา", or "ใบเสนอราคา - รายปีราคาพิเศษ". */
export function quoteTitle(doc: Pick<QuoteDoc, "titleSuffix">): string {
  const suffix = doc.titleSuffix.trim();
  return suffix ? `ใบเสนอราคา - ${suffix}` : "ใบเสนอราคา";
}

/** What prints beside "เลขที่": "SQP-0002 (Annual – ปีแรก 770,000 บาท)". */
export function numberLine(doc: Pick<QuoteDoc, "quoteNo" | "editionLabel">): string {
  const no = doc.quoteNo || "—";
  const name = doc.editionLabel.trim();
  return name ? `${no} (${name})` : no;
}

const REV = /-Rev\.(\d+)$/;

/** The number a revision replaces: SQP-0002-Rev.3 → SQP-0002. */
export const baseNo = (no: string): string => no.replace(REV, "");

/** SQP-0002 → SQP-0002-Rev.1 → SQP-0002-Rev.2; a hand-typed revision counts on from its own. */
export function nextRev(no: string): string {
  const n = Number(REV.exec(no)?.[1] ?? 0);
  return `${baseNo(no)}-Rev.${n + 1}`;
}

/** The note a revision prints at the end of the quotation; null on an original. */
export function revisionNote(doc: Pick<QuoteDoc, "quoteNo">): string | null {
  const no = doc.quoteNo.trim();
  return REV.test(no) ? `ใบเสนอราคาฉบับนี้เป็นฉบับแก้ไข และใช้แทนใบเสนอราคาเลขที่ ${baseNo(no)} ฉบับเดิม` : null;
}

/**
 * The number a workspace quotation is exported under, approved by `approvalId`.
 *
 * "issue" when it has no running number yet: the caller issues one and records
 * the approval. Printed again under the approval it was numbered under, it keeps
 * its number; under a newer one it is the next revision. A number printed before
 * revisions were counted belongs to the approval in force — reprinting it must
 * not turn it into a revision.
 */
export function numberAtExport(doc: Pick<QuoteDoc, "quoteNo" | "numberedBy">, approvalId: string): IssuedNumber | "issue" {
  if (!doc.quoteNo.startsWith(DOC_PREFIX.quotation)) return "issue";
  if (doc.numberedBy === null || doc.numberedBy === approvalId) return { quoteNo: doc.quoteNo, numberedBy: approvalId };
  return { quoteNo: nextRev(doc.quoteNo), numberedBy: approvalId };
}

/** The number in use put aside under the document's kind, and `kind`'s taken back (blank if it never had one). */
function numberedAs(doc: QuoteDoc, kind: QuoteKind): QuoteDoc {
  if (kind === doc.kind) return doc;
  const { [kind]: back, ...rest } = doc.numberSaved;
  return {
    ...doc,
    kind,
    quoteNo: back?.quoteNo ?? "",
    numberedBy: back?.numberedBy ?? null,
    numberSaved: { ...rest, [doc.kind]: { quoteNo: doc.quoteNo, numberedBy: doc.numberedBy } },
  };
}

/**
 * Make the quotation yearly or monthly: its own number, and the kind's schedule
 * through choosePreset, so the schedule left behind comes back on switching back.
 * A schedule already on the kind's preset is the sender's and stays as it is.
 * A first monthly schedule prints no shares — "8.33%" a month tells the customer
 * nothing (case #36).
 */
export function switchKind(doc: QuoteDoc, kind: QuoteKind): QuoteDoc {
  if (kind === doc.kind) return doc;
  const numbered = numberedAs(doc, kind);
  const preset = KIND_PRESET[kind];
  if (doc.paymentPreset === preset) return numbered;
  const scheduled = choosePreset(numbered, preset, MONTHS);
  return kind === "monthly" && !doc.paymentSaved[preset] ? { ...scheduled, showPercent: false } : scheduled;
}

/**
 * The open quotation after going back to an edition: the edition's content,
 * the open document's numbering, and the number of the edition's kind in use —
 * a monthly edition comes back under the monthly number, never the yearly one.
 */
export function restoredQuote(saved: QuoteDoc, live: QuoteDoc): QuoteDoc {
  const onLive: QuoteDoc = {
    ...saved,
    kind: live.kind,
    quoteNo: live.quoteNo,
    numberedBy: live.numberedBy,
    numberSaved: live.numberSaved,
  };
  return numberedAs(onLive, saved.kind);
}
