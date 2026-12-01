# Quotation kinds, revisions and edition names Implementation Plan

> **For agentic workers:** executed inline (user rule: no subagents). Steps use checkbox (`- [ ]`) syntax.

**Goal:** Yearly/monthly quotations with their own numbers, automatic -Rev.N after re-approval with a revision
note, a title suffix and an edition name printed after the number.

**Architecture:** Pure numbering logic in `lib/quote-number.ts` over new `QuoteDoc` fields; the paper, the Word
file and the panel read it. Numbering fields stay outside approval via `NUMBER_FIELDS`.

**Tech Stack:** Next.js 16, React, vitest, docx.

**Spec:** docs/superpowers/specs/2026-12-01-quote-kinds-revisions-design.md

## Global Constraints

- UI and paper text in Thai; quick picks exactly รายปีราคาปกติ · รายปีราคาพิเศษ · รายเดือน.
- Revision note text exactly: `ใบเสนอราคาฉบับนี้เป็นฉบับแก้ไข และใช้แทนใบเสนอราคาเลขที่ {base} ฉบับเดิม`.
- Rev format exactly `{base}-Rev.{n}`.
- A quotation approved before this release stays approved and prints as before.
- Typecheck with `npx tsc --noEmit --incremental false -p .`; tests `npx vitest run`.

## Review Focus

- A quotation printed before this release (numberedBy absent) reprinted under the same approval must NOT become Rev.1.
- A hand-typed "SQP-0002-Rev.1" bumps to Rev.2, never "SQP-0002-Rev.1-Rev.1".
- Switching kind twice returns the first kind's number and schedule unchanged.
- Restoring a monthly edition onto a yearly document must not print the monthly content under the yearly number.
- Old approval snapshots (no kind/titleSuffix/editionLabel) compare equal to the same document read today.

---

### Task 1: Numbering model

**Files:** Create `lib/quote-number.ts`, `lib/__tests__/quote-number.test.ts`; Modify `lib/quote.ts`
(QuoteDoc, newDoc, parseDoc), `lib/doc-approval.ts` (NUMBER_FIELDS), `lib/__tests__/doc-approval.test.ts`.

**Produces:** `type QuoteKind = "yearly" | "monthly"`; QuoteDoc fields `kind`, `titleSuffix`, `editionLabel`,
`numberedBy: string | null`, `numberSaved: Partial<Record<QuoteKind, { quoteNo: string; numberedBy: string | null }>>`;
`TITLE_SUFFIX_PICKS`; `quoteTitle(doc)`, `numberLine(doc)`, `baseNo(no)`, `nextRev(no)`, `revisionNote(doc): string | null`,
`numberAtExport(doc, approvalId): { quoteNo, numberedBy } | "issue"`, `switchKind(doc, kind)`, `restoredQuote(saved, live)`.

- [ ] Tests: titles/number line; baseNo/nextRev incl. hand-typed Rev; numberAtExport four cases; switchKind round
      trip (number + schedule, monthly 12 equal without shares, same preset untouched); restoredQuote kind swap;
      old payload parses with defaults; old approval snapshot stays approved. Watch them fail.
- [ ] Implement; tests pass; commit.

### Task 2: Paper and Word

**Files:** `components/studio/QuotationPrint.tsx`, `lib/quotation-word.ts`, `app/globals.css`, tests in
`lib/__tests__/quotation-print.test.ts`, `lib/__tests__/quotation-word.test.ts`.

- [ ] Tests: title with suffix; number line with name; revision note present only for -Rev.N (paper and Word). Fail.
- [ ] Implement; pass; commit.

### Task 3: Panel, export numbering, editions list, file names

**Files:** `components/studio/Quotation.tsx`, `components/studio/DocEditions.tsx`, `lib/doc-editions.ts`,
`lib/doc-number.ts`, tests in `lib/__tests__/doc-editions.test.ts`, `lib/__tests__/doc-number.test.ts`.

- [ ] Tests: `docFileName` takes any number of parts and drops blanks; `editionTitle(edition, numberOf)` prefixes
      the kept number. Fail.
- [ ] Implement panel (kind switch, suffix + picks, ชื่อฉบับ), export via `numberAtExport`, restore via
      `restoredQuote`, DocEditions `numberOf` + `suggestLabel`; pass; typecheck; commit.

### Task 4: Changelog, guide, visual check

- [ ] `lib/changelog.ts` 0.132.0 with `guide: "quotation"` section updated in `lib/guide.ts`; render the paper with a
      Rev number and look at it; full suite + typecheck; commit.
