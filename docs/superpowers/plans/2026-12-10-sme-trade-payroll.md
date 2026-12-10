# SME trade and payroll systems — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans (inline; owner rule: no subagents).

**Goal:** Two new marketplace families — `trade` (งานขาย ซื้อ สต๊อก: sl, pu, iv) and `payroll` (งาน Payroll: pe, pr, lv) — every menu working on /erp and in a built project.

**Architecture:** Same as every family: `demo/modules/<id>/` (data.ts with commit()-only writes, screen.tsx rendering one keyFeature per section, extra component files), `lib/modules/<family>/<id>.ts` (Module with keyFeatures/build/provides/needs), registry + FAMILIES + SYSTEM_NAMES + FAMILY_ORDER, `app/erp/screens.ts`, `npm run modules:sync`.

**Spec:** docs/superpowers/specs/2026-12-10-sme-trade-payroll-design.md

## Global Constraints

- Shared COMPANY and TODAY from demo/modules/company.ts; kit/ui components only; Thai UI text.
- A module imports only modules it depends on (modules-families test); keyFeatures ≥ 4, each in the source and in `build`.
- Money rounded to the satang per figure; tests use hand-worked figures, never the code's own formula.
- No name, logo or wording of the source product; invented sample data.

## Review Focus

1. A counted product sold beyond what the warehouse holds — refused, with the quantity on hand.
2. A receipt larger than what is still owed — refused.
3. Voiding a document that others were made from (an invoice with a receipt) — refused with which document.
4. SSO at the floor and ceiling (wage under 1,650 / over 17,500) and tax at a bracket edge.
5. A daily-paid person with zero days in a run — no SSO, no tax, no line printed.

---

### Task 1: Trade core (sl/data.ts)
Contacts, products (types, units, opening, minimum), warehouses, one document ledger for every kind (QT BL IV RE CA CN DN PO RI EXP PAY TR ADJ), numbering, totals (discount, inclusive/exclusive VAT, withholding), conversions (approve, convert, instalments, deposit, combined billing, receipt and collection, credit/debit notes, void with dependants), stock on hand / moves / average cost, receivables and payables with ageing.
Test: `lib/__tests__/modules-sl-actions.test.ts`. Commit `feat(trade): the document ledger, stock and money of the SME trade system`.

### Task 2: งานขาย screens (sl) + family wiring
Overview, the seven sales documents (list with status filter and actions, form, A4 print), contacts book, sales reports; Module `lib/modules/trade/sl.ts`, family `trade`, registry, screens map, sync.
Test: catalogue tests + `modules-sl-actions`. Commit `feat(trade): sales documents, contacts and reports`.

### Task 3: ซื้อและค่าใช้จ่าย (pu)
pu/data.ts (expense categories, withholding certificates ภ.ง.ด.3/53, payment vouchers, asset register and monthly depreciation) + screens + reports; Module `pu`.
Test: `modules-pu-actions.test.ts`. Commit `feat(trade): purchasing, expenses, withholding and assets`.

### Task 4: สินค้าและสต๊อก (iv)
Screens over the base ledger: products/services form, warehouses, transfers, adjustments, low stock, movement card; Module `iv`.
Test: `modules-iv-actions.test.ts` (transfer/adjust rules live in sl/data, exercised from here). Commit `feat(trade): products, warehouses and stock`.

### Task 5: Payroll core (pe/data.ts, pr/data.ts, lv/data.ts)
Employees, departments, movements; addition/deduction master (26 + 13), SSO 2026, progressive withholding, runs (monthly/daily) and their totals, approval and payment; leave types, requests, balances, holidays.
Tests: `modules-pe-actions`, `modules-pr-actions`, `modules-lv-actions`. Commit `feat(payroll): employees, pay runs, tax and leave rules`.

### Task 6: Payroll screens (pe, pr, lv) + family wiring
Overview, employee register and form, org structure, movements, import; runs (create, edit lines, approve, pay, bank file), item master, payslips, ภ.ง.ด.1/50 ทวิ, สปส.1-10/กท.20ก/สกล.3, reports, settings; leave screens. Commit `feat(payroll): the payroll system's screens`.

### Task 7: Release
Changelog entry, /guide section, full suite + typecheck + lint, browser walk on /erp of every section and action, screenshots; stop for push OK.
