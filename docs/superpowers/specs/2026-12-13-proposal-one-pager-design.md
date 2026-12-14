# Proposal: a first page the decision-maker reads in three minutes

## Why

The owner wants the proposal (ข้อเสนอโครงการ) to make customers understand more and feel
that we genuinely help them. Today's proposal tells the customer what we built: the
situation before, a table of what the system does, then a walk through every screen.
The owner brought two references (13 Dec 2026):

- **Proposal Agent Spec** (Digital Value, draft v1, 9 Dec 2569): a 6-agent pipeline that
  makes every proposal score at least 80 on rubric A–G before a customer sees it, with a
  first-page template of 11 sections, each with a line budget and a data source.
- **A real proposal made with that method** (5 pages): page 1 is a one-page summary in
  the customer's own words; page 2 is the problem / what the system does / outcome
  table; pages 3–5 are the scope in rollout order, installation and service, exclusions,
  next step and signatures.

Pages 2–5 of the reference already exist in FITT Builder almost as they are. What is new
is page 1, and the facts page 1 needs: what the customer said, what they decide on,
why now, which demo case they can really press, and how we answer what worries them.

The reference proposal is a real customer's document. It is read as a pattern only:
nothing of it (names, numbers, address, wording) goes into code, samples, tests or the
guide. Samples use invented data.

## Decisions taken with the owner

- **Approach ก first, then ข** (13 Dec). ก: change the document and have the AI write
  page 1 from facts a person has confirmed, after a short round of questions. ข: an
  independent reviewer that scores the proposal on rubric A–G before it is sent.
  ค (the whole 6-agent system with CRM and monthly learning) is not built now.
- **Page 1 carries all 11 sections of the reference template**, in its order, with its
  line budgets ("หน้าแรกครบตามเอกสารเขา").
- **FITT Voice transcripts are for tomorrow's meeting.** Until FITT Voice sends a
  timestamped transcript, the meeting summaries it already delivers (getProjectVoiceContext)
  are used only to draft suggested answers a person must confirm — never as facts.

## Approaches considered

| | What | Trade-off |
|---|---|---|
| **ก (chosen, first)** | Facts step + new page 1 + reordered later pages, inside the studio's proposal panel | Fastest, works for every project now; no score yet |
| **ข (chosen, second)** | ก + "ตรวจก่อนส่ง": rubric A–G v2, 3 independent runs, median | Three model calls per check; slower and costs more per proposal |
| ค (not now) | All 6 agents, timestamped evidence, CRM webhooks, learning from won/lost | Needs FITT Voice transcripts and a decision on where the screens live (FITT BSA or Builder); most of it is not FITT Builder's |

## The flow (in the studio's "ข้อเสนอโครงการ" panel)

1. **ข้อมูลจากการคุยกับลูกค้า** — a new section above the content. "เตรียมคำถาม" reads
   BRD/PRD, the FITT Voice summaries, the screens and the organisation context, then:
   - fills empty fields with suggested values, each marked **ร่างจาก AI — ตรวจก่อน**;
   - asks what it still cannot know, at most 7 questions per round, with options where
     possible and one line on why it asks. Answering a question writes the field.
2. A person checks, edits, and presses **ยืนยันข้อมูล**. It is refused while a required
   field is empty and not declined, or while any field is still an unreviewed AI draft.
   It records who and when, and bumps the facts version.
3. **เขียนข้อเสนอ** writes page 1, the page-2 rows, the module rollout labels and the
   installation-and-service bullets from the confirmed facts only (plus BRD/PRD and the
   screens for what the system does). It fills only empty parts, as the button does today.
4. Code checks the result (below) and the panel shows what it found.
5. (ข) **ตรวจก่อนส่ง** scores the proposal and lists what to fix first.

## Deal facts

Stored on the proposal (`ProposalDoc.facts`), in the same `payload` jsonb of
`fittbuilder_project_proposals` — no migration. `parseProposal` gives an empty set to
documents saved before this.

| field | Thai label | required | rule |
|---|---|---|---|
| `meeting` `{ who, date }` | คุยกับใคร เมื่อไร | yes | heads section 4: "สิ่งที่เราได้ยินจาก {who} ({date})" |
| `heard[]` | สิ่งที่ลูกค้าพูด | yes, 1–3 | the customer's words; never something our team said |
| `criteria[]` | สิ่งที่ลูกค้าใช้ตัดสินใจ | yes | short phrases |
| `currentSystem` | ระบบที่ใช้อยู่ตอนนี้ | yes | |
| `numbers[]` | ตัวเลขที่ลูกค้าพูดเอง | no | kept as said; never rounded or computed |
| `deadline` | ทำไมต้องตอนนี้ | yes | a time pressure that came from the customer |
| `demoReady[]` | เดโมเคสที่ลูกค้ากดได้จริง | yes, may be declared none | asked case by case, never "is the demo ready" |
| `whyUs[]` | ทำไมต้องเป็นเรา | yes | evidence, not slogans |
| `rollout[]` `{ modules[], when }` | ลำดับเปิดใช้ | yes | modules are `doc.modules` names; every module in exactly one step |
| `pricingModel` | รูปแบบราคา | yes | e.g. บริการรายเดือน; no figures |
| `pricingTerms` | เงื่อนไข | no | no figures |
| `risks[]` `{ raised, answer }` | ความกังวลที่ลูกค้ายก และคำตอบของเรา | each raised one needs an answer | |
| `names[]` | ชื่อที่ใช้ในเอกสารได้ | yes | one name per thing |
| `forbidden[]` | คำหรือข้อมูลที่ห้ามใส่ | no | e.g. ตัวเลขกำไร |
| `phraseRules[]` `{ from, to }` | เปลี่ยนคำ | no | applied by code after writing |
| `nextStep` `{ who[], what }` | ขั้นต่อไป | yes | |
| `declined[]` | เลือกไม่ใส่ | — | a required field the person chose to leave out; the reviewer reads it as a choice, not a gap |
| `drafts[]` | — | — | fields still holding an unreviewed AI suggestion |
| `version`, `confirmedBy`, `confirmedAt` | — | — | set by ยืนยันข้อมูล |

Exclusions stay in the existing `doc.excluded` (one source for page 1, page 2 and the scope).

Question rules (from the spec's fact gate): every raised risk gets a question on how we
answer it; demo questions are per case; the model never proposes an answer to a field the
person declined; a thing gets one name.

Details settled while reading this as the builder (my calls):

- Rollout needs modules. When `doc.modules` is empty, "เตรียมคำถาม" first runs the existing
  scope-by-module writer (lib/proposal-modules), then asks.
- Demo-case options are the project's screens and recorded journey steps; a typed case is
  allowed.
- Open questions are kept in `facts.questions[]` until answered, so closing the panel loses
  nothing.
- Anyone who may edit the project may answer and confirm. Editing a confirmed field
  un-confirms the facts; they are confirmed again before page 1 is rewritten.
- "เขียนข้อเสนอ" writes the screen manual as today whatever the facts. Page 1, the page-2
  rows, the rollout labels and the service bullets are written only from confirmed facts;
  without them the panel says "ยืนยันข้อมูลจากการคุยกับลูกค้าก่อน หน้าแรกจึงเขียนได้" and the
  rest is written as today.
- `sources` name fact fields by key and index (e.g. `heard.0`, `risks.1`).
- The reviewer uses the writer's model at its highest thinking level; its Q1 persona is
  "ผู้ร่วมตัดสินใจที่ไม่ได้อยู่ในประชุม".

## Page 1 — the 11 sections

One A4 page, body 11pt. Fields the writer produces are stored as `doc.onePager`
(structured, not HTML). Section titles in `{}` take the deal's names.

| # | section | lines | from | rule |
|---|---|---|---|---|
| 1 | หัวกระดาษ | 3 | the document | logo, เลขที่, วันที่, customer block, our company and presenter; our address moves to the footer |
| 2 | เรื่อง | 1 | modules | what the system does + "ที่ออกแบบจากวิธีทำงานของ {ลูกค้า}"; fills `doc.subject` when empty |
| 3 | สรุป | 2 | deadline, rollout | the customer's change first, then what we propose |
| 4 | สิ่งที่เราได้รับฟังจาก {who} ({date}) | 5 | heard | 3 bullets: the customer's points, worded as complete sentences |
| 5 | สิ่งที่ {who} ให้ความสำคัญ | 1 | criteria | one flowing line, "และ" before the last |
| 6 | เทียบระหว่างใช้วิธีเดิมต่อไป กับเริ่มใช้ระบบตอนนี้ | 9 | currentSystem, deadline, numbers | table of 3 rows: หัวข้อ / ถ้าใช้วิธีเดิมต่อไป / เมื่อเริ่มใช้ระบบใหม่ |
| 7 | งานที่ยากที่สุดของ {ลูกค้า} และระบบช่วยได้อย่างไร | 5 | demoReady | one example in 3 steps; "ทดลองใช้ได้จริงในเดโม" only when the case is in demoReady |
| 8 | ทำไมต้องเป็น {เรา} | 7 | meeting + whyUs | 4 points, bold lead + rest; no advertising words. The first is always that we design the system around the customer's way of working, with evidence from this deal (sources `meeting` + heard/demoReady); the other 3 from whyUs |
| 9 | เริ่มต้นได้โดยมีความเสี่ยงน้อย | 7 | pricingModel/Terms, rollout, risk answers | 4 points; no price, says the details are in the quotation |
| 10 | ไม่รวมในข้อเสนอนี้ | 1 | excluded | 2 main items (names only) + "(รายการทั้งหมดอยู่ในหน้า 2)" |
| 11 | ขั้นตอนถัดไป | 2 | nextStep, demoReady | who meets, what they see; "ลอง" only for demoReady cases |

Sections 8 and 9 sit side by side, as in the reference; with 4 points each they
share one row, so section 8 has section 9's 7 lines.

**Wording (owner, 2026-12-14):** the whole page reads polite and complete, not
clipped — the writer writes full sentences with connecting words and keeps each
item inside a word budget (a full line ≈ 16 words; half-width columns 12 words per
point), and the fixed labels are the polite forms above, defined once
(`pageOneLabels`) for the paper, the Word file and the reviewer's copy. Budgets are
in words, not characters: character limits made the model count in its thinking and
run out of answer tokens (3/3 runs stopped at MAX_TOKENS). Measured on the invented
sample: before 272–277 mm (5 runs); after 261–277 mm (12 runs), all with 4 points,
the custom-design point first. Page 1 prints only when
`doc.onePager` has content; a proposal without it prints exactly as today.

### Fitting one page

The print preview measures page 1 as rendered. Over one page, the panel says by how many
millimetres and which sections are over their line budget, so the person (or another
"เขียนข้อเสนอ" on emptied sections) can cut. The font is never shrunk to fit. Thai line
breaks must not split names or units (a small no-break word list, as the spec's renderer
has); no zero-width spaces, no characters the print font lacks (e.g. →).

## Pages after the first

When page 1 exists the order is the reference's:

- **Page 2 — รายละเอียดแต่ละงาน**: the existing problem / feature / outcome table, rows in
  rollout order, then the full exclusions list. "สภาพการทำงานในปัจจุบัน" is not printed —
  page 1 says it.
- **ขอบเขตงาน**: the existing scope by module, in rollout order, each module headed by a
  label from its rollout step (e.g. ลำดับแรก, เปิดใช้งานพร้อม{module}, or its `when`).
- **การติดตั้งและบริการ** (new): 2–4 bullets the writer makes from pricingModel/Terms and
  the risk answers about installation, hosting and service.
- The screen walk, the timeline from the quotation and the price reference, as today
  (the walk stays optional).
- **ไม่รวมในเฟสนี้**, **ขั้นต่อไป**, signatures.
- Pages 2+ use the compact header (title, เลขที่, วันที่, เรียน); every page carries the
  footer with our company, address, tax id and หน้า x / y.

**ฉบับย่อ** becomes the reference's shape: page 1, page 2, the scope, installation and
service, exclusions, next step, signatures — no screen walk, no timeline block.

The Word export follows the same content and order, page 1 first with a page break after
it. The fit check applies to the printed PDF only.

## Checks by code after writing

Run after every "เขียนข้อเสนอ" and on every edit; shown as a list in the panel, none blocks printing:

- a word from `forbidden` appears → **ห้ามใส่**;
- `phraseRules` are applied (the text is changed, and the panel says so);
- "ลอง" outside a demoReady case → **พูดเกินเดโม**;
- a figure that looks like money on page 1 (บาท, ฿, amounts) → **มีตัวเลขราคา**;
- absolute words "ทุก", "ครบวงจร", "เสร็จแล้ว", "ไม่มีปัญหา" → **คำกว้าง ตรวจหลักฐาน**;
- a module in no rollout step, or a page-1 claim with no page-2 row → **ไม่ครบ**.

The writer returns, per item, the fact fields it used (`sources`). An item with no source
is dropped and logged, as the spec's writer rule says.

## ข — ตรวจก่อนส่ง

- Reads the proposal as printed text (same order as the paper), the confirmed facts
  including `declined`, and the project's quotation when there is one.
- Rubric v2 from the spec, weights summing to 100: A เข้าใจลูกค้า 15 · B ปัญหาไปทางแก้ 15 ·
  C ผลลัพธ์พิสูจน์ได้ 10 · D อ่านเข้าใจเอง 10 · E ซื่อตรง 15 · F1 ความคุ้ม 10 ·
  F2 ความเสี่ยงต่ำ 10 · G ทำไมเรา ทำไมตอนนี้ 15. Each 0–5 with a quoted sentence; no quote → at
  most 2. Points = score ÷ 5 × weight. E issues by severity: critical (E ≤ 1, cannot be
  ส่งได้), major −1 each, minor −0.5 each up to −1. Declined items are named as risks, not
  deducted again in F.
- Questions: Q1 — as a co-decision-maker who was not in the meeting, reading page 1 for
  2–3 minutes, would you go to the next step? Q2 — with the quotation open, is the price
  acceptable against what page 1 promised? ("ตอบไม่ได้" without a quotation.) Q3 — five
  questions they will ask on demo day (not scored).
- Three independent runs; per-criterion median; a total spread over 5 points shows
  **ควรให้คนอ่านอีกรอบ**; a critical E issue found by any run counts.
- Verdict: **ส่งได้** (≥ 80, no criterion < 3, no critical, Q1 and Q2 "ไป" or Q2 unanswerable
  for lack of a quotation) · **แก้ก่อนส่ง** (60–79, or a criterion < 3 with total ≥ 60) ·
  **เขียนใหม่** (< 60) · **กลับไปคุยลูกค้า** (A < 3, or B/F2 needs the customer's own answer).
- Shows the score per criterion with its quotes, the top 3 fixes and the predicted
  questions. Stored with the proposal with the revision it read; marked out of date once
  the proposal changes. No automatic rewrite loop — the person fixes, then checks again.
- A run never sees earlier scores or the writer's notes.

## Non-goals

Timestamped evidence (spec agent 1), the consistency agent (code checks cover the
measurable part), learning from won/lost deals (agent 6), CRM statuses, the automatic
revision loop, Claude models and the Paperclip workflow, FITT Voice transcript intake.

## Anti-goals

- A page 1 that promises a demo case nobody can press.
- Any price figure in the proposal; the quotation owns money.
- AI-suggested facts printed without a person confirming them.
- A real customer's data in samples, tests or guide pictures.
- Shrinking the font to make page 1 fit.

## Constraints

- Gemini through lib/gemini, as every FITT Builder writer; usage recorded with kind
  `proposal` (facts, writer) and `proposal_review` (ข).
- No new table: facts, page 1 and the last review live in the proposal payload.
- UI text Thai; the release updates /guide section `proposal` (pictures with sample data)
  and its changelog entry names `guide: "proposal"`.

## Left to the builder

The exact field components in the panel, how questions are laid out, the measuring method
for page 1, the no-break word list's home, prompt wording within the rules above, and how
the review is displayed.

## Addendum 2026-12-14 — the whole paper like the owner's "PRP-0001 ฉบับเต็ม ร่าง v20"

The owner made a 6-page proposal outside FITT Builder (v20) and asked for the paper
to come out like it ("ปรับตามเขาเลย"), keeping the 2026-12-14 first-page changes
(4 reasons why us, polite labels, the excluded line on page 1), and with its page 3
("หน้านี้ต้องมีครับ"). Approved 2026-12-14 ("จัดเลยครับ").

Layout (story papers only; papers without a first page print as before):
- Letterhead: เลขที่ · วันที่ on one line. Under it, on every page, a running line
  "เรียน : {attn} · {customer}" with an accent rule. A table header cannot differ on
  page one, so page one's parties block drops เรียน/ชื่อ (the running line says them)
  and keeps ที่อยู่ · โทร. on the left, our company and the presenter on the right.
- Footer in the page margin (named page + margin boxes, Chrome 131+): page one
  "{brand} · {address} · เลขผู้เสียภาษี …", other pages "{brand} · {tagline}", and
  "หน้า x / y" on the right of every page. The Word file does the same with a
  different first-page header and footer and page fields.
- รายละเอียดแต่ละงาน: a green check before each outcome.
- Page 3 "ระบบเดียว ที่โตไปกับ{customer}" (`doc.growth`, null = not printed): box 1
  "เปิดใช้ N โมดูล [เฟสแรก]" (an optional "เริ่มต้น" row + modules, prefilled from the
  rollout), box 2 "ต่อยอดด้วย AI [รวมในค่ารายเดือนแล้ว]" and box 3 "ปรับให้ตรงหน้างาน
  [รวมในค่ารายเดือนแล้ว]" from company defaults (v20's wording minus "สร้างอาวุธลับ…",
  an advertising line the reviewer scores down), box 4 "เพิ่มโมดูลใหม่ [เมื่อพร้อม]"
  typed per deal, the centre hexagon "คลังข้อมูล ความรู้ธุรกิจ / Business Data
  Platform", the banner, and — only when "ติดตั้งบนเครื่องลูกค้า" is set with users and
  price — the hardware strip, which also prints "สิ่งที่ลูกค้าต้องจัดเตรียม: …" at the end.
- ขอบเขตงาน: an intro line "ระบบ N ฝ่าย ได้แก่ … เรียงตามลำดับการเปิดใช้งาน", module
  titles "งานขาย (Sales)" from "Module: Sales (งานขาย)", การติดตั้งและบริการ as the
  next numbered scope section, then one "ไม่รวมในเฟสนี้:" line (no separate list, no
  line under the detail table), "สิ่งที่ลูกค้าต้องจัดเตรียม:", the next step, signatures.
  The price section prints only when a quotation number is linked.
