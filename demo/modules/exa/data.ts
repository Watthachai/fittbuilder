import { TODAY } from "../company";
import { employeeOf } from "../pa/data";
import { AUDIT, CLAIMS, RECEIPTS, journalOf } from "../ex/data";
import type { AuditEntry, Claim, JournalEntry } from "../ex/data";

/**
 * What accounting reads off the expense records: the queue it works through,
 * the receipts nobody has claimed yet, the trail, and where the money went.
 * Nothing here writes — approving and assigning are the expense actions
 * themselves, so both sides change one set of records.
 */

/** Sent claims, oldest first — the order they should be approved in. */
export const queue = (): Claim[] =>
  CLAIMS.filter((c) => c.status === "รออนุมัติ").sort((a, b) => (a.submittedAt ?? "").localeCompare(b.submittedAt ?? ""));

/** E-mailed receipts from senders the register does not know, oldest first. */
export const unassigned = () =>
  RECEIPTS.filter((r) => r.status === "รอมอบหมาย" && r.ownerId === null).sort((a, b) => a.receivedAt.localeCompare(b.receivedAt));

/** Days a sent claim has waited, counted to the demo's today. */
export const waitingDays = (c: Claim) =>
  c.submittedAt ? Math.max(0, Math.round((Date.parse(TODAY) - Date.parse(c.submittedAt.slice(0, 10))) / 86_400_000)) : 0;

export type Summary = { key: string; totalSatang: number; count: number };

const keyOf: Record<"category" | "department" | "month", (c: Claim) => string> = {
  category: (c) => c.category || "ไม่ระบุหมวด",
  department: (c) => employeeOf(c.employeeId).department,
  month: (c) => c.date.slice(0, 7),
};

/** Approved claims added up by category, by the claimant's department, or by the month on the receipt. */
export function approvedBy(key: "category" | "department" | "month"): Summary[] {
  const groups = new Map<string, Summary>();
  for (const c of CLAIMS) {
    if (c.status !== "อนุมัติแล้ว") continue;
    const k = keyOf[key](c);
    const g = groups.get(k) ?? { key: k, totalSatang: 0, count: 0 };
    g.totalSatang += c.totalSatang;
    g.count += 1;
    groups.set(k, g);
  }
  const rows = [...groups.values()];
  return key === "month" ? rows.sort((a, b) => a.key.localeCompare(b.key)) : rows.sort((a, b) => b.totalSatang - a.totalSatang);
}

/** The audit trail, newest first, narrowed to one claim and/or one action. */
export function auditRows(filter: { claimNo?: string; action?: AuditEntry["action"] }): AuditEntry[] {
  return AUDIT.filter((a) => (!filter.claimNo || a.claimNo === filter.claimNo) && (!filter.action || a.action === filter.action)).sort((a, b) =>
    b.at.localeCompare(a.at)
  );
}

/** The entries approved claims booked — debit and credit — newest approval first. */
export const journalBook = (): JournalEntry[] =>
  CLAIMS.filter((c) => c.status === "อนุมัติแล้ว")
    .sort((a, b) => (b.approvedAt ?? "").localeCompare(a.approvedAt ?? ""))
    .map(journalOf);
