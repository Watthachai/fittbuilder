# Expense claims as a marketplace system — design

Date: 2026-12-09 · Status: approved by the owner ("จัดไปครับ") · Branch: `feat/expense-module`

## Why

A workspace member built "ระบบจัดการและเบิกจ่ายค่าใช้จ่ายองค์กร (Corporate Expense)" in the studio
(project `4d3bce07…`, template `cem`): employees bring receipts in by upload, LINE or e-mail, an AI
document service reads them, the employee checks the reading against the receipt and submits a
claim, accounting approves it in one step. The owner wants that system in the marketplace
(`/marketplace`, `/erp`) beside HR, purchasing–sales, accounting and the ISO systems, so a buyer can
try it and take it into a project like any other system.

## Decisions taken with the owner (2026-12-09)

1. **A new system card, "เบิกค่าใช้จ่าย"**, not a page inside an existing system.
2. **It reads the HR employee register** (`employee`, owned by `pa`). One list of people across the
   ERP — a claim's claimant is a person in the register, not a second staff list.
3. **Every demo login can file a claim; the accounting login also sees the approval queue.**
4. **Real AI reading in the marketplace, key on our server.** The AI Document Service key is a
   FITT Builder server secret (`DOCSERVICE_API_KEY`), never in any code a browser receives. Only a
   person signed in to FITT Builder gets a real reading, under a daily cap; anyone else gets the
   sample reading, told why.

## Findings that shape it (from reading the project, 2026-12-09)

- The project cannot be copied in: it is a standalone app with its own look and state, 24 of its 63
  source files are never reached, the document-service key is hard-coded in three files, and its own
  project id is baked into five request URLs (every copy would call through the original project's
  API connection). So the system is **rebuilt on the marketplace's shared kit** (`demo/modules/ui.tsx`,
  `kit.tsx`), keeping its screens and its rules.
- Gaps in the original that the port closes, because they are the system's own promises: the
  uploaded file is never shown (the viewer draws a made-up receipt from the numbers), there is no
  raw-reading view, editing a draft logs "created" again, and a real file's duplicate fingerprint is
  its name plus size (rename it and it submits twice).
- The AI Document Service contract (from the project's code, to be confirmed on the first real call):
  `POST https://aidocument.digitalvalue.co.th/api/v1/analyze`, multipart field `files`,
  `Authorization: Bearer <key>`, optional `Idempotency-Key`. 200 → `{ request_id, job_id, status:
  "completed", data: { merchant_name, receipt_number, receipt_date, currency, subtotal, tax_amount,
  total_paid, payment_method, items: [{ name, quantity, unit_price, line_total }], additional_fields:
  [{ section, label, value }] } }`; 202 → `{ status: "processing", status_url }`, polled with GET
  until 200 (honouring `Retry-After`); errors → `{ error: { code, message, retryable } }`, 429 code
  `DAILY_INFERENCE_BUDGET_EXHAUSTED`. Amounts are baht as decimals.

## What is built

### 1. The system and its two modules (`lib/modules`)

The unit of permission in `/erp` is the module (`app/erp/session.ts`), so "everyone files, accounting
approves" is two modules in one family — the same way HR splits personnel from payroll.

- `ModuleFamily` gains `"expense"`; `SYSTEM_NAMES.expense = "เบิกค่าใช้จ่าย"`; `FAMILY_ORDER` puts it
  after `finance` (it needs only `employee`, which an earlier family owns, so the order stays
  dependency-safe). `FAMILIES` gets its blurb.
- **`ex` — เบิกค่าใช้จ่าย** (employee side). `tier: "base"`, `icon: "Receipt"`, `sapCode: "FI-TV"`,
  `provides: ["expenseClaim", "expenseReceipt"]`, `needs: ["employee"]`, `hasOverview: true`.
  keyFeatures (= its sections, in order): `ใบเบิกค่าใช้จ่าย`, `กล่องรับใบเสร็จ`,
  `อ่านใบเสร็จด้วย AI`, `ช่องทาง LINE และอีเมล`.
- **`exa` — ตรวจและอนุมัติค่าใช้จ่าย** (accounting side). `tier: "base"`, `icon: "ClipboardCheck"`,
  `provides: []`, `needs: ["expenseClaim", "expenseReceipt", "employee"]`, `hasOverview: true`.
  keyFeatures: `คิวรออนุมัติ`, `ใบเสร็จรอมอบหมาย`, `ประวัติการทำรายการ`, `สรุปค่าใช้จ่าย`.
- Prices (owner can change): `ex` 10 days, 4,000 baht/month MA; `exa` 6 days, 2,500 baht/month —
  in line with TM (8 / 3,500) and PA (9 / 3,500).
- `MODULE_ICONS` gains `Receipt` and `ClipboardCheck`. `build` text names every keyFeature (the
  coverage test holds it).
- `app/erp/session.ts`: `ex` added to every role; `exa` to `admin` and `acct`.
- `app/erp/screens.ts`: `ex` and `exa` screens.

### 2. Data and rules (`demo/modules/ex/data.ts`, pure, tested)

In-memory records like every module, changed only through named actions wrapped in `commit`.
Money is integer satang everywhere; shown as baht with two decimals.

- **Receipt** — `no`, file (`name`, `type` PDF/JPEG/PNG, `size`, `url` for display), `fingerprint`,
  `channel` (`อัปโหลด` | `LINE` | `อีเมล`), `senderEmail?`, `ownerId` (employee id, or null),
  `status` (`รอมอบหมาย` | `รอสร้างใบเบิก` | `ใช้แล้ว`), `receivedAt`, `assignedBy?`, `reading?`.
- **Reading** — `origin` (`AI` | `ตัวอย่าง`), merchant, receipt number, date, total (satang), items
  (name, qty, unit price, amount — satang), extra fields (section, label, value), `needsReview`
  (field names), `raw?` (what the service returned), `requestId?`.
- **Claim** — `no` (`EXP-YYMM-NNNN` from `TODAY`), `employeeId`, date, merchant, category (the five
  of the original: ค่าเดินทาง, ค่าอาหารและรับรอง, ค่าอุปกรณ์สำนักงาน, ค่าบริการและซอฟต์แวร์,
  เบ็ดเตล็ด), purpose, `receiptNo`, items, total, `status` (`ร่าง` | `รออนุมัติ` | `อนุมัติแล้ว`),
  `createdAt`, `submittedAt?`, `approvedBy?`, `approvedAt?`.
- **Audit entry** — claim no, action (`สร้าง` | `แก้ไข` | `ส่ง` | `อนุมัติ`), actor, time, note.
- Rules (each a test):
  - upload accepts PDF/JPG/JPEG/PNG up to 10 MB; anything else is refused with the reason;
  - a real file's fingerprint is the SHA-256 of its bytes (renaming does not change it); samples
    carry fixed fingerprints;
  - LINE: an employee whose LINE is not linked cannot send — refused with "เชื่อมบัญชี LINE ก่อน";
    linking is an action;
  - e-mail: one receipt per attachment; the sender is matched to an employee's e-mail in the
    register, otherwise the receipts wait in `รอมอบหมาย`; assigning sets owner, `รอสร้างใบเบิก`,
    who assigned and when;
  - a claim is submitted only with date, merchant, category, purpose, a receipt, at least one item
    and a total above 0 — each refusal says which;
  - a claim cannot be submitted while another claim with the same receipt fingerprint is
    `รออนุมัติ` or `อนุมัติแล้ว`; the refusal names that claim; drafts may share;
  - submitting marks the receipt `ใช้แล้ว`; approving needs `รออนุมัติ`, records approver and time,
    and leaves the queue; approved and submitted claims are read-only;
  - an item's amount is what the receipt says; its unit price is derived (`round(amount / qty)`),
    so 3 items totalling 100.00 store 10,000 satang and show 33.33 each; changing qty keeps the
    amount;
  - the audit trail logs `สร้าง` once, `แก้ไข` on every later save, then `ส่ง`, `อนุมัติ`.
- Seed: claims in every status for several employees, receipts from each channel, two employees
  with LINE linked, one unassigned e-mail receipt — enough that every screen opens non-empty.
  The approver is the register's accounting officer (resolved from `pa` data at build time).

### 3. The screens

On the shared kit (PageHead, Tabs, DataTable, FormModal/Drawer, Badge, StatStrip, charts, notify),
Thai only, lucide icons, light and dark like the other modules.

`ex`:
- **Acting employee** — the module's page head carries "ทำรายการในนามของ" (an employee from the
  register), as the original's user switcher did: the inbox, "my" claims and LINE sends are that
  person's. The `/erp` login is not mapped to an employee (a taken project has no login). My call.
- **Overview** — amounts by status, receipts waiting for a claim, recent claims, LINE status.
- **ใบเบิกค่าใช้จ่าย** — claims with status filter and claimant filter, open a claim (read-only
  detail with its receipt and audit trail), edit a draft, start a new claim.
- **Claim form (split view)** — left: the receipt itself (the real image, or the PDF in an embedded
  viewer; samples drawn as a receipt) with zoom, rotate and "เปลี่ยนไฟล์"; right: claimant (from the
  register), fields with "โปรดตรวจทาน" on what the reading flagged, the reading's origin (AI /
  sample), items table in baht, total, the duplicate alert, "บันทึกร่าง" and "ส่งใบเบิก".
  Two columns from 1024 px, stacked below.
- **กล่องรับใบเสร็จ** — every receipt of the chosen employee with a thumbnail, channel and status;
  tabs per channel; "สร้างใบเบิก" from a receipt.
- **อ่านใบเสร็จด้วย AI** — drop or pick a file (instant preview) or one of three sample receipts
  (full tax invoice, a rounding case, a faded one — drawn by a component, not image files), "อ่านด้วย AI", then the result: merchant,
  number, date, total, items, extra fields, a raw-data toggle, flagged fields; "สร้างใบเบิกจากผลอ่าน".
  When AI is not available it says why (not signed in / no AI in this project / daily cap) and
  uses the sample reading for samples, or lets the person fill the claim by hand for a real file.
- **ช่องทาง LINE และอีเมล** — the two intake flows drawn as diagrams, link LINE for an employee,
  "จำลองส่งผ่าน LINE", "จำลองอีเมลจากพนักงาน (2 ไฟล์แนบ)", "จำลองอีเมลจากผู้ส่งที่ไม่รู้จัก".

`exa`:
- **Overview** — queue count and amount, oldest waiting, unassigned receipts, approved this month
  by category.
- **คิวรออนุมัติ** — submitted claims; review in a read-only split view; approve after a confirm.
- **ใบเสร็จรอมอบหมาย** — unassigned e-mail receipts with preview and sender; assign to an employee.
- **ประวัติการทำรายการ** — every audit entry, filter by claim and action.
- **สรุปค่าใช้จ่าย** — approved amounts by category, department and month; CSV export.

### 4. Reading a receipt for real (`POST /api/erp/receipt-reading`)

- Multipart field `file`. `runtime = "nodejs"`.
- Signed-in FITT Builder user (Supabase `auth.getUser()`), else 401 `{ code: "SIGN_IN" }`.
- `DOCSERVICE_API_KEY` missing → 503 `{ code: "NO_KEY" }`.
- PDF/JPEG/PNG up to 10 MB, else 400 / 413.
- Caps: 20 readings per user per Bangkok day, 300 for everyone together, counted from
  `fittbuilder_receipt_readings`; past either → 429 `{ code: "DAILY_CAP" }`. Rate limit 10/min per IP.
- Sends the file to the service with the server key and `Idempotency-Key` = SHA-256 of the file, so
  a retry of the same file is the same request. 202 is polled server-side (Retry-After, at least
  1 s) for up to 120 s, then 504. The service's 429 → 429 `{ code: "PROVIDER_BUDGET", retryAfter }`;
  any other failure → 502 with the service's code and message.
- 200 → `{ reading, raw, requestId }`, the reading normalised by a pure function
  (`lib/receipt-reading.ts`): baht → satang, missing qty → 1, missing line total → qty × unit,
  `needsReview` lists merchant/date/total when absent and `รายการ` when the items do not add up to
  the total.
- One log row per call that reached the service: user, time, HTTP status, milliseconds, bytes, type.
  No file, no key, no reading.
- Migration `0073_receipt_readings.sql`: the table, an index on `(user_id, created_at)`, RLS on with
  no policies (server-only via the admin client).

### 5. How the module gets the reader

`ScreenProps` (app/erp/screens.ts) gains `readReceipt?: ReceiptReader`, a type owned by
`demo/modules/ex/reader.ts` (`(file: File) => Promise<ReaderAnswer>`, where the answer is a reading
or a reason). `ModuleView` passes the product's reader, which posts to the route above. A project
taken from the marketplace runs the module in the WebContainer with no reader passed: the module
says AI reading is not connected in that project and works with sample readings and hand entry; its
PRD section says the real system reads receipts through the AI Document Service on the server, so
CRN builds that part for real.

## Not in this change

- Returning or rejecting a claim, multi-level approval, paying the claim, posting to the ledger
  (`fi`) — the original has none of them; posting would make the system need the whole accounting
  chain.
- Real LINE / e-mail intake (simulated, as in the original).
- Real AI inside a taken project's preview (needs a per-project entitlement — the shape the owner's
  later BRD draft describes) — follow-up.
- Changing the original studio project; its key exposure is reported to the owner separately.

## Anti-goals

- The document-service key in any file a browser can load.
- A module that needs the network to open: it must work fully in a taken project's WebContainer.
- A second list of employees.

## Tests (vitest)

- `modules-ex-actions.test.ts`: every rule in §2 through the actions (expected figures from the
  rules, not from the code).
- `receipt-reading.test.ts`: normalisation (baht → satang, nulls, needsReview), the Bangkok-day cap
  arithmetic, the idempotency key, the route's refusals with the network and the database stubbed.
- Existing catalogue tests pick the family and modules up: coverage (keyFeatures in source and in
  `build`), families (every need satisfied, order dependency-safe), source sync, icons, compose.
- Manual, on the real service once the key is set: a real receipt read end to end in `/erp`;
  signed-out sample; the module in a taken project.

## Release

- Owner provides the AI Document Service key; it is set as `DOCSERVICE_API_KEY` on the Cloud Run
  service and in `.env.local` (never in git, never echoed).
- Migration 0073 applied to production with the owner's OK; push with the owner's OK.
- Version 0.134.0 (feature), changelog entry. The marketplace guide section is unchanged (how the
  marketplace is used does not change).

## Change, 2026-12-09 (later, with the owner)

The owner wants AI reading to work the same in a project taken into the studio,
and first asked for the key hard-coded in the module. Two findings changed that:
the AI document service answers browsers only on fitt-builder.fittbsa.com (CORS),
so a project's preview (*.webcontainer-api.io) must go through our server anyway;
and the repository is public on GitHub, so a hard-coded key would be published.
The owner chose: **the server attaches the key, no sign-in needed.**

- `/api/erp/receipt-reading` takes no sign-in, answers any origin (CORS), and
  attaches `DOCSERVICE_API_KEY` (Cloud Build trigger `_DOCSERVICE_API_KEY`).
- Quota: 20 readings per address and 300 overall per 24 hours, on the existing
  rate limiter. No table, so migration 0073 is dropped.
- The module owns its reader (`demo/modules/ex/reader.ts`): an absolute address
  the studio retargets on mount (`lib/asset-retarget.ts`); the product passes a
  same-origin reader. Taken projects read for real; the "not connected" path is gone.
