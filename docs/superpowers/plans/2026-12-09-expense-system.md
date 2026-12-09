# Expense System (marketplace) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add "เบิกค่าใช้จ่าย" to the marketplace as a system of two modules (`ex` employee side, `exa` accounting side) on the shared kit, with real AI receipt reading through a server route that holds the key.

**Architecture:** Module code lives in `demo/modules/ex|exa/` (rendered natively in `/erp`, shipped as text into WebContainer projects via `npm run modules:sync`). Records and rules are pure functions over in-memory arrays (`commit`). The AI reading is `POST /api/erp/receipt-reading`: pure rules in `lib/receipt-reading.ts` with injected deps, network in `lib/receipt-reading-send.ts`; the module receives a `readReceipt` function through `ScreenProps` only in the product.

**Tech Stack:** Next.js 16 route handlers, React 19 client components, Tailwind v4, Supabase (admin client), vitest.

**Spec:** `docs/superpowers/specs/2026-12-09-expense-system-design.md`

## Global Constraints

- All UI text Thai; lucide icons only; shared kit components (`../ui`, `../kit`), light and dark.
- Money is integer satang in every record and calculation; shown as baht with 2 decimals.
- Files accepted: PDF, JPG, JPEG, PNG; at most 10 MB (`10 * 1024 * 1024` bytes).
- Categories exactly: ค่าเดินทาง, ค่าอาหารและรับรอง, ค่าอุปกรณ์สำนักงาน, ค่าบริการและซอฟต์แวร์, เบ็ดเตล็ด.
- Claim statuses `ร่าง` → `รออนุมัติ` → `อนุมัติแล้ว`; receipt statuses `รอมอบหมาย` | `รอสร้างใบเบิก` | `ใช้แล้ว`; channels `อัปโหลด` | `LINE` | `อีเมล`; audit actions `สร้าง` | `แก้ไข` | `ส่ง` | `อนุมัติ`.
- Claim number `EXP-YYMM-NNNN` from `TODAY` (`2026-09-22` → `EXP-2609-0001`…).
- Approver: employee id 2 (วิภาดา ศรีสุข, ฝ่ายบัญชี) from `../pa/data`.
- Server: key from `process.env.DOCSERVICE_API_KEY` only; caps 20 per user and 300 overall per Asia/Bangkok day; 10 req/min per IP; poll at most 120 s.
- Module files import nothing outside `demo/modules/` (they must run in a WebContainer project).
- After any change under `demo/modules/`: `npm run modules:sync`.
- Typecheck: `npx next typegen && npx tsc --noEmit --incremental false`. Tests: `npx vitest run`.

## Review Focus

1. A signed-out visitor in `/erp` presses อ่านด้วย AI — must get "เข้าสู่ระบบ…" (401 JSON), not a login-page redirect parsed as an error → route path added to `PUBLIC_PREFIXES`; route test "refuses a signed-out caller".
2. A PDF receipt — the preview, the claim form and the review must show the PDF itself (embedded viewer on an object URL), never a blank box → manual check in Task 7 with a real PDF.
3. The service answers 202 and never finishes — the route must give up at 120 s with 504 and the UI must offer retry → test "gives up on a job that never finishes" (Task 2).
4. A reading whose items do not add up to the receipt total (discount lines, rounding) — flagged `รายการ` for review, and the claim keeps the items the person corrects → test in Task 1 and Task 3.
5. The same receipt renamed and uploaded again — fingerprint is the file's bytes, so the second claim is refused at submit → test in Task 3.

---

### Task 1: Reading types and normalisation (pure)

**Files:**
- Create: `demo/modules/ex/reader.ts`, `lib/receipt-reading.ts`
- Test: `lib/__tests__/receipt-reading.test.ts`

**Interfaces:**
- Produces (`demo/modules/ex/reader.ts`):
  - `type ReadingItem = { name: string; qty: number; unitSatang: number; amountSatang: number }`
  - `type ExtraField = { section: string; label: string; value: string }`
  - `type Reading = { origin: "AI" | "ตัวอย่าง"; merchant: string; receiptNo: string; date: string; totalSatang: number; items: ReadingItem[]; extra: ExtraField[]; needsReview: string[]; raw?: unknown; requestId?: string }`
  - `type ReaderFailure = "SIGN_IN" | "NO_KEY" | "DAILY_CAP" | "PROVIDER_BUDGET" | "TIMEOUT" | "FAILED"`
  - `type ReaderAnswer = { ok: true; reading: Reading } | { ok: false; reason: ReaderFailure; message: string; retryAfter?: number }`
  - `type ReceiptReader = (file: File) => Promise<ReaderAnswer>`
- Produces (`lib/receipt-reading.ts`):
  - `toReading(body: unknown): Reading` — reads `body.data`, `body.request_id`
  - `sha256Hex(bytes: Uint8Array): Promise<string>`
  - `bangkokDayStart(now: Date): Date`
  - `USER_DAILY_CAP = 20`, `ALL_DAILY_CAP = 300`, `capVerdict(user: number, all: number): "ok" | "user" | "all"`

- [ ] **Step 1: Write the failing tests**

```ts
describe("toReading", () => {
  it("turns baht into satang and keeps the receipt's own total", () => {
    const r = toReading({ request_id: "req_1", data: { merchant_name: "ร้านเอ", receipt_number: "R-9", receipt_date: "2026-09-20", total_paid: 100, items: [
      { name: "ปากกา", quantity: 3, unit_price: 33.33, line_total: 100 } ], additional_fields: [{ section: "ท้ายใบเสร็จ", label: "แคชเชียร์", value: "001" }] } });
    expect(r).toMatchObject({ origin: "AI", merchant: "ร้านเอ", receiptNo: "R-9", date: "2026-09-20", totalSatang: 10000, requestId: "req_1" });
    expect(r.items).toEqual([{ name: "ปากกา", qty: 3, unitSatang: 3333, amountSatang: 10000 }]);
    expect(r.needsReview).toEqual([]);
  });
  it("fills a missing quantity with 1 and a missing line total with qty × unit", () => {
    const r = toReading({ data: { merchant_name: "x", receipt_date: "2026-09-20", total_paid: 50, items: [{ name: "ชา", quantity: null, unit_price: 50 }] } });
    expect(r.items[0]).toEqual({ name: "ชา", qty: 1, unitSatang: 5000, amountSatang: 5000 });
  });
  it("flags what it could not read and items that do not add up", () => {
    const r = toReading({ data: { merchant_name: null, receipt_date: null, total_paid: 120, items: [{ name: "a", quantity: 1, unit_price: 100, line_total: 100 }] } });
    expect(r.needsReview).toEqual(expect.arrayContaining(["merchant", "date", "รายการ"]));
  });
});
describe("the daily caps", () => {
  it("starts the Bangkok day at 17:00 UTC the day before", () => {
    expect(bangkokDayStart(new Date("2026-12-09T02:00:00Z")).toISOString()).toBe("2026-12-08T17:00:00.000Z");
    expect(bangkokDayStart(new Date("2026-12-09T18:30:00Z")).toISOString()).toBe("2026-12-09T17:00:00.000Z");
  });
  it("stops a person at 20 and everyone at 300", () => {
    expect(capVerdict(19, 299)).toBe("ok");
    expect(capVerdict(20, 10)).toBe("user");
    expect(capVerdict(0, 300)).toBe("all");
  });
});
it("hashes bytes to the same key every time", async () => {
  expect(await sha256Hex(new TextEncoder().encode("abc"))).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});
```

- [ ] **Step 2:** `npx vitest run lib/__tests__/receipt-reading.test.ts` — Expected: FAIL (module not found).
- [ ] **Step 3:** Implement. Missing `total_paid` → `needsReview` gets `total`; `merchant`/`date` when null or empty; `รายการ` when `sum(amountSatang) !== totalSatang`. Amounts via `Math.round(x * 100)`. `sha256Hex` uses `crypto.subtle.digest`.
- [ ] **Step 4:** Same command — Expected: PASS.
- [ ] **Step 5:** Commit `feat(expense): receipt reading types and normalisation`.

### Task 2: The reading route, its log table and its network side

**Files:**
- Create: `lib/receipt-reading-send.ts` (server-only), `app/api/erp/receipt-reading/route.ts`, `supabase/migrations/0073_receipt_readings.sql`
- Modify: `lib/receipt-reading.ts` (add `handleReading`), `lib/db/types.ts` (table `fittbuilder_receipt_readings`), `lib/supabase/middleware.ts` (add `"/api/erp/receipt-reading"` to `PUBLIC_PREFIXES` with a one-line why)
- Test: `lib/__tests__/receipt-reading.test.ts`

**Interfaces:**
- Consumes: Task 1.
- Produces (`lib/receipt-reading.ts`):
  - `type UploadedFile = { bytes: Uint8Array; name: string; type: string }`
  - `type ProviderAnswer = { status: number; body: unknown; retryAfter?: number } | { error: "timeout" | "unreachable" }`
  - `interface ReadingDeps { userId(): Promise<string | null>; key: string | undefined; countSince(userId: string, since: Date): Promise<{ user: number; all: number }>; analyze(file: UploadedFile, key: string, idempotencyKey: string): Promise<ProviderAnswer>; log(row: { userId: string; status: number; ms: number; bytes: number; mime: string }): Promise<void>; now(): Date }`
  - `handleReading(file: UploadedFile | null, deps: ReadingDeps): Promise<{ status: number; body: Record<string, unknown> }>`
- Produces (`lib/receipt-reading-send.ts`): `analyzeWithService(file: UploadedFile, key: string, idempotencyKey: string, opts?: { fetchImpl?: typeof fetch; sleep?: (ms: number) => Promise<void>; deadlineMs?: number }): Promise<ProviderAnswer>` — POST `https://aidocument.digitalvalue.co.th/api/v1/analyze` (multipart `files`, `Authorization: Bearer`, `Idempotency-Key`); on 202 poll `status_url` (absolute, or relative to `https://aidocument.digitalvalue.co.th`) with the same Authorization, waiting `max(Retry-After, 1)` s, until non-202 or `deadlineMs` (default 120 000) → `{ error: "timeout" }`.

- [ ] **Step 1: Write the failing tests** (`handleReading` with fake deps; `analyzeWithService` with a fake fetch and instant sleep)

```ts
const png = { bytes: new Uint8Array([1, 2, 3]), name: "r.png", type: "image/png" };
// deps(over) builds ReadingDeps: userId "u1", key "k", counts {user:0, all:0}, analyze → 200 completed body, records log rows
it("refuses a signed-out caller before anything else", async () => {
  expect((await handleReading(png, deps({ userId: async () => null }))).status).toBe(401);  // body.code "SIGN_IN"; analyze not called
});
it("says the key is not set", async () => { /* key undefined → 503, code "NO_KEY" */ });
it("refuses a missing file, a wrong type and a file over 10 MB", async () => { /* null → 400; "text/plain" → 400; 10*1024*1024+1 bytes → 413 */ });
it("stops at the person's and everyone's daily cap", async () => { /* counts {user:20} → 429 code "DAILY_CAP"; {all:300} → 429 */ });
it("sends the file's hash as the idempotency key and returns the reading", async () => {
  /* analyze receives sha256Hex(png.bytes); 200 → body.reading.totalSatang, body.raw, body.requestId; one log row { status: 200, bytes: 3, mime: "image/png" } */
});
it("passes the service's own daily budget on as 429 with its wait", async () => { /* analyze → {status:429, body:{error:{code:"DAILY_INFERENCE_BUDGET_EXHAUSTED"}}, retryAfter: 3600} → 429 code "PROVIDER_BUDGET", retryAfter 3600 */ });
it("answers 504 when the job never finishes and 502 when the service fails", async () => { /* {error:"timeout"} → 504 code "TIMEOUT"; {status:500, body:{error:{code:"X", message:"m"}}} → 502 code "FAILED", message "m" */ });
it("polls a 202 job until it completes", async () => { /* fake fetch: POST → 202 {status_url:"/api/v1/jobs/j1"}, GET … jobs/j1 → 202 then 200; answer.status 200; GET carried Authorization */ });
it("gives up on a job that never finishes", async () => { /* every GET → 202, deadlineMs 5, sleep instant → { error: "timeout" } */ });
```

- [ ] **Step 2:** Run — Expected: FAIL.
- [ ] **Step 3:** Implement `handleReading` (order: file present → signed in → key → type/size → caps → analyze → log → map), `analyzeWithService`, the route (multipart field `file`; `runtime = "nodejs"`; rate limit `rateLimit(\`receipt-read:${clientIp(request)}\`, 10)` → 429 code `"RATE"`; deps from `createClient().auth.getUser()`, `createAdminClient()` counts with `gte("created_at", since)` and inserts the log row), the migration:

```sql
create table if not exists fittbuilder_receipt_readings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  status int not null, ms int not null, bytes int not null, mime text not null
);
create index if not exists fittbuilder_receipt_readings_user_day on fittbuilder_receipt_readings (user_id, created_at);
alter table fittbuilder_receipt_readings enable row level security;
```

- [ ] **Step 4:** Run the file — Expected: PASS. Typecheck — Expected: 0 errors.
- [ ] **Step 5:** Commit `feat(expense): read a receipt with the AI document service, key on the server`.

### Task 3: Expense records and rules (`ex`)

**Files:**
- Create: `demo/modules/ex/data.ts`
- Test: `lib/__tests__/modules-ex-actions.test.ts`

**Interfaces:**
- Consumes: `Reading`, `ReadingItem` (Task 1); `EMPLOYEES`, `employeeOf` (`../pa/data`); `commit` (`../kit`); `TODAY` (`../company`).
- Produces:
  - Types `Channel`, `ReceiptStatus`, `ClaimStatus`, `Category`, `ReceiptFile = { name: string; type: string; size: number; url: string }`, `Receipt = { no: string; file: ReceiptFile; fingerprint: string; channel: Channel; senderEmail?: string; ownerId: number | null; status: ReceiptStatus; receivedAt: string; assignedBy?: string; assignedAt?: string; reading?: Reading; sample?: SampleId }`, `ClaimDraft = { no?: string; employeeId: number; date: string; merchant: string; category: Category | ""; purpose: string; receiptNo: string; items: ReadingItem[] }`, `Claim = ClaimDraft & { no: string; totalSatang: number; status: ClaimStatus; createdAt: string; submittedAt?: string; approvedBy?: number; approvedAt?: string }`, `AuditEntry = { claimNo: string; action: "สร้าง" | "แก้ไข" | "ส่ง" | "อนุมัติ"; actor: string; at: string; note: string }`, `SampleId = "tax-invoice" | "rounding" | "faded"`
  - Records: `RECEIPTS`, `CLAIMS`, `AUDIT`, `LINE_LINKED: number[]`, `CATEGORIES`, `SAMPLES: Record<SampleId, { title: string; file: ReceiptFile; fingerprint: string; reading: Reading }>`, `MAX_FILE_BYTES`, `APPROVER_ID = 2`
  - Pure: `fileProblem(type: string, size: number): string | null`, `claimErrors(d: ClaimDraft): string[]`, `duplicateOf(claimNo: string): Claim | undefined`, `withAmount(item: ReadingItem, amountSatang: number): ReadingItem`, `withQty(item: ReadingItem, qty: number): ReadingItem`, `bahtOf(satang: number): string`, `draftFromReceipt(r: Receipt, employeeId: number): ClaimDraft`, `receiptsOf(employeeId: number): Receipt[]`, `claimsOf(employeeId?: number): Claim[]`
  - Actions (each through `commit`, throwing `Error` with the Thai reason): `receiveUpload(employeeId: number, file: ReceiptFile, fingerprint: string): Receipt`, `receiveSample(employeeId: number, id: SampleId, channel: Channel): Receipt`, `linkLine(employeeId: number): void`, `sendByLine(employeeId: number, id: SampleId): Receipt`, `receiveEmail(senderEmail: string, attachments: SampleId[]): Receipt[]`, `assignReceipt(receiptNo: string, employeeId: number, by: string): Receipt`, `setReading(receiptNo: string, reading: Reading): void`, `saveClaim(d: ClaimDraft, actor: string): Claim`, `submitClaim(claimNo: string, actor: string): Claim`, `approveClaim(claimNo: string): Claim`

- [ ] **Step 1: Write the failing tests** (each test uses its own employee/receipt so shared arrays do not interfere; expected values from the rules)

```ts
it("refuses a Word file and a file over 10 MB, and says why", () => {
  expect(fileProblem("application/msword", 1000)).toMatch(/PDF.*JPG.*PNG/);
  expect(fileProblem("image/png", 10 * 1024 * 1024 + 1)).toMatch(/10 MB/);
  expect(fileProblem("application/pdf", 10 * 1024 * 1024)).toBeNull();
});
it("will not take a LINE receipt from someone who has not linked LINE, and will after linking", () => { /* employee not in LINE_LINKED → sendByLine throws /เชื่อมบัญชี LINE/; linkLine; sendByLine → receipt channel "LINE", status "รอสร้างใบเบิก", ownerId */ });
it("splits an e-mail into one receipt per attachment and parks unknown senders", () => {
  /* receiveEmail(employeeOf(3).personal.email, ["tax-invoice","rounding"]) → 2 receipts owned by 3, "รอสร้างใบเบิก";
     receiveEmail("billing@unknown.example", ["faded"]) → 1 receipt ownerId null, "รอมอบหมาย" */
});
it("assigns a parked receipt to an employee and records who did it", () => { /* → ownerId, "รอสร้างใบเบิก", assignedBy, assignedAt */ });
it("keeps the receipt's amount when the unit price does not divide evenly", () => {
  const item = withAmount({ name: "ปากกา", qty: 3, unitSatang: 0, amountSatang: 0 }, 10000);
  expect(item).toEqual({ name: "ปากกา", qty: 3, unitSatang: 3333, amountSatang: 10000 });
  expect(withQty(item, 4).amountSatang).toBe(10000);
});
it("lists every missing field before a claim can be sent", () => { /* empty draft → errors mention วันที่, ร้านค้า, หมวด, วัตถุประสงค์, ใบเสร็จ, รายการ; items summing to 0 → /มากกว่า 0/ */ });
it("logs สร้าง once and แก้ไข on every later save", () => { /* saveClaim twice on the same draft → AUDIT actions for that no: ["สร้าง","แก้ไข"]; claim no matches /^EXP-2609-\d{4}$/ */ });
it("refuses to send a second claim on the same receipt bytes, whatever the file is called", () => {
  /* receiveUpload(5, {name:"a.png",…}, "fp-x"); receiveUpload(5, {name:"renamed.png",…}, "fp-x"); claim A on first → submit → "รออนุมัติ";
     claim B on second → submitClaim throws /ใช้แล้วในใบเบิก EXP-/ naming A; B stays "ร่าง" */
});
it("marks the receipt used on sending and locks the claim", () => { /* receipt "ใช้แล้ว"; saveClaim on a sent claim throws /แก้ไขไม่ได้/ */ });
it("approves only a sent claim and records the approver", () => { /* approve a draft throws; approve sent → "อนุมัติแล้ว", approvedBy 2, approvedAt set; AUDIT gets "อนุมัติ" */ });
it("seeds every status and channel so each screen opens with something", () => {
  /* CLAIMS has each ClaimStatus; RECEIPTS has each Channel and one "รอมอบหมาย"; LINE_LINKED has ≥ 2 ids; every ownerId/employeeId is an employee in EMPLOYEES */
});
```

- [ ] **Step 2:** `npx vitest run lib/__tests__/modules-ex-actions.test.ts` — Expected: FAIL.
- [ ] **Step 3:** Implement `demo/modules/ex/data.ts`. Receipt numbers `RC-NNNN`; times are `TODAY` with the current clock (`HH:mm`). Sample readings mirror the original project's three cases (tax invoice with VAT, the 3-for-100.00 rounding case, the faded one with `needsReview` on merchant and date). Approver name from `employeeOf(APPROVER_ID).name`.
- [ ] **Step 4:** Run — Expected: PASS.
- [ ] **Step 5:** Commit `feat(expense): expense claim records and rules`.

### Task 4: The employee-side screens (`ex`)

**Files:**
- Create: `demo/modules/ex/screen.tsx` (default export `ExScreen({ section, onOpenSection, readReceipt }: { section?: string; onOpenSection?: (i: number) => void; readReceipt?: ReceiptReader })`), `demo/modules/ex/receipt-view.tsx` (the document viewer: real image / PDF `<object>` on the file's object URL / drawn sample; zoom, rotate; and `SampleReceipt` drawings), `demo/modules/ex/claim-form.tsx` (split-view form), `demo/modules/ex/intake.tsx` (LINE/e-mail diagrams and simulators)

**Interfaces:**
- Consumes: Tasks 1 and 3; `../ui`, `../kit`.
- Produces: `ReceiptView({ receipt, highlight }: { receipt: Receipt; highlight?: string[] })` and `ClaimForm({ open, draft, readOnly, onClose })` — reused by `exa`.

- [ ] **Step 1:** Build the screens as the spec's §3 `ex` lists, tabs = `keyFeatures` in order (`ใบเบิกค่าใช้จ่าย`, `กล่องรับใบเสร็จ`, `อ่านใบเสร็จด้วย AI`, `ช่องทาง LINE และอีเมล`), the overview when `section` is undefined, the "ทำรายการในนามของ" select in the page head. Uploads: `fileProblem` first, then `URL.createObjectURL`, fingerprint via `crypto.subtle.digest("SHA-256", …)` in the screen. Reading: `readReceipt` absent → note "โปรเจกต์นี้ยังไม่ได้เชื่อม AI อ่านใบเสร็จ" and samples use their stored reading; failure reasons shown in Thai (`SIGN_IN` → "เข้าสู่ระบบ FITT Builder เพื่ออ่านด้วย AI จริง"; `DAILY_CAP`/`PROVIDER_BUDGET` with the wait; `TIMEOUT`/`FAILED` with "ลองอีกครั้ง"), and for a real file "กรอกเอง" opens an empty claim on it.
- [ ] **Step 2:** `npm run modules:sync` then typecheck — Expected: 0 errors.
- [ ] **Step 3:** Commit `feat(expense): employee screens — claims, receipt inbox, AI reading, LINE and e-mail`.

### Task 5: The accounting screens (`exa`) and their summaries

**Files:**
- Create: `demo/modules/exa/data.ts`, `demo/modules/exa/screen.tsx`
- Test: `lib/__tests__/modules-ex-actions.test.ts` (summary cases)

**Interfaces:**
- Consumes: Task 3 records/actions, Task 4 `ReceiptView`, `ClaimForm`.
- Produces (`exa/data.ts`): `queue(): Claim[]` (status `รออนุมัติ`, oldest `submittedAt` first), `unassigned(): Receipt[]`, `approvedBy(key: "category" | "department" | "month"): { key: string; totalSatang: number; count: number }[]`, `auditRows(filter: { claimNo?: string; action?: AuditEntry["action"] }): AuditEntry[]` (newest first).

- [ ] **Step 1: Write the failing tests** — `queue()` holds only `รออนุมัติ` and leaves after `approveClaim`; `approvedBy("category")` sums approved claims only (a submitted claim does not count); `approvedBy("department")` groups by the claimant's `department` in the register; `auditRows({ action: "อนุมัติ" })` returns only approvals, newest first.
- [ ] **Step 2:** Run — Expected: FAIL. **Step 3:** Implement data, then the screen (§3 `exa`: overview, `คิวรออนุมัติ` with read-only split review and a `ConfirmDialog`, `ใบเสร็จรอมอบหมาย` with preview and assignment, `ประวัติการทำรายการ`, `สรุปค่าใช้จ่าย` with charts and `downloadCsv`). **Step 4:** Run tests, `npm run modules:sync`, typecheck — Expected: PASS, 0 errors.
- [ ] **Step 5:** Commit `feat(expense): accounting screens — approval queue, unassigned receipts, audit, summary`.

### Task 6: Into the catalogue, the ERP and the product's reader

**Files:**
- Modify: `lib/modules/types.ts` (family `"expense"`, `FAMILY_ORDER` after `"finance"`, `SYSTEM_NAMES.expense = "เบิกค่าใช้จ่าย"`), `lib/modules/icons.ts` (`Receipt`, `ClipboardCheck`), `lib/modules/registry.ts` (`EX`, `EXA` after `CO`; `FAMILIES` entry with blurb "พนักงานส่งใบเสร็จจากเครื่อง LINE หรืออีเมล AI อ่านยอดให้ ตรวจคู่กับใบเสร็จแล้วส่งเบิก ฝ่ายบัญชีอนุมัติในขั้นเดียว และกันการเบิกซ้ำจากใบเสร็จเดิม"), `app/erp/screens.ts` (`ex`, `exa`; `ScreenProps` gains `readReceipt?: ReceiptReader`), `app/erp/session.ts` (`ex` in every role, `exa` in `admin` and `acct`), `app/erp/[module]/ModuleView.tsx` (pass `readReceipt={readReceiptOnline}`)
- Create: `lib/modules/expense/ex.ts`, `lib/modules/expense/exa.ts` (values from spec §1; `files: filesFor("ex", [...])`; `ex.build` names every keyFeature and states that the real system reads receipts through the AI Document Service on the server, key never in the browser — this text becomes the taken project's PRD scope), `app/erp/receipt-reader.ts` (`readReceiptOnline: ReceiptReader` — POST FormData `file` to `/api/erp/receipt-reading`, map 200 → `{ ok: true, reading: { ...body.reading, raw: body.raw } }`, else `{ ok: false, reason: body.code ∈ ReaderFailure else "FAILED", message, retryAfter }`)
- Test: existing `modules-coverage`, `modules-families`, `modules-source-sync`, `module-icons`, `modules-compose`, `modules-project` tests

- [ ] **Step 1:** Make the changes; `npm run modules:sync`.
- [ ] **Step 2:** `npx vitest run lib/__tests__/modules-*.test.ts lib/__tests__/module-icons.test.ts` — Expected: PASS (coverage finds each keyFeature in source and in `build`; families find `employee`, `expenseClaim`, `expenseReceipt` provided).
- [ ] **Step 3:** Typecheck — Expected: 0 errors (fix any exhaustive family maps it reports).
- [ ] **Step 4:** Commit `feat(expense): the expense system in the marketplace and the ERP`.

### Task 7: Release preparation and a real look

**Files:**
- Modify: `lib/changelog.ts` (0.134.0, feature, date 2026-12-09)

- [ ] **Step 1:** Changelog entry (Thai): the new system and what it does; AI reading for signed-in users.
- [ ] **Step 2:** Full suite `npx vitest run` and typecheck — Expected: all pass, 0 errors.
- [ ] **Step 3:** Run the worktree on its own port (`npx next dev -p 3105`, never touching :3000) and check in a browser: `/marketplace` shows the card; `/marketplace/expense`; `/erp` as `admin` and as `acct` and as `hr` (no `exa`); every `ex`/`exa` section opens; upload a PNG and a PDF (both previewed, both in the claim form); send a claim, see the duplicate refusal on a renamed copy, approve as accounting; signed-out AI reading shows the sign-in reason. Screenshots to the scratchpad.
- [ ] **Step 4:** Commit `docs(changelog): 0.134.0, the expense system`.
- [ ] **Step 5:** Stop for the owner: key (`DOCSERVICE_API_KEY`), migration 0073 on production, push.
