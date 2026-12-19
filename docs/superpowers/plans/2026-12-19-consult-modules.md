# Consult Modules Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (inline, owner's rule: no subagents). Steps use checkbox (`- [ ]`) syntax.

**Goal:** A system can hold consult modules C-01, C-02, …, which behave exactly like B modules and are numbered on their own.

**Architecture:** A module's kind ('B' | 'C') is stored beside its number. Codes come from `codeOf(seq, kind)`. Menus list B before C. The database gives each kind its own counter, and Code Runner accepts C codes.

**Tech Stack:** Next 16 / TypeScript / Supabase (FITT Builder); Go + Markdown skill (Code Runner).

**Spec:** `docs/superpowers/specs/2026-12-19-consult-modules-design.md`

## Global Constraints

- `type ModuleKind = "B" | "C"`. When no kind is given, it is "B".
- Codes match `^[BC]-\d{2}$` and are never reused. B-01 is always the base.
- Menu order: B by number, then C by number.
- The UI text is Thai. The C group is labelled "Consult".
- Do not push or apply the migration without the owner's OK. Do not touch `~/fitt-coderunner`'s main checkout.

## Review Focus

1. An old row with `module_kind` null (written before 0076) must read as B. Task 2 asserts this.
2. A C module never gets a B number, and B numbering is unaffected by C. Task 2 asserts this.
3. A route given `kind: "X"` must answer 400, not save it. Task 3 asserts this.
4. `systemProblem` must accept C codes, or every C send is refused before it leaves FITT Builder. Task 1 asserts this.
5. A C module listed before B in the menu block would make CRN's menu order wrong. Task 1 asserts the order.

### Task 1: Pure rules (`lib/systems.ts`)
- [ ] Tests in `lib/__tests__/systems.test.ts`:
  - `codeOf(1, "C") === "C-01"`, and `codeOf(3) === "B-03"`.
  - `systemBlock` lists B modules then C modules, each by number.
  - `systemProblem` accepts C codes and refuses "D-01".
  - `sendMode` for a C module is add-module once B-01 has been sent.
- [ ] Implement: `ModuleKind`, `codeOf(seq, kind = "B")`, `SystemModule.kind`, `inOrder` (B first), `CODE = /^[BC]-\d{2}$/`.
- [ ] `npx vitest run lib/__tests__/systems.test.ts`, then commit.

### Task 2: Database and server (`supabase/migrations/0076_consult_modules.sql`, `lib/db/types.ts`, `lib/systems-server.ts`)
- [ ] Tests in `lib/__tests__/systems-server.test.ts` (the fake rpc honours `kind`):
  - `linkProject(id, p, "C")` gives C-01 then C-02, while B keeps counting B-02.
  - `createModuleProject(…, "C")` writes `module_kind: "C"`.
  - `loadSystem` reports `nextConsultCode` "C-01" and orders modules B then C.
  - A row with `module_kind` null reads as B.
  - `moduleContext` gives a C module its C code.
- [ ] Migration:
  - Add the column with its check constraint, and backfill 'B' where `system_id` is set.
  - Replace the unique index with (system_id, module_kind, module_seq).
  - Add `last_c_seq int not null default 0`.
  - Drop and recreate `fittbuilder_system_next_seq(sid uuid, kind text default 'B')` (service role only).
  - The guard trigger also covers `module_kind`.
- [ ] Server: a kind parameter on `nextSeq`, `place`, `linkProject` and `createModuleProject`. `createSystem` places 'B'. `unlinkProject` clears the kind. `loadSystem` and `moduleContext` read the kind.
- [ ] Run the tests, then commit.

### Task 3: Routes and client
- [ ] Test (`lib/__tests__/systems-routes.test.ts` or the existing route test file): `kind` is parsed; a missing kind means B; anything other than B or C is a 400 "ประเภทโมดูลไม่ถูกต้อง".
- [ ] Implement: `kindOf(value): ModuleKind` in `lib/systems.ts`, which throws `SystemError(400)` from the server side. The routes pass the kind on. `linkExisting(id, projectId, kind)` and `addNewModule(id, name, kind)` in the client.
- [ ] Run the tests, then commit.

### Task 4: Screens
- [ ] System page:
  - A "เพิ่มโมดูล Consult" button.
  - A "Consult" group row, then the C rows and the next C slot.
  - The note under the table mentions C.
- [ ] `KindChoice` (two pills: "โมดูล (B)" and "Consult (C)") in `LinkProjectDialog` and `JoinSystemDialog`. `onPick` passes the kind on.
- [ ] The projects drawer shows `codeOf(seq, kind)`. `storage` and `project-mapper` read `module_kind`.
- [ ] Typecheck, then click through on the dev server with the test system.

### Task 5: Guide, changelog and version
- [ ] Guide section `systems`: a line on C modules. Changelog 0.142.0 with `guide: "systems"`. Bump the package version.
- [ ] Run the full vitest suite, tsc and the build, then commit.

### Task 6: Code Runner (worktree `~/fitt-coderunner/.claude/worktrees/consult-modules` from origin/dev)
- [ ] Tests: `validateSystem` accepts C-01 and refuses D-01. The builtin skill covers "C-01", "c01_" and "Consult".
- [ ] Implement:
  - The regex becomes `^[BC]-\d{2}$`, and the error text says "B-NN or C-NN".
  - `system-modules.md` gets C codes, the Consult menu group and a registry group field.
  - `SKILL.md` line 20 also names C.
- [ ] `go test ./internal/api/ ./internal/jobs/ ./cmd/server/`, then commit. Do not push.
