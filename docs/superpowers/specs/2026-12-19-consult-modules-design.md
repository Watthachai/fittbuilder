# Consult modules (C-01, C-02, …) in a customer system

Status: approved 2026-12-19 ("เหมือน B ทุกอย่างครับ จัดไปเลย"). Extends linked systems
(`2026-12-09-linked-systems-design.md`), which left "C modules" out.

## Why

Digital Value's OKR app is already at Code Runner (45 builds). Through change requests
it has absorbed BSA, Dealer and Core Adoption into one website. It is to become B-01 of
a system. Two projects made by the consult team should join the same website: FITT
NeuroSelling – Learning, and the Sales Execution playbook. The owner calls these consult
modules, coded C, not B. Today only B codes exist, in FITT Builder and in CRN alike, and a
code can never be changed once given, so they cannot be added as B first.

## Decision (owner's)

A consult module is a module exactly like a B module: the same app and repo, the
system's look, its own route, folder and prefixed tables, its own A-02 rights, and the
same shared-data rules. Only two things differ:

- **Its code.** C-01, C-02, … numbered on their own. Codes are given once and never reused,
  like B.
- **Where the menu shows it.** It appears in a "Consult" group after the B modules.

B-01 is always the first module and the system's look. A system cannot start from a C module.

## FITT Builder

- **Database (migration 0076):**
  - `fittbuilder_projects.module_kind` ('B' | 'C'); every placed row is set to 'B'.
  - The unique index changes to (system_id, module_kind, module_seq).
  - `fittbuilder_systems.last_c_seq` (default 0).
  - `fittbuilder_system_next_seq(sid, kind)` counts B or C.
  - The guard trigger also protects `module_kind`.
- **`lib/systems.ts`:**
  - `codeOf(seq, kind = "B")`.
  - `SystemModule.kind`.
  - Menu order: B by number, then C by number.
  - The code check accepts `^[BC]-\d{2}$`.
- **`lib/systems-server.ts`:**
  - `loadSystem` reads the kind. `nextCode` (B) and `nextConsultCode` (C).
  - `linkProject` and `createModuleProject` take a kind; `moduleContext` reads it.
- **Routes:** `POST /api/systems/[id]/modules` and `…/modules/new` accept `kind` ('B' default; anything else is a 400).
- **Screens:**
  - **System page:** "เพิ่มโมดูล Consult" beside "เพิ่มโมดูลใหม่". The table shows the B rows, then a "Consult" group with the C rows and their empty next slot.
  - **Link dialog and the studio's "เพิ่มเข้าระบบ…":** a choice between "โมดูล (B)" and "Consult (C)".
  - **Projects drawer:** shows C codes.
- **Build prompt:** unchanged. The prefix comes from the code (`c01_`).
- **Guide section `systems` and the changelog.**

## Code Runner

- `validateSystem` accepts `^[BC]-\d{2}$`. The base must still be the module marked as base.
- `system-modules.md`:
  - Codes B-xx and C-xx. A C module follows every B rule: `app/c-01/`, `modules/c-01/`, tables `c01_`, and its own A-02 rights.
  - The A-01 menu lists B modules in code order, then a "Consult" group with C modules in code order. The registry carries each module's group.

## Not in this change

- Anything that makes C behave differently from B: pricing, its own look, separate data.
- Renumbering existing modules.

## Rollout

1. Push and deploy CRN first, so it accepts C codes before anything sends them.
2. Apply migration 0076.
3. Push FITT Builder.

Then, in FITT Builder:

1. The team makes Digital Value - OKR a system with "ทำเป็นระบบ".
2. Siritorn moves the Sales Execution project into the Digitalvalue workspace.
3. Both consult projects are added as C-01 and C-02.
4. Each one is sent to Code Runner.
