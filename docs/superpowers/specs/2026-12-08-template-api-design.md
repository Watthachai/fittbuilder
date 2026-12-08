# Real APIs in Skill Templates and in the studio — design

Date: 2026-12-08 · Status: proposed · Branch: `feat/template-api`

## Why

A demo built today shows mock data only: the build rules say "Never call external APIs or backends"
(`lib/prompts.ts`, RUNTIME_RULES). The owner wants real APIs in two places:
- **in a Skill Template**, so every demo built from that template reads and writes the real system
  from its first build — a prototype on real data, not a mock-up of it;
- **from the studio chat**: a person types the API into their prompt ("เชื่อม API https://… ใช้
  x-api-key: … มี /orders /customers") and the project gains it, with screens that use it, in that
  same turn.

## Decisions taken with the owner (2026-12-08)

1. **The key lives in the prototype's code.** No separate key store. Whoever sees the code sees the
   key: the studio's Code tab, a shared link (browser tools), the zip, the Code Runner repo. The
   editors say so next to the key field and recommend a demo key with limited rights. A key in a
   published admin template is readable by every workspace (that table's existing read policy).
2. **Everything callable:** every method (GET, POST, PUT, PATCH, DELETE) on every endpoint the
   template or the project lists, always through our relay, so an API that sends no CORS headers
   still works.
3. **Added from the studio by prompt** as well as in the template editors.
4. **One limit kept (security, not negotiable):** the relay never reaches a private or internal
   address (10.x, 172.16–31.x, 192.168.x, 127.x, 169.254.x / cloud metadata, IPv6 private). It runs
   on our servers; without this anyone could aim it at our own network. An API that only exists
   inside a customer's office network is not reachable from the cloud anyway.

## What is built

### 1. API connections — data
- One shape, `ApiConnection` (`lib/skills/api.ts`, validated with one zod schema used everywhere):
  ```ts
  type ApiConnection = {
    id: string;                                       // erp, weather — a-z0-9-, unique per project
    name: string;                                     // what people call it
    baseUrl: string;                                  // https://api.example.com/v1 — http(s) only
    headers: { name: string; value: string }[];       // the key goes here: Authorization: Bearer …, x-api-key: …
    endpoints: {
      method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
      path: string;                                   // /orders, /orders/{id}
      description: string;                            // what it returns / does, in the author's words
      sample?: string;                                // an example response (JSON text) — shapes the UI
    }[];
  };
  ```
  Limits: ≤ 5 connections per template and per project, ≤ 30 endpoints and ≤ 10 headers each,
  sample ≤ 20 KB.
- Migration `0070_api_connections.sql`: nullable `apis jsonb` on `fittbuilder_skill_templates` and on
  `fittbuilder_projects`. No policy change: each follows its row's existing read/write policies.
- `SkillTemplate.apis?` mapped in `lib/skills/db-mapper.ts`; `ProjectRecord.apis?` in
  `lib/db/project-mapper.ts`. Built-in code templates (`lib/skills/*.ts`) carry none.
- **The project's effective connections** = its template's, then its own (same `id` → the project's
  wins). `lib/skills/api.ts: effectiveApis(template, project)` — the one function the relay, the
  client writer and the prompt all use.

### 2. Adding one
- **Template editors.** One component, `components/skills/ApiConnectionsEditor.tsx`: per connection
  the name, base URL, headers (value masked with show/hide), endpoint rows (method, path,
  description, sample), and **ลองเรียก** per endpoint, which calls it through the relay and shows the
  status and the first 2 KB of the answer (filling `sample` when empty). A one-line warning beside
  the headers: the key will be in the demo's code. Used in the admin form
  (`components/admin/SkillTemplateForm.tsx` → `/api/admin/skills`, schema in
  `lib/skills/admin-schema.ts`) and in the workspace specialist screen
  (`components/org/DomainSkillStudio.tsx` → new `saveOrgSkillApis(orgId, apis)` in
  `lib/org-skills.ts`, an update the existing member policy allows).
- **Studio prompt.** The model may answer with a directive, like `<deps>`:
  `<api>{ "id": "erp", "name": "…", "baseUrl": "…", "headers": [...], "endpoints": [...] }</api>`
  (add or replace by id) and `<api-remove id="erp"/>`. Parsed in `lib/stream-parse.ts` next to
  `<deps>`; the generate route validates it with the same schema, saves it to the project's `apis`
  before writing the turn's files, and reports it in the reply ("เพิ่ม API erp — 2 endpoint แล้ว").
  An invalid directive is not saved and the reply says why. The model emits it only when the
  person's message gives the API (address, and endpoints or what to fetch); when endpoints or the
  key are missing it asks for them instead of guessing. The key it was given goes into the
  directive only, never into a source file.

### 3. The relay — `app/api/relay/route.ts`
- `GET|POST|PUT|PATCH|DELETE|OPTIONS /api/relay?p=<projectId>&url=<encoded absolute URL>`.
  Public route (added beside `/api/asset` in `lib/supabase/middleware.ts`): the preview carries no
  cookies.
- Allowed only when `url` starts with the `baseUrl` of one of the project's effective connections
  (template via `resolveSkillForProject(project.skill_id, projectId)`, plus `project.apis`);
  anything else → 403. Then the media relay's SSRF guard: `resolvePublicTarget` (dial the validated
  IP, re-validate on each redirect; redirects followed for GET/HEAD only, at most 3).
- Forwards: method, body (≤ 1 MB), `content-type`, `accept`, and only the header names that
  connection declares. Nothing else (no cookies, no referer).
- Returns: upstream status and body (≤ 5 MB, else 502 "ข้อมูลใหญ่เกิน"), upstream `content-type`,
  plus `Access-Control-Allow-Origin: *`, `Cross-Origin-Resource-Policy: cross-origin`,
  `X-Content-Type-Options: nosniff`, `Content-Security-Policy: sandbox; default-src 'none'` (our
  origin never runs what an API returns). OPTIONS answers the preflight (the methods above, the
  connection's header names). Timeout 15 s → 504. Rate limit per IP: 240/min.

### 4. The demo's client — written by us, not by the model
- When the project has any effective connection, every turn (first build and every edit) ships
  `src/api/client.ts`, generated by `lib/skills/api-client.ts` from the connections **as they are
  now** (a changed key reaches the demo on its next turn):
  `export async function api<T>(connection: "erp" | …, path: string, init?: { method?, body? }): Promise<T>`
  — joins `baseUrl + path`, sends that connection's headers (the key, embedded) through
  `${siteUrl}/api/relay?p=${projectId}&url=…`, parses JSON, throws an `ApiError` with the status and
  a Thai message. Shipped like the kit files (written by the route, never by the model). A turn
  whose `<api>` changes the connections ships the new client in that same turn.
- The relay origin is baked as an absolute URL like the media relay's and retargeted on every mount
  by generalising `lib/asset-retarget.ts` to both `/api/asset` and `/api/relay`, so a project built
  on localhost still works on production and on shared links.

### 5. The build rules
- RUNTIME_RULES' API rule becomes: never call external APIs or backends **except the connections
  given below, only through `src/api/client.ts`**; everything else stays local mock data. Plus the
  `<api>` directive rule (when to emit it, never put the key in a source file, ask when endpoints or
  key are missing).
- `renderApiConnections(apis)` (in `lib/prompts.ts`) adds, for the first build **and** for edit turns
  (`buildIterationSystemPrompt` gains the block): each connection's endpoints (method, path,
  description, sample) and how to use them — import `api` from `src/api/client`, load on mount with
  a loading state, show the Thai error with a retry, make screens that change data call the real
  POST/PUT/PATCH/DELETE and refresh after it, never copy the key or base URL into another file, keep
  mock data only for what no endpoint covers.

## Not in this change
- Server-side key injection (keys out of code) — the owner chose embedding; the relay could do it
  later without changing the client's shape.
- Reaching APIs inside a customer's private network.
- The Code Runner rebuild calling the APIs from its own server — CRN receives the client file as is.
- Built-in domain templates in `lib/skills/*.ts`; a screen in the studio listing the project's
  connections (the chat confirms each add/remove; the Code tab shows `src/api/client.ts`).

## Tests (vitest, `lib/__tests__`)
- `api-connections.test.ts`: schema accepts a valid connection; rejects a non-http(s) base URL, a bad
  id, > 30 endpoints, an unknown method; `effectiveApis` lets the project's connection win by id;
  db-mapper round trips for templates and projects.
- `api-client.test.ts`: the written client joins URLs, embeds the headers, targets the relay with the
  project id, types the connection ids, and escapes values safely in TS source.
- `relay.test.ts` (route handler, the network stubbed at `resolvePublicTarget`): 403 outside every
  base URL, 400 for a private address, forwards only declared headers, caps request and response,
  answers OPTIONS, sets CORS/CORP/CSP headers, rate-limits.
- `stream-parse` tests: `<api>` and `<api-remove>` are parsed; invalid JSON is reported, not saved.
- `prompts.test.ts`: the connections block appears in build and edit prompts only when there are
  connections; the "never call external APIs" rule carries the exception and the directive rule.
- `asset-retarget.test.ts`: `/api/relay` URLs are retargeted like `/api/asset`.
- Manual: a template with a public test API → build → list, create, edit, delete; then, in another
  project, add an API by prompt → the same; both again on a shared link.

## Release
- Migration 0070 applied to production at release (needs the owner's OK), version 0.133.0
  (feature), changelog entry and a `/guide` section on adding an API to a template or by prompt
  (`guide:` link).
