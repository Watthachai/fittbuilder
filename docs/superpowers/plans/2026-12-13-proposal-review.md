# Proposal review before sending (approach ข) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** "ตรวจก่อนส่ง" scores a proposal with a first page on rubric A–G v2, three independent runs combined by median, and shows the verdict, the quotes behind each score, the top fixes and the questions the customer will ask.

**Architecture:** A pure module holds the rubric, the text the reviewer reads, the combination and the verdict; a second pure module holds the prompt and the parser; one route runs three Gemini calls in parallel and combines them; the panel shows the result, stored on the proposal with the revision it read.

**Tech Stack:** as the first plan (Next.js 16, TypeScript, zod, lib/gemini, vitest).

**Spec:** `docs/superpowers/specs/2026-12-13-proposal-one-pager-design.md` (section "ข — ตรวจก่อนส่ง"). Builds on `docs/superpowers/plans/2026-12-13-proposal-one-pager.md`.

## Global Constraints

- Rubric v2 weights (sum 100): A 15 · B 15 · C 10 · D 10 · E 15 · F1 10 · F2 10 · G 15. Points = score ÷ 5 × weight.
- A score without a quoted sentence is at most 2.
- E from its issues: critical → E ≤ 1 and never ส่งได้; major −1 each; minor −0.5 each, at most −1 in all.
- Verdict: กลับไปคุยลูกค้า (A < 3, or the runs say B/F2 needs the customer's own answer) › เขียนใหม่ (< 60) › ส่งได้ (≥ 80, no criterion < 3, no critical, Q1 ไป, Q2 ไป or ตอบไม่ได้ for lack of a quotation) › else แก้ก่อนส่ง.
- Three runs, no shared context, none sees an earlier score; median per criterion; total spread over 5 → ควรให้คนอ่านอีกรอบ; a critical E issue from any run counts.
- Declined facts are named as risks, never deducted again in F.
- No automatic rewrite. No migration (stored in the proposal payload). Usage kind `proposal_review`. UI Thai.

## Review Focus

1. One or two of the three runs fail to parse → combine what came back, and say so with ควรให้คนอ่านอีกรอบ; none back → an error, no stored review. Pinned in Task 2/3.
2. The proposal changes after a review → the review shows as out of date. Pinned in Task 1.
3. A model scores 5 with no quote, or gives a score outside 0–5 → capped at 2 / clamped. Pinned in Task 2.
4. No quotation attached → Q2 "ตอบไม่ได้" does not block ส่งได้; with a quotation it does. Pinned in Task 1.
5. A model says E = 5 while listing a critical issue → code computes E from the issues (≤ 1). Pinned in Task 2.

---

### Task 1: The rubric, the text, the combination

**Files:** Create `lib/proposal-review.ts`; Modify `lib/proposal.ts` (`ProposalDoc.review`); Test `lib/__tests__/proposal-review.test.ts`.

**Produces:**
- `type Criterion = "A"|"B"|"C"|"D"|"E"|"F1"|"F2"|"G"`; `const RUBRIC: { id: Criterion; name: string; weight: number; looks: string; notHere: string }[]` (names and texts from the spec's rubric table).
- `interface ReviewRun { scores: Record<Criterion, { score: number; evidence: string[] }>; issues: { severity: "critical"|"major"|"minor"; text: string; why: string }[]; q1: { answer: "ไป"|"ไม่ไป"; reason: string }; q2: { answer: "ไป"|"ไม่ไป"|"ตอบไม่ได้"; reason: string }; questions: string[]; fixes: string[]; needsCustomer: boolean }`
- `type Verdict = "ส่งได้"|"แก้ก่อนส่ง"|"เขียนใหม่"|"กลับไปคุยลูกค้า"`
- `interface Review { scores: Record<Criterion, { score: number; points: number; evidence: string[] }>; total: number; spread: number; runs: number; needsHuman: boolean; issues: ReviewRun["issues"]; q1: ReviewRun["q1"]; q2: ReviewRun["q2"]; questions: string[]; fixes: string[]; verdict: Verdict; declined: string[] }`
- `combineRuns(runs: ReviewRun[], hasQuote: boolean, declined: string[]): Review` — median per criterion (score), points rounded to 0.5, total = sum of points rounded to integer, spread = max−min of the runs' totals, needsHuman when spread > 5 or runs < 3; issues: every critical from any run + the majors/minors of the run whose total is the median; q1/q2 by majority (ties → the more cautious answer); questions de-duplicated, at most 5; fixes from the median run, at most 3; needsCustomer by majority; `verdict` by the constraint rules. Throws on an empty list.
- `verdictOf(r: Omit<Review, "verdict">, needsCustomer: boolean, hasQuote: boolean): Verdict`
- `proposalText(doc: ProposalDoc): string` — what the paper says, in its order: subject, page 1 (titles and items), the detail rows, exclusions, the scope with rollout labels, service, next step.
- `reviewRevision(doc: ProposalDoc): string` — a short stable hash of `proposalText(doc)` (FNV-1a hex).
- `interface StoredReview { at: string; revision: string; review: Review }`; `ProposalDoc.review: StoredReview | null`; `parseStoredReview(v: unknown): StoredReview | null`; `isStale(doc: ProposalDoc): boolean`.
- `quoteBrief(quote: QuoteDoc | null): string` — "" without a quotation; else the quotation number, its line items (name and line total), net, VAT, grand total and the maintenance monthly fee, as Thai text lines.

- [ ] Tests first: median of [70-ish, 78-ish, 90-ish] runs; points; spread 12 → needsHuman; a critical in one run reaches the review and blocks ส่งได้; verdict cases (A 2 → กลับไปคุยลูกค้า; total 55 → เขียนใหม่; 85 clean with Q2 ตอบไม่ได้ and no quote → ส่งได้; same with a quote → แก้ก่อนส่ง; 85 with D 2 → แก้ก่อนส่ง); `proposalText` lists page-1 titles before "รายละเอียดแต่ละงาน"; `isStale` false right after storing, true after an edit to page 1; a payload without `review` parses to `null`; `quoteBrief(null)` is "".
- [ ] Run — FAIL; implement; run — PASS; commit `feat(proposal): the rubric, what the reviewer reads, and how three runs combine`.

### Task 2: Prompt and parser

**Files:** Create `lib/proposal-review-write.ts`; Test `lib/__tests__/proposal-review-write.test.ts`.

**Produces:**
- `REVIEW_SYSTEM: string` — Thai; the reviewer persona (did not write it, does not know earlier scores), the rubric with weights / what to look at / what not to count here, scoring 0–5 with a quoted sentence each, E issues by severity, declined facts named as risk not deducted, Q1 as "ผู้ร่วมตัดสินใจที่ไม่ได้อยู่ในประชุม" reading page 1 for 2–3 minutes, Q2 with the quotation ("ตอบไม่ได้" without one), Q3 five demo-day questions, top 3 fixes, `needsCustomer`. JSON shape matching `ReviewRun`.
- `buildReviewUser(input: { text: string; facts: DealFacts; excluded: string[]; quote: string }): string` — the proposal text, the confirmed facts (with declined labels), the quotation brief or "ไม่มีใบเสนอราคาแนบ".
- `parseReviewRun(raw: string): ReviewRun | null` — scores clamped to 0–5 in 0.5 steps; a criterion with no evidence capped at 2; E computed from issues by the constraint rule (the model's E ignored); q answers outside the allowed set → the cautious one ("ไม่ไป", Q2 "ตอบไม่ได้"); questions ≤ 5, fixes ≤ 3; null when not JSON or any criterion missing.

- [ ] Tests first: a run with A 5 and no evidence → A 2; score 7 → 5; E 5 with one critical → E 1; one major + three minors → E 3; unknown q1 answer → "ไม่ไป"; missing criterion → null; `buildReviewUser` with no quote says "ไม่มีใบเสนอราคาแนบ" and names declined labels.
- [ ] Run — FAIL; implement; run — PASS; commit `feat(proposal): the reviewer's prompt and how its answer is read`.

### Task 3: The route

**Files:** Create `app/api/proposal/review/route.ts`; Modify `lib/ai-usage.ts` (`"proposal_review"`).

**Produces:** `POST /api/proposal/review` body `{ projectId, text, facts, excluded, quote }` → `200 { review: Review }` | `422 { error: "ตรวจไม่สำเร็จ ลองอีกครั้งได้ครับ" }`. Reads the project as the caller (RLS) to authorise; three `generateText` calls in parallel (`REVIEW_SYSTEM`, `level: "high"`, json); parsed runs combined with `combineRuns(runs, quote !== "", declinedLabels)`; usage summed, kind `proposal_review`.

- [ ] Implement; typecheck; full suite; commit `feat(proposal): the review route — three runs, one verdict`.

### Task 4: The panel, a real run on the sample, the guide

**Files:** Create `components/studio/ProposalReview.tsx`; Modify `components/studio/Proposal.tsx`, `lib/guide.ts`, `lib/changelog.ts` (fold into 0.140.0, unreleased), `public/guide/`.

**Produces:** `ProposalReview({ doc, quote, edit, readOnly, projectId })` — section "ตรวจก่อนส่ง" shown once page 1 exists: button "ตรวจก่อนส่ง (ใช้ AI 3 รอบ)"; the verdict as a coloured badge with total /100 and "ตรวจเมื่อ …"; "ข้อเสนอเปลี่ยนหลังตรวจ — กดตรวจใหม่" when stale; "ควรให้คนอ่านอีกรอบ" when needsHuman; a table of the eight criteria (name, score /5, points / weight, the quotes); E issues by severity; Q1 and Q2 with reasons; "แก้ 3 จุดนี้ก่อน"; "คำถามที่ลูกค้าน่าจะถามวันเดโม"; declined facts as "เลือกไม่ใส่ — มีความเสี่ยง". Stores `{ at, revision: reviewRevision(doc), review }`.

- [ ] Implement and wire under the page-1 editor; typecheck; suite.
- [ ] Run the real prompt three times on the invented sample (script calling lib/gemini with the project's key; no database), render the panel with that result for a screenshot to the owner and a guide picture.
- [ ] Guide: a figure and steps for ตรวจก่อนส่ง; changelog 0.140.0 gains the item. Build. Commit `feat(proposal): ตรวจก่อนส่ง in the panel (0.140.0)`.
