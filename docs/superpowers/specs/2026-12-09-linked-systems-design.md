# Linked systems — several projects, one customer system at CRN — design

Date: 2026-12-09 · Status: approved by the owner ("แจ๋วๆเลยครับจัดไป") · Branches:
`feat/linked-systems` (FITT Builder), `feat/add-module` (fitt-coderunner)

## Why

A customer buys one system and grows it: project 1 is built, goes through UAT, and later
project 2 is made for the same customer. Today each project goes to the Code Runner (CRN)
alone and becomes its own repo and its own app. The owner wants project 2 to join project 1
as a module of **one** system: one repo at CRN, one app, a module menu, modules coded
B-01, B-02, … (A-xx are the standard parts, C-xx consulting modules, later).

## Decisions taken with the owner

- 2026-12-08 — **combine at CRN.** Previews in FITT Builder stay separate per project; the
  customer sees the combined system when CRN has built it.
- 2026-12-09 — **link early, see it on its own page.** A "system" is made from project 1 and
  modules are added to it long before anything is sent; a system page shows the module
  menu, codes and status; the studio's send button reads the link and sends the right kind
  of request. Linking only at send time was rejected: by then project 2's look is finished
  and nobody saw the system as a whole.
- **Look (my proposal, accepted with the design):** a new project created as a module starts
  with the system's look; an existing project that uses the shared kit gets the system's
  frame when linked (a new version, undoable); an existing project without the kit keeps
  its look until the team asks the AI to change it. Screens a customer passed in UAT never
  change by themselves.
- **Rules:** only the team (ADMIN_EMAILS) links and sends, as sending is today; a system
  lives in one workspace; a project is in at most one system; codes are given in link order
  and never reused or renumbered (tables named `b02_…` exist at CRN once built); modules are
  added at CRN one at a time.

## The system in FITT Builder

### Data (migration `0073_systems.sql`)
- `fittbuilder_systems`: `id`, `org_id` (workspace, not null), `name`, `base_project_id`
  (the B-01 project), `last_seq` (highest module number ever given), `created_by`,
  `created_at`, `updated_at`.
- `fittbuilder_projects` gains `system_id` (null = not in a system) and `module_seq`
  (1 = B-01). Unique `(system_id, module_seq)`. The code is derived: `B-` + two digits.
- RLS: workspace members read their workspace's systems; writes go through API routes that
  check the team (admin client), like sending to CRN.

### Making and growing a system (API, team only)
- `POST /api/systems` `{ projectId, name }` — the project becomes B-01 of a new system in
  its workspace. Refused if the project has no workspace or is already in a system.
- `POST /api/systems/{id}/modules` `{ projectId }` — link an existing project of the same
  workspace as the next code. Its files are not touched by the link. If both it and B-01
  use the shared kit, its studio offers "ใช้หน้าตาของระบบ": one click puts B-01's frame
  files in as a new version (undoable), in the studio itself, so an open studio can never
  save the old files over a change made elsewhere. (Changed while planning, 2026-12-09:
  the first draft replaced the frame from the server.)
- `POST /api/systems/{id}/modules/new` `{ name }` — create a new project in the workspace
  as the next code, with B-01's skill and B-01's frame files, ready for its first build.
- `DELETE /api/systems/{id}/modules/{projectId}` — unlink (not B-01; not a module already
  built at CRN, which would leave tables behind). The code is not reused.
- `PATCH /api/systems/{id}` `{ name }` — rename.
- Frame files (the look): `src/index.css`, `src/components/ui/shell.tsx`,
  `src/components/ui/ui.tsx`, `src/components/ui/kit.tsx`, and `index.html`'s `<head>`
  font links. A pure function decides what moves (tested).

### The system page `/system/{id}`
Rows in menu order: A-01 module menu and A-02 users and rights (standard, always there),
then each B-xx with its project name, phase in FITT Builder, its last send to CRN
(`runner_last`), and buttons: open the studio, send (when it can be sent). An empty
"ช่องว่าง — ขายเพิ่มได้" slot after the last module. Buttons for the team: add a new module,
link an existing project, rename, unlink.

### In the studio and the project list
- Top bar: `B-02 · ระบบ Seishin`, a link to the system page. A project in no system gets
  "ทำเป็นระบบ" and "เพิ่มเข้าระบบ…" in its menu (team only).
- Projects drawer: projects of one system are grouped under the system's name.

### The first build of a module
The generate route treats a project with `system_id` and `module_seq > 1` as a module: the
first build ships the system's frame (B-01's frame files) instead of the stock kit, and the
prompt says this is module B-0n of system X — keep the given frame and look, build only
this module's screens, prefix its data with its code.

### Sending to CRN
The ingest payload gains an optional `system` block; everything else is unchanged:
```
system: {
  id, name,
  module: { code: "B-02", name },            // this project
  base_project_id: "<B-01 project id>",
  modules: [{ code, name, project_id }]      // the whole menu, in order
}
```
- B-01 is sent as today plus the block: CRN builds it in the system layout.
- B-02+ is sent the same way; CRN adds it to B-01's repo (below). The send window says
  "ส่งเป็น: เพิ่มโมดูล B-02 เข้าระบบ Seishin · โมดูลเดิมไม่ถูกแก้" and refuses with
  "ต้องส่ง B-01 ก่อน" while B-01 has never been sent.
- The payload rides the same Gateway route (`/v1/ingest`); the Gateway is not ours, so it
  must pass the extra field through. To be confirmed with its owner (Review Focus).

## The CRN side (`fitt-coderunner`)

- `ingestBody` gains `System *systemSpec` (validated: code `B-\d\d`, base project id).
- `handleIngest`: with a system block whose `base_project_id` differs from `project_id`,
  the request is an **add-module** request. CRN checks the base project exists and has a
  successful build (else `409 "ต้องส่งโมดูลแรกของระบบก่อน"`), records the module project,
  and enqueues the job **on the base project** (its repo, its image, its next build number)
  with payload mode `add_module`.
- `jobs.runJob`, mode `add_module`: the edit path (pull the system repo, resume its Claude
  session) plus the module's prototype zip materialised under `incoming/<code>/` and an
  add-module prompt; the prototype never overwrites the repo.
- Skill `crn-system-modules` (CRN skills directory): the system layout and the rules —
  A-01 module menu listing every module in code order, each module in `src/modules/<code>/`
  with its own routes, its tables prefixed `b0n_`, A-02 users and rights per module (view,
  add, edit, delete), a module's screens kept as in its prototype, other modules untouched;
  converting a repo that was built before it was a system (B-01 alone) into the layout
  without changing its screens.
- A B-01 build with a system block uses the same skill from the start.

## Not in this change

- A-02 rights beyond what CRN generates from the skill; a request-change dropdown per module;
  BRD/PRD per module after UAT; dashboards (A-03/A-04); C modules; upsell slots that sell.
- A combined preview inside FITT Builder (the spikes showed it is possible; not chosen).
- Changing the Gateway.

## Review Focus

1. The Gateway may reject or drop the unknown `system` field — confirm with its owner before
   the first real send; until then the direct-CRN path (local) is the only proven route.
2. "ใช้หน้าตาของระบบ" must keep the module's own screens and data files; only frame files move.
3. Unlinking or renaming while a send is in flight.
4. B-01 built at CRN before it became a system: the first add-module must convert the repo.
5. Two people adding modules at once must not get the same code (a single update of
   `last_seq`).

## Tests

- FITT Builder (vitest): code formatting and never reusing a code; who may link and send;
  frame-file selection and replacement; payload `system` block for B-01 and B-02; the send
  window's mode and refusal; the generate prompt for a module project.
- CRN (go test): ingest with and without a system block; add-module routed to the base
  project; 409 without a successful base build; validation; the add_module job materialises
  under `incoming/<code>/` and builds the prompt with the skill.
- Manual: a real B-01 → B-02 send through CRN, once the Gateway or a CRN token is reachable
  from here; screenshots for the user guide (PDF) the owner asked for.

## Release

Migration 0073 and pushes need the owner's OK; CRN is deployed by its own route (on-prem).
A user guide PDF in Thai with real screenshots: making a system, adding modules, the system
page, sending, what the customer gets.
