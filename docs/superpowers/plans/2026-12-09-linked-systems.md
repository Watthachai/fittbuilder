# Linked Systems (FITT Builder side) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the team make a system from a project (B-01), add modules (B-02…), see the system on its own page, keep one look, and send each module to CRN with a `system` block.

**Architecture:** Pure rules in `lib/systems.ts` (codes, frame files, send mode, payload block). Two DB changes (a systems table, two project columns). Team-only API routes under `app/api/systems/` use the admin client; reads check workspace membership. UI: `/system/[id]`, studio top bar + menu, projects drawer grouping, send window. The generate route ships the system frame to a module's first build. The CRN side is a separate plan in `fitt-coderunner`.

**Tech Stack:** Next.js 16 route handlers and client components, Supabase (RLS + admin client), vitest.

**Spec:** `docs/superpowers/specs/2026-12-09-linked-systems-design.md`

## Global Constraints

- Thai UI text. Codes `B-` + two digits from `module_seq` (1 → `B-01`); never reused.
- Writes (make, link, new module, unlink, rename) are team-only: `getAdminUser()`.
- Reads of a system: members of its workspace (org).
- A project is in at most one system; a system is in one workspace; B-01 cannot be unlinked.
- Frame files: `src/index.css`, `src/components/ui/shell.tsx`, `src/components/ui/ui.tsx`, `src/components/ui/kit.tsx`; plus font `<link>`s in `index.html`'s head.
- A project "uses the kit" when it has `src/components/ui/shell.tsx`.
- Migration number 0073. Typecheck: `npx next typegen && npx tsc --noEmit --incremental false`. Tests: `npx vitest run`.

## Review Focus

1. Two team members adding modules at once — the code comes from one atomic `last_seq` increment in the database (RPC), never from a read-then-write in the route.
2. "ใช้หน้าตาของระบบ" moves only frame files; module screens, data and docs stay byte-identical — test.
3. Sending B-02 before B-01 was ever sent — refused in the window with "ต้องส่ง B-01 ก่อน" — test on `sendMode`.
4. A project's autosave must not clear `system_id`/`module_seq` (like `runner_last`, they are not written by `projectToRow`) — test.
5. Unlinking a module already sent to CRN is refused (its tables exist there) — test on the rule.

---

### Task 1: The rules (`lib/systems.ts`)

**Files:** Create `lib/systems.ts`; Test `lib/__tests__/systems.test.ts`

**Interfaces — produces:**
- `codeOf(seq: number): string` → `"B-01"`
- `FRAME_FILES: readonly string[]`; `usesKit(files: ProjectFiles | null): boolean`
- `frameOf(files: ProjectFiles): ProjectFiles` (the frame files present, plus `index.html` when it has font links)
- `withFrame(target: ProjectFiles, frame: ProjectFiles): ProjectFiles` — frame files replaced; `index.html` keeps its body and title, its font `<link>`s replaced by the frame's
- `frameDiffers(target: ProjectFiles, frame: ProjectFiles): boolean`
- `type SystemModule = { code: string; seq: number; projectId: string; name: string; sent: boolean }`
- `type SystemInfo = { id: string; name: string; baseProjectId: string; modules: SystemModule[] }`
- `sendMode(system: SystemInfo | null, projectId: string): { kind: "standalone" } | { kind: "system-base"; code: string } | { kind: "add-module"; code: string } | { kind: "blocked"; reason: string }`
- `systemBlock(system: SystemInfo, projectId: string): FittcoreSystemBlock` with `FittcoreSystemBlock = { id; name; module: { code; name }; base_project_id; modules: { code; name; project_id }[] }`
- `canUnlink(system: SystemInfo, projectId: string): string | null` (reason, or null)

- [ ] Tests first: codes (1→B-01, 12→B-12); `usesKit`; `frameOf` picks only frame files; `withFrame` leaves `src/pages/*`, `src/data/*`, `docs/*` untouched and swaps the font links in `index.html` while keeping its `<title>` and body; `sendMode` (no system → standalone; base → system-base B-01; B-02 with B-01 sent → add-module; B-02 with B-01 not sent → blocked "ต้องส่ง B-01 ก่อน"); `systemBlock` lists modules in code order; `canUnlink` refuses B-01 and a sent module.
- [ ] Run → FAIL; implement; run → PASS; commit `feat(systems): the rules for codes, frame and sending`.

### Task 2: Storage — migration, types, record fields

**Files:** Create `supabase/migrations/0073_systems.sql`; Modify `lib/db/types.ts`, `lib/types.ts` (`ProjectRecord.systemId?: string | null; moduleSeq?: number | null`; same on `ProjectSummary`), `lib/storage.ts` (SELECT and list select add `system_id, module_seq`; row mapping; `projectToRow` does not write them); Test `lib/__tests__/systems-storage.test.ts` (projectToRow omits the two columns; rowToProject maps them).

Migration: table `fittbuilder_systems (id uuid pk default gen_random_uuid(), org_id uuid not null references fittbuilder_orgs(id) on delete cascade, name text not null, base_project_id uuid not null references fittbuilder_projects(id) on delete restrict, last_seq int not null default 1, created_by uuid references auth.users(id), created_at, updated_at)`; `fittbuilder_projects` add `system_id uuid references fittbuilder_systems(id) on delete set null`, `module_seq int`; unique `(system_id, module_seq)`; RLS on systems: select for members of the org (reuse the org-member check used by other org tables); no insert/update policies (server only). RPC `fittbuilder_system_next_seq(sid uuid) returns int` (security definer, `update … set last_seq = last_seq + 1 returning last_seq`, granted to service_role only).

- [ ] Test → FAIL; implement; typecheck; PASS; commit `feat(systems): systems table and the project's place in one`.

### Task 3: Server operations and API routes

**Files:** Create `lib/systems-server.ts` (server-only, admin client): `loadSystem(id)`, `systemOfProject(projectId)`, `createSystem(projectId, name, userId)`, `linkProject(systemId, projectId)`, `createModuleProject(systemId, name, userId)` (new project row in the workspace with B-01's skill, owner = user, files = B-01's `frameOf`), `unlinkProject(systemId, projectId)`, `renameSystem`; routes `app/api/systems/route.ts` (POST), `app/api/systems/[id]/route.ts` (GET for org members, PATCH team), `app/api/systems/[id]/modules/route.ts` (POST link), `app/api/systems/[id]/modules/new/route.ts` (POST), `app/api/systems/[id]/modules/[projectId]/route.ts` (DELETE). `GET /api/systems/of/[projectId]` for the studio.

Rules enforced in the server functions (each throws a Thai error the route maps to 400/403/404/409): project has a workspace; same workspace as the system; not already in a system; B-01 and sent modules cannot be unlinked (`canUnlink`).

- [ ] Typecheck; route smoke via vitest with the admin client mocked for `createSystem`/`linkProject` ordering (seq comes from the RPC); commit `feat(systems): make a system, add and remove modules (team only)`.

### Task 4: The system page `/system/[id]`

**Files:** Create `app/system/[id]/page.tsx`, `components/systems/SystemPage.tsx`, `components/systems/LinkProjectDialog.tsx`.

Rows A-01, A-02 (standard), B-xx (name, phase, last send from `runner_last`, open, send hint), an empty "ช่องว่าง — ขายเพิ่มได้" slot; team buttons: เพิ่มโมดูลใหม่, เชื่อมโปรเจกต์ที่มีอยู่ (projects of the workspace not in a system), เปลี่ยนชื่อ, เอาออก (disabled with reason from `canUnlink`). Midnight-studio design tokens like the rest of the app.

- [ ] Typecheck; browser check later (Task 8); commit `feat(systems): the system page`.

### Task 5: Studio and projects drawer

**Files:** Modify `components/studio/TopBar.tsx` (badge `B-02 · ระบบ X` → `/system/[id]`; team menu items "ทำเป็นระบบ", "เพิ่มเข้าระบบ…"), `components/studio/Studio*` where the project loads (fetch `/api/systems/of/[id]` once), a banner "ใช้หน้าตาของระบบ" when `usesKit` both sides and `frameDiffers` → applies `withFrame` through `withHistory` + save; `components/projects/ProjectsDrawer.tsx` (group by system under its name, codes beside names).

- [ ] Typecheck; commit `feat(systems): the system in the studio and the project list`.

### Task 6: A module's first build

**Files:** Modify `app/api/generate/route.ts` (load the project's system; when `module_seq > 1` and not iteration: ship B-01's `frameOf` instead of `KIT_SOURCES`), `lib/prompts.ts` (`renderSystemModule(code, systemName, moduleNames)` block for build and edit prompts: keep the given frame, build only this module's screens, prefix data with the code); Test `lib/__tests__/systems-prompt.test.ts`.

- [ ] Test → FAIL → implement → PASS; full suite; commit `feat(systems): a module is built inside the system's frame`.

### Task 7: Sending

**Files:** Modify `lib/fittcore.ts` (`buildFittcorePayload(project, orgName, version, system?)` adds `system: systemBlock(...)` when given; preview too), `components/studio/FittcoreExportModal.tsx` (load system; show "ส่งเป็น: …" from `sendMode`; disable send when blocked with the reason), `app/api/fittcore/route.ts` (`preCheck` validates the block's shape when present); Test `lib/__tests__/fittcore-system.test.ts`.

- [ ] Test → FAIL → implement → PASS; commit `feat(systems): send a module as part of its system`.

### Task 8: Release preparation, guide and PDF

- [ ] Changelog 0.135.0 (feature, `guide: "systems"`), `lib/guide.ts` section `systems` (screenshots in `public/guide/`).
- [ ] Full suite, typecheck; run the worktree on :3105 (webpack) and drive: make a system, add a new module, link an existing project, open the system page, studio badge and banner, the send window for B-01 and B-02 (without sending). Screenshots.
- [ ] Thai user guide PDF from the screenshots (scratchpad), sent to the owner.
- [ ] Stop for the owner: migration 0073 on production, push; the CRN plan.
