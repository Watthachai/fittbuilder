# Proposal first page (approach ก) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A proposal whose first page is the reference's 11-section summary in the customer's words, written by the AI only from deal facts a person confirmed after a short round of questions.

**Architecture:** Facts and page 1 live in the existing proposal payload (`ProposalDoc.facts`, `ProposalDoc.onePager`). Pure modules hold the model, the checks and the prompts; two routes call Gemini (a new `/api/proposal/facts`, and `/api/proposal` gaining a page-1 mode); the panel gets a facts section and a page-1 editor; ProposalPrint and the Word export print page 1 first and reorder the rest when page 1 exists.

**Tech Stack:** Next.js 16, React, TypeScript strict, zod, Gemini via lib/gemini, docx, vitest.

**Spec:** `docs/superpowers/specs/2026-12-13-proposal-one-pager-design.md`

## Global Constraints

- No migration: everything is in `fittbuilder_project_proposals.payload`; `parseProposal` must read documents saved before this unchanged.
- A proposal without page 1 prints and exports exactly as today (existing tests stay green untouched).
- No price figure anywhere in the proposal; page 1 points at the quotation.
- AI-suggested facts are never printed unconfirmed; page 1 is written only from confirmed facts.
- "ลอง" (try) is printed only for a case in `facts.demoReady`.
- The font is never shrunk to fit page 1; page 1 body is 11pt.
- Gemini through `generateText` from lib/gemini; usage kind `proposal`.
- UI text Thai. Samples, tests and guide pictures use invented data — nothing from the reference customer.
- After editing, run `npx vitest run` and `npx next typegen && npx tsc --noEmit --incremental false`. Do not push.

## Review Focus

1. A proposal saved before this (no `facts`, no `onePager`, points without `title`) → loads, prints and exports byte-for-byte as before. Pinned in Task 1 and Task 5.
2. Facts edited after confirming → confirmation drops, and "เขียนข้อเสนอ" refuses page 1 until confirmed again. Pinned in Task 1.
3. The model returns page-1 items with no sources, more items than the template allows, or a demo case not in `demoReady` → unsourced items dropped, counts clamped, demo tag not printed. Pinned in Task 3 and Task 5.
4. A required field declined (`ไม่ใส่`) → confirm allowed; the questions round never re-suggests it. Pinned in Task 1 and Task 3.
5. Modules renamed or removed after the rollout was set → rollout labels skip names that no longer exist; a module in no step is reported by the checks. Pinned in Task 1 and Task 2.

---

### Task 1: Deal facts model

**Files:**
- Create: `lib/proposal-facts.ts`
- Modify: `lib/proposal.ts` (add `facts` to `ProposalDoc`, `newProposal`, `parseProposal`)
- Test: `lib/__tests__/proposal-facts.test.ts`

**Interfaces:**
- Produces:
  - `type FactKey = "meeting" | "customerShort" | "ourShort" | "heard" | "criteria" | "currentSystem" | "numbers" | "deadline" | "demoReady" | "whyUs" | "rollout" | "pricingModel" | "pricingTerms" | "risks" | "names" | "forbidden" | "phraseRules" | "nextStep" | "excluded"`
  - `interface DealFacts { meeting: { who: string; date: string }; customerShort: string; ourShort: string; heard: string[]; criteria: string[]; currentSystem: string; numbers: string[]; deadline: string; demoReady: string[]; whyUs: string[]; rollout: { modules: string[]; when: string; label: string }[]; pricingModel: string; pricingTerms: string; risks: { raised: string; answer: string }[]; names: string[]; forbidden: string[]; phraseRules: { from: string; to: string }[]; nextStep: { who: string[]; what: string }; declined: FactKey[]; drafts: FactKey[]; questions: FactQuestion[]; version: number; confirmedBy: string; confirmedAt: string }`
  - `interface FactQuestion { id: string; path: string; question: string; options: string[]; multi: boolean; why: string }` — `path` is `field` or `field.index.part` (e.g. `risks.1.answer`, `rollout.0.when`, `meeting.date`, `nextStep.what`).
  - `const FACT_FIELDS: { key: FactKey; label: string; required: boolean }[]` — labels from the spec table; `customerShort` "ชื่อเรียกลูกค้า" and `ourShort` "ชื่อเรียกเรา" required; `excluded` "สิ่งที่ไม่รวม" required (its value lives in `doc.excluded`, not in facts).
  - `emptyFacts(): DealFacts` (version 0, confirmedAt "").
  - `parseFacts(v: unknown): DealFacts`
  - `missingFacts(facts: DealFacts, excluded: string[]): FactKey[]` — required keys empty and not declined, plus every key still in `drafts`; also `risks` when any raised risk has no answer.
  - `isConfirmed(facts: DealFacts): boolean` — `confirmedAt !== ""`.
  - `confirmFacts(facts: DealFacts, excluded: string[], by: string, at: string): DealFacts` — throws `Error("ยังขาด: …")` listing labels when `missingFacts` is not empty; else version + 1, confirmedBy/At set.
  - `editFacts(facts: DealFacts, key: FactKey, next: Partial<DealFacts>): DealFacts` — applies `next`, removes `key` from `drafts`, clears `confirmedBy/At`.
  - `answerQuestion(facts: DealFacts, q: FactQuestion, value: string | string[]): DealFacts` — sets the value at `q.path` (string[] targets take the chosen values, de-duplicated, after existing ones), removes the question, un-confirms, and drops the field from `drafts`.
  - `applySuggestions(facts: DealFacts, s: Partial<DealFacts>): DealFacts` — fills only empty, non-declined fields and adds each filled key to `drafts`; never touches `version`, `confirmed*`, `declined`.
  - `moduleShortName(name: string): string` — the text in the last parentheses when present ("Module: Sales Management (งานขาย)" → "งานขาย"), else the trimmed name without a leading "Module:".
  - `rolloutLabel(facts: DealFacts, moduleName: string): string` — "" when the module is in no step. Step's own `label` wins. Else: step 0 → `ลำดับแรก` + (` ${when}` when set); a step with `when` → `เปิดใช้งาน${when}`; a module sharing its step → `เปิดใช้งานพร้อม` + other short names joined " และ "; alone → `ตามหลัง` + previous step's short names joined " และ ". Names not in the given module list are ignored (see `orderedModules`).
  - `orderedModules<T extends { name: string }>(modules: T[], facts: DealFacts): T[]` — modules in rollout order (step, then order within step); modules in no step keep their order at the end.
- `ProposalDoc.facts: DealFacts`; `newProposal` sets `emptyFacts()`; `parseProposal` reads `o.facts` through `parseFacts`.

- [ ] **Step 1: Write the failing tests** in `lib/__tests__/proposal-facts.test.ts` (invented sample: a furniture maker "ร้านไม้ดี", meeting with "คุณมานี" on 2569-12-01):
  - `parseProposal` of a payload without `facts` gives `emptyFacts()`, and its other fields equal today's parse.
  - `missingFacts(emptyFacts(), [])` contains every required key; with all required filled it is `[]`; a key in `declined` is not missing; a key in `drafts` is missing; a risk `{raised: "x", answer: ""}` makes `risks` missing.
  - `confirmFacts` throws with "ยังขาด" while missing; once complete returns `version: 1`, `confirmedBy: "u1"`, `confirmedAt` as given.
  - `editFacts(confirmed, "criteria", { criteria: ["เร็ว"] })` → `isConfirmed` false, `criteria` updated.
  - `answerQuestion` with path `risks.0.answer` sets that answer; with path `demoReady` and `["เคส A","เคส B"]` sets both once; the question is removed.
  - `applySuggestions` fills an empty `deadline`, leaves a typed `currentSystem`, skips a declined `numbers`, and lists only `deadline` in `drafts`.
  - `rolloutLabel`: steps `[{modules:["ข้อมูลเดิม"],when:"ช่วงต้นปี"},{modules:["งานขาย","ค่าใช้จ่าย"]},{modules:["สต็อก"]},{modules:["แอปส่งมอบ"],when:"ปลายปี 2570"}]` → "ลำดับแรก ช่วงต้นปี", "เปิดใช้งานพร้อมค่าใช้จ่าย", "เปิดใช้งานพร้อมงานขาย", "ตามหลังงานขายและค่าใช้จ่าย", "เปิดใช้งานปลายปี 2570"; a step `label` overrides; an unknown module gives "".
  - `moduleShortName("Module: Sales Management (งานขาย)")` is "งานขาย"; `moduleShortName("งานบัญชี")` is "งานบัญชี".
  - `orderedModules` puts modules in step order and an unlisted module last.
- [ ] **Step 2: Run** `npx vitest run lib/__tests__/proposal-facts.test.ts` — Expected: FAIL (module not found).
- [ ] **Step 3: Implement** `lib/proposal-facts.ts` and the three `lib/proposal.ts` changes. Rollout labels compare by `moduleShortName`, and both joins use "และ" with no spaces.
- [ ] **Step 4: Run** the new test and `npx vitest run lib/__tests__/proposal*.test.ts` — Expected: PASS, existing proposal tests unchanged.
- [ ] **Step 5: Commit** `feat(proposal): deal facts on the proposal — confirm, questions, rollout order`.

### Task 2: Page-1 model and the checks

**Files:**
- Create: `lib/proposal-onepager.ts`
- Modify: `lib/proposal.ts` (`ProposalPoint.title`, `ProposalDoc.onePager`, parse/new)
- Test: `lib/__tests__/proposal-onepager.test.ts`

**Interfaces:**
- Consumes: `DealFacts`, `orderedModules`, `moduleShortName` (Task 1).
- Produces:
  - `interface OnePager { summary: string; heard: string[]; criteria: string; compare: { topic: string; today: string; start: string }[]; hardest: { title: string; steps: string[]; demoCase: string }; whyUs: { lead: string; text: string }[]; lowRisk: { lead: string; text: string }[]; excludedShort: string; nextStep: string; service: string[]; sources: Record<string, string[]> }`
  - `emptyOnePager(): OnePager`, `parseOnePager(v: unknown): OnePager`, `hasOnePager(doc: ProposalDoc): boolean` (any of summary / heard / compare / whyUs / lowRisk non-empty).
  - `const LINE_BUDGETS: Record<"header"|"subject"|"summary"|"heard"|"criteria"|"compare"|"hardest"|"whyUs"|"lowRisk"|"excluded"|"nextStep", number>` = 3, 1, 2, 5, 1, 9, 5, 6, 7, 1, 2.
  - `sectionsOver(heights: { id: keyof typeof LINE_BUDGETS; px: number }[], linePx: number): { id: string; lines: number; budget: number }[]` — `lines = Math.ceil(px / linePx - 0.25)`; returns sections over budget.
  - `PAGE_ONE_LIMIT_MM = 283`; `pxToMm(px: number): number` (96 dpi).
  - `type CheckKind = "forbidden" | "demo" | "money" | "absolute" | "coverage"`; `interface Check { kind: CheckKind; text: string }` (Thai message naming the word or module).
  - `applyPhraseRules(p: OnePager, rules: { from: string; to: string }[]): { onePager: OnePager; changed: number }` — every text field.
  - `onePagerChecks(doc: ProposalDoc): Check[]` — forbidden word → `ห้ามใส่ “x”`; "ลอง" in hardest/nextStep while `hardest.demoCase` is empty or not in `facts.demoReady` → `พูดเกินเดโม`; money on page 1 (`/\d[\d,]*\s*(บาท|฿)|฿\s*\d/`) → `มีตัวเลขราคา`; "ทุก", "ครบวงจร", "เสร็จแล้ว", "ไม่มีปัญหา" → `คำกว้าง “x” — ตรวจหลักฐาน`; a module of `doc.modules` in no rollout step → `ไม่ครบ: {short} ยังไม่อยู่ในลำดับเปิดใช้`.
- `ProposalPoint.title: string` (default ""); `ProposalDoc.onePager: OnePager`.

- [ ] **Step 1: Write the failing tests:**
  - an old payload parses with `onePager` empty, `hasOnePager` false, every point `title: ""`.
  - `sectionsOver([{id:"heard",px:6*22},{id:"summary",px:2*22}], 22)` → `[{id:"heard",lines:6,budget:5}]`.
  - `applyPhraseRules` with `{from:"36 ปี",to:"หลายสิบปี"}` changes summary and a heard bullet, `changed: 2`.
  - `onePagerChecks`: forbidden "ตัวเลขกำไร" present → one `forbidden`; "ลองกดได้จริง" in nextStep with `demoCase: ""` → `demo`; with `demoCase` in `demoReady` → no `demo`; "ราคา 25,000 บาท" in lowRisk → `money`; "ทุกงาน" → `absolute`; a module missing from rollout → `coverage`; a clean doc → `[]`.
- [ ] **Step 2: Run** `npx vitest run lib/__tests__/proposal-onepager.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** the test and all proposal tests — Expected: PASS.
- [ ] **Step 5: Commit** `feat(proposal): the first page's model, line budgets and checks`.

### Task 3: Prompts and parsers

**Files:**
- Create: `lib/proposal-facts-write.ts`, `lib/proposal-onepager-write.ts`
- Test: `lib/__tests__/proposal-facts-write.test.ts`, `lib/__tests__/proposal-onepager-write.test.ts`

**Interfaces:**
- Consumes: Task 1 and Task 2 types.
- Produces:
  - `FACTS_SYSTEM: string` — Thai; the spec's question rules (≤7 questions, options when possible, a "why" line, a question per raised risk and per our promise, demo per case, never suggest for a declined field, one name per thing, numbers as the customer said them, the FITT Voice summary is a lead not a fact). JSON: `{ "suggestions": {…DealFacts fields…}, "questions": [{ "path", "question", "options", "multi", "why" }] }`.
  - `buildFactsUser(input: { projectName: string; customerName: string; brandName: string; brd: string; prd: string; voice: string; orgContext: string; screens: { name: string; note: string }[]; journey: string[]; modules: string[]; facts: DealFacts; excluded: string[] }): string` — lists filled fields as known, declined as "ห้ามเสนอ", empty as wanted; reuses the 6,000-char clip of proposal-write.
  - `parseFactsAnswer(raw: string, facts: DealFacts): { suggestions: Partial<DealFacts>; questions: FactQuestion[] } | null` — drops suggestions for declined keys; questions capped at 7, ids `q-<n>`, a question whose path's field is unknown is dropped; null when not JSON.
  - `ONE_PAGER_SYSTEM: string` — Thai; the 11-section template with each section's line budget and rule from the spec, the writer rules (facts only, every item names its sources as fact keys like `heard.0`, customer's words, sentences ≤ 25 words, demo only from demoReady, forbidden words and names list, no price figures, no self-evaluation), page-2 rows in rollout order each with `title` = module short name, 2–4 service bullets. JSON: `{ "subject", "onePager": {…OnePager without sources…, "sources": {"heard.0": ["heard.0"], …}}, "points": [{ "title", "problem", "feature", "outcome", "sources" }] }`.
  - `buildOnePagerUser(input: { projectName: string; customerName: string; brandName: string; brd: string; prd: string; screens: { name: string; note: string }[]; modules: string[]; facts: DealFacts; excluded: string[] }): string`
  - `parseOnePagerAnswer(raw: string, facts: DealFacts): { subject: string; onePager: OnePager; points: ProposalPoint[]; dropped: number } | null` — clamps heard ≤ 3, compare ≤ 3, whyUs ≤ 3, lowRisk ≤ 4, hardest.steps ≤ 3, service ≤ 4; drops any list item whose `sources` entry is missing or names no known fact key and counts it in `dropped`; clears `hardest.demoCase` unless it is in `facts.demoReady`; null when not JSON or nothing survives.

- [ ] **Step 1: Write the failing tests:**
  - `buildFactsUser` with `declined: ["numbers"]` contains "ห้ามเสนอ" next to the numbers label; with BRD of 10,000 chars contains "(ตัดทอน)".
  - `parseFactsAnswer` of an answer suggesting `numbers` while declined → no `numbers`; 9 questions → 7; a question with path `colour` → dropped; `"not json"` → null.
  - `parseOnePagerAnswer`: 5 heard → 3; a whyUs item without sources → dropped, `dropped: 1`; `demoCase: "เคส X"` not in demoReady → `""`; points keep `title`; `"{}"` → null.
- [ ] **Step 2: Run** both tests — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(proposal): the questions round and the first-page writer prompts`.

### Task 4: The two routes

**Files:**
- Create: `app/api/proposal/facts/route.ts`
- Modify: `app/api/proposal/route.ts`

**Interfaces:**
- Consumes: Task 3 builders and parsers; `getProjectVoiceContext(projectId)` from lib/fittvoice/agent-context; `getProjectOrgDnaContext`; `docsFromFiles`.
- Produces:
  - `POST /api/proposal/facts` body `{ projectId, projectName, customerName, brandName, screens, journey, modules: string[], facts: unknown, excluded: string[] }` → `200 { suggestions, questions }` | `422 { error: "เตรียมคำถามไม่สำเร็จ ลองอีกครั้งได้ครับ" }`. Same RLS read of the project as `/api/proposal`, same rate limit key prefix `proposal:`, usage kind `proposal`, `level: "medium"`.
  - `POST /api/proposal` gains `facts: unknown` (optional) and `modules: string[]`. When `parseFacts(facts)` is confirmed and `argument` is true, the argument answer is the page-1 writer (ONE_PAGER_SYSTEM, `level: "high"`) instead of PROPOSAL_SYSTEM, and the response's `draft` carries `{ subject, onePager, points, dropped }` beside `screens`; otherwise the route behaves exactly as today.

- [ ] **Step 1:** Implement both routes (thin: parse body, read project, call, parse, respond). Unconfirmed facts never reach the page-1 writer — the route checks `isConfirmed` itself.
- [ ] **Step 2: Run** `npx next typegen && npx tsc --noEmit --incremental false` — Expected: no errors.
- [ ] **Step 3: Run** `npx vitest run` — Expected: all pass.
- [ ] **Step 4: Commit** `feat(proposal): routes for the questions round and the first page`.

### Task 5: Printing page 1 and the new order

**Files:**
- Create: `components/studio/ProposalOnePagerPrint.tsx`
- Modify: `components/studio/ProposalPrint.tsx`, `app/globals.css`
- Test: `lib/__tests__/proposal-onepager-print.test.ts`

**Interfaces:**
- Consumes: `hasOnePager`, `rolloutLabel`, `orderedModules`, `moduleShortName` (Tasks 1–2).
- Produces: `ProposalOnePagerPrint({ doc, quoteNo }: { doc: ProposalDoc; quoteNo: string })` rendering sections 3–11 inside `<section className="p-one">` with `data-sec` on each section (`summary`, `heard`, `criteria`, `compare`, `hardest`, `whyUs`, `lowRisk`, `excluded`, `nextStep`) for measuring.

Layout rules (when `hasOnePager(doc)`):
- `.fitt-paper` gets class `p-story` (body 11pt). Page 1: letterhead and parties as today, but the from-block shows company name and presenter only; the subject line; then `ProposalOnePagerPrint`; `.p-one` breaks the page after it.
- Section titles: `สิ่งที่เราได้ยินจาก{meeting.who} ({thaiDateShort(meeting.date)})`, `สิ่งที่{meeting.who}ใช้ตัดสินใจ:` (inline lead), `ใช้ระบบเดิมต่อ หรือเริ่มตอนนี้` (table เรื่อง / ใช้ระบบเดิมต่อ / เริ่มตอนนี้), `งานที่ยากที่สุดของ{customerShort} ระบบทำแบบนี้` (box: `ตัวอย่าง: {title}` + ` — ลองกดได้จริงในเดโม` only when `demoCase` is in `demoReady`, then numbered steps), `ทำไมต้องเป็น {ourShort}` and `เริ่มแบบเสี่ยงน้อย` side by side (bold lead + text), `ไม่รวม: {excludedShort} · รายการทั้งหมดดูหน้า 2`, dashed box `ขั้นต่อไป: {nextStep}`.
- After page 1: `รายละเอียดแต่ละงาน` (points table; a point's `title` bold above its problem), then the full exclusions as `ไม่รวมในเฟสนี้:`; `ขอบเขตงาน` by module in `orderedModules` order with `rolloutLabel` as a right-aligned chip (both editions); `การติดตั้งและบริการ` (service bullets); the walk (full edition only, unchanged); the timeline (full edition only); the price reference; `ขั้นต่อไป` box again; signatures. `สภาพการทำงานในปัจจุบัน` is not printed.
- `tfoot` prints one 7.5pt line: `{brand.name} · {brand.address} · เลขผู้เสียภาษี {brand.taxId}` (parts present only). Ruling: no page numbers — `@page` margin is 0, so there is no margin box to hold them; pages 2+ keep today's repeating letterhead without a "เรียน" line (case #57 keeps the parties out of the repeating header).
- Without page 1 nothing changes.

- [ ] **Step 1: Write the failing tests** (renderToStaticMarkup, invented data):
  - a doc with page 1 contains, in this order, "สรุป", "สิ่งที่เราได้ยินจากคุณมานี", "ใช้ระบบเดิมต่อ หรือเริ่มตอนนี้", "งานที่ยากที่สุดของร้านไม้ดี", "ทำไมต้องเป็น", "เริ่มแบบเสี่ยงน้อย", "ไม่รวม:", "ขั้นต่อไป:", then "รายละเอียดแต่ละงาน", "ขอบเขตงาน", "การติดตั้งและบริการ"; does not contain "สภาพการทำงานในปัจจุบัน".
  - "ลองกดได้จริงในเดโม" appears only when `demoCase` is in `facts.demoReady`.
  - the scope shows the rollout chip "ลำดับแรก" for the first module and lists modules in rollout order.
  - the short edition with page 1 has no "ขั้นตอนที่ 1" (walk) and still has "ขอบเขตงาน".
  - a doc without page 1 renders identical HTML to the same doc before this change (compare with the existing print test's doc: still contains "สภาพการทำงานในปัจจุบัน" when context is set, no "p-story").
  - no "฿" or "บาท" appears in a page-1 render whose facts contain none.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** the component, the ProposalPrint branch and the CSS (`.p-story`, `.p-one`, `.p-one-*`, chip, dashed next-step box, footer line), accent from `--accent`.
- [ ] **Step 4: Run** the new test and `npx vitest run lib/__tests__/proposal-print.test.ts` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(proposal): print the first page and the reference's order`.

### Task 6: Word export

**Files:**
- Modify: `lib/proposal-word.ts`
- Test: `lib/__tests__/proposal-word.test.ts` (add cases)

**Interfaces:**
- Consumes: as Task 5.
- Produces: `proposalDocx` emits, when `hasOnePager(doc)`, the same sections and order as Task 5, page 1 followed by a page break; without page 1, unchanged.

- [ ] **Step 1: Write the failing tests** with `readWord`: the text of a doc with page 1 contains the page-1 titles in order and "รายละเอียดแต่ละงาน" after them; no "สภาพการทำงานในปัจจุบัน"; the demo tag rule as in Task 5; an old doc's text is unchanged (existing tests).
- [ ] **Step 2: Run** `npx vitest run lib/__tests__/proposal-word.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — Expected: PASS.
- [ ] **Step 5: Commit** `feat(proposal): the first page in the Word file`.

### Task 7: The panel — facts, page 1, fit

**Files:**
- Create: `components/studio/ProposalFacts.tsx`, `components/studio/ProposalOnePager.tsx`, `components/studio/useOnePagerFit.ts`
- Modify: `components/studio/Proposal.tsx`

**Interfaces:**
- Consumes: everything above; `/api/proposal/facts`, `/api/proposal`, `/api/proposal-modules`.
- Produces:
  - `ProposalFacts({ doc, edit, readOnly, projectId, projectName, steps, userId })` — section "ข้อมูลจากการคุยกับลูกค้า": "เตรียมคำถาม" (first runs the existing modules writer when `doc.modules` is empty; then posts to `/api/proposal/facts` and merges with `applySuggestions` and `facts.questions`); questions listed at the top with option chips (`answerQuestion`) and a free-text answer; one editor per FACT_FIELDS entry (text, one-per-line lists, rollout rows with module chips from `doc.modules` + when + label, risk rows, meeting who/date, next step who/what), a "ร่างจาก AI — ตรวจก่อน" badge on fields in `drafts`, a "ไม่ใส่" toggle on required fields (adds/removes `declined`); "ยืนยันข้อมูล" calls `confirmFacts` and shows its "ยังขาด" message as a toast on refusal; once confirmed shows "ยืนยันแล้ว โดย {name} {time} (ฉบับที่ {version})".
  - `ProposalOnePager({ doc, edit, readOnly })` — editors for sections 3–11 and the service bullets; the checks list from `onePagerChecks`; the fit line from `useOnePagerFit`.
  - `useOnePagerFit(doc: ProposalDoc): { overMm: number; over: { id: string; lines: number; budget: number }[] } | null` — renders the paper offscreen at A4 width, measures from the sheet top to the bottom of `.p-one` in mm against `PAGE_ONE_LIMIT_MM`, and each `[data-sec]` against `LINE_BUDGETS` via `sectionsOver` (line height = 11pt × 1.55); null when no page 1.
  - `Proposal.draft()` sends `facts: doc.facts` and `modules: doc.modules.map(m => m.name)`; when facts are confirmed it asks for page 1 if `!hasOnePager(doc)`, merges `subject` (only when the subject is empty or the default `ข้อเสนอโครงการ {projectName}`), `onePager` with `applyPhraseRules`, `points` (only when empty), and says how many items were dropped for lack of a source; when not confirmed and page 1 is empty, a toast says "ยืนยันข้อมูลจากการคุยกับลูกค้าก่อน หน้าแรกจึงเขียนได้" and the rest is written as today.

- [ ] **Step 1:** Implement the three files and wire them into the panel (facts above "เนื้อหาข้อเสนอ"; page-1 editor right after it, shown once page 1 exists or facts are confirmed). Hide "สภาพการทำงานในปัจจุบัน" field when page 1 exists.
- [ ] **Step 2: Run** typecheck and `npx vitest run` — Expected: clean, all pass.
- [ ] **Step 3: Browser check** on the dev server with an invented project (no real customer): prepare questions, answer, confirm, write, preview, print to PDF; page 1 fits one A4 page or the fit line names the sections over budget; edit a confirmed fact → confirmation drops. Save screenshots for the guide.
- [ ] **Step 4: Commit** `feat(proposal): the facts section, the first-page editor and the fit check`.

### Task 8: Guide, changelog, release notes

**Files:**
- Modify: `lib/guide.ts` (section `proposal`), `public/guide/` (new pictures), `lib/changelog.ts` (0.140.0)

- [ ] **Step 1:** Update the guide section's intro and steps (ข้อมูลจากการคุยกับลูกค้า → ยืนยันข้อมูล → เขียนข้อเสนอ → ตรวจหน้าแรก → พิมพ์), add a figure of the facts section and one of the printed page 1 with `marks` and legends; sample names only.
- [ ] **Step 2:** Changelog 0.140.0 dated the release day: features (หน้าแรกแบบสรุป 11 ส่วน, ถามก่อนเขียน + ยืนยันข้อมูล, เรียงขอบเขตตามลำดับเปิดใช้ + การติดตั้งและบริการ, ตรวจคำต้องห้าม/พูดเกินเดโม/ตัวเลขราคา, เตือนเมื่อหน้าแรกเกิน 1 หน้า), `guide: "proposal"`.
- [ ] **Step 3: Run** `npx vitest run`, typecheck, and `npx next build --webpack` — Expected: all green.
- [ ] **Step 4: Commit** `docs(guide): the proposal's first page and the facts step (0.140.0)`.
