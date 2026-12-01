# Quotation kinds, revisions and edition names (cases #53, #55)

Approved in chat on 2026-12-01 ("โอเคครับจัดไป"); the reporter answered the open questions in case #55.

## Intent

One sales team drafts the same deal as a yearly price, a special yearly price and a monthly fee, keeps each
as an edition, and re-issues a quotation after it was approved. Today they type "SQP-0002-Rev.1" into the
number field and name editions "V.1-รายปี" by hand. The document should carry all of that itself.

## What the reporter decided (case #55)

1. Yearly and monthly both use the SQP prefix, each with its own running number (SQP-0002, SQP-0003).
2. Monthly = a monthly fee, paid month by month. Yearly starts on the 60/40 schedule.
3. A free-text suffix on the title ("ใบเสนอราคา - รายปีราคาพิเศษ"), with quick picks
   รายปีราคาปกติ · รายปีราคาพิเศษ · รายเดือน.
4. The edition's name prints after the number on the customer's paper: "SQP-0002 (Annual – ปีแรก 770,000 บาท)".
5. A revision says "ใบเสนอราคาฉบับนี้เป็นฉบับแก้ไข และใช้แทนใบเสนอราคาเลขที่ SQP-0002 ฉบับเดิม" — always the first number.

## Approaches for (4), picked: A

- **A. A "ชื่อฉบับ" field on the quotation (picked).** Printed after the number, covered by approval like any
  other printed text, offered as the name when keeping an edition, brought back with an edition. Cost: renaming
  an edition later does not change the name printed inside it (an edition's content never changes).
- B. Print the name of the saved edition matching the open document. No new field, but nothing prints unless an
  edition was kept first, and the customer-facing name could change after approval without re-approval.

## Design

- `QuoteDoc` gains `kind: "yearly" | "monthly"`, `titleSuffix`, `editionLabel` (content, approved) and
  `numberedBy`, `numberSaved` (numbering, in `NUMBER_FIELDS`, never part of approval). Old documents read as
  yearly with no suffix, no name, `numberedBy: null`, nothing saved — unchanged on paper and still approved.
- **Kind switch:** the number in use is put aside under the old kind and the new kind's comes back (empty if
  it never had one, so the next export issues a fresh SQP number). The payment schedule moves to the kind's
  preset — yearly 60/40 (`uat`), monthly 12 equal instalments without shares (`equal`, 12) — through
  `choosePreset`, so the schedule left is kept and comes back. Already on that preset: untouched.
- **Rev:** at export (workspace project, approved by request R): no SQP number → issue one, `numberedBy = R`;
  `numberedBy` null (printed before this existed) → adopt R, number unchanged; `numberedBy == R` → reprint,
  same number; otherwise → next revision (`SQP-0002` → `SQP-0002-Rev.1` → `-Rev.2`), `numberedBy = R`.
  A hand-typed "-Rev.N" counts on from N.
- **Revision note:** a number with "-Rev.N" prints the note above, naming the number without the Rev part.
- **Restore an edition:** content from the edition, numbering from the open document, then the number of the
  edition's kind is put in use (a monthly edition comes back under the monthly number).
- **Paper and Word:** title "ใบเสนอราคา - {suffix}", number line "{no} ({editionLabel})", the revision note
  after หมายเหตุ. File names add the suffix: "SQP-0002-Rev.1-รายปีราคาพิเศษ-ลูกค้า".
- **Editions list:** each row starts with the number the edition was kept with; the name box is pre-filled
  with the quotation's ชื่อฉบับ.

## Non-goals

- Different prefixes per kind; DRunning numbers (later — only the base number's source changes).
- Proposal documents: unchanged.

## Left to the builder

Field order and wording in the panel; exact CSS of the note; test layout.
