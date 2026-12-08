# Real APIs in Skill Templates and in the studio — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A template author or a studio prompt adds API connections; every demo of that template/project reads and writes them through our relay, with the key embedded in a client file we write.

**Architecture:** One `ApiConnection` model (zod) shared by templates (`fittbuilder_skill_templates.apis`) and projects (`fittbuilder_projects.apis`). The generate route ships `src/api/client.ts` (written by us) every turn and saves `<api>` directives from the model. A public relay `/api/relay` forwards any method to a connection's base URL after an SSRF check; a signed-in `/api/relay/try` serves the editors' "ลองเรียก".

**Tech Stack:** Next.js 16 route handlers (Node runtime), Supabase (service role in routes), zod, vitest, React client components.

**Spec:** `docs/superpowers/specs/2026-12-08-template-api-design.md`

## Global Constraints

- UI and user-facing messages in Thai.
- Limits: ≤ 5 connections per template and per project; ≤ 30 endpoints and ≤ 10 headers per connection; sample ≤ 20 KB; request body ≤ 1 MB; response ≤ 5 MB; timeout 15 s; relay rate limit 240/min per IP.
- Methods: GET, POST, PUT, PATCH, DELETE (+ OPTIONS preflight). Connection id: `^[a-z][a-z0-9-]{0,23}$`.
- Never to a private/internal address (reuse `isPrivateAddress` via `resolvePublicTarget`); any port is allowed on a public address (ruling: APIs run on 8080 etc.; spec says "everything callable").
- Tests: `npx vitest run`; typecheck: `npx next typegen && npx tsc --noEmit --incremental false`. No push; migration 0070 is applied to production only with the owner's OK.
- Ruling vs spec: `ProjectRecord.apis` is not added — the studio never reads it in this change and `projectToRow` must not write it (like `runner_last`); the route reads `apis` server-side.

## Review Focus

1. A URL that only looks inside the base: `https://api.example.com.evil.com/x`, `https://api.example.com/v1/../admin`, `https://API.example.com/v1/x` → compared on the parsed, normalised URL; the first two refused, the third allowed. (Task 1 test)
2. The model copies the key into a page file despite the rule → the turn's reply warns which file holds it. (Task 5 test on `keyLeaks`)
3. A response that is not JSON (HTML error page, image, empty 204) → the relay passes it through sandboxed; the client throws an `ApiError` with the status for non-2xx and returns `null` for an empty body. (Tasks 2 and 3 tests)
4. A project with no connections, or a deleted project, calling the relay → 403, never a fetch. (Task 2 test)
5. A template's key changed after the demo was built → the next turn ships the new client (Task 5 route wiring; manual check in Task 7).

---

### Task 1: The connection model, its columns and its editor schema

**Files:** Create `lib/skills/api.ts`, `supabase/migrations/0070_api_connections.sql`, `lib/__tests__/api-connections.test.ts`. Modify `lib/skills/types.ts` (SkillTemplate `apis?: ApiConnection[]`), `lib/skills/db-mapper.ts` (row `apis`, mapping both ways), `lib/skills/admin-schema.ts` (body/update accept `apis`, `bodyToRow`/`updateToRow` write it), `lib/db/types.ts` (both tables' Row/Insert/Update gain `apis: Json | null`).

**Interfaces — Produces:**
- `apiConnectionSchema`, `apiConnectionsSchema` (zod, limits above), `type ApiConnection`, `type ApiEndpoint`, `type ApiMethod`.
- `effectiveApis(template: ApiConnection[] | undefined, project: ApiConnection[] | undefined): ApiConnection[]` — template first, project replaces same id.
- `connectionFor(apis: ApiConnection[], url: string): ApiConnection | null` — parsed + normalised; same origin (case-insensitive host) and path starts with the base path at a segment boundary.
- `applyApiDirectives(current: ApiConnection[], directives: ApiDirective[]): { apis: ApiConnection[]; notes: string[] }` with `type ApiDirective = { kind: "add"; json: string } | { kind: "remove"; id: string }` — invalid JSON/schema → unchanged + Thai note naming the problem; > 5 after add → refused with note.

- [ ] Step 1: tests — valid connection parses; rejects `ftp://` base, id `ERP!`, 31 endpoints, method `TRACE`; `effectiveApis` project wins by id; `connectionFor` cases from Review Focus 1; `applyApiDirectives` add/replace/remove/invalid/sixth; db-mapper round trip of `apis`.
- [ ] Step 2: `npx vitest run lib/__tests__/api-connections.test.ts` → FAIL (module missing).
- [ ] Step 3: implement; migration: `alter table fittbuilder_skill_templates add column if not exists apis jsonb; alter table fittbuilder_projects add column if not exists apis jsonb; notify pgrst, 'reload schema';`
- [ ] Step 4: tests PASS; typecheck clean.
- [ ] Step 5: commit `feat(api): API connections on templates and projects (model, columns)`.

### Task 2: The relay

**Files:** Modify `lib/asset-check.ts` (`resolvePublicTarget(url, opts?: { anyPort?: boolean })`). Create `lib/relay.ts` (core), `app/api/relay/route.ts`, `app/api/relay/try/route.ts`, `lib/skills/api-server.ts` (server-only), `lib/__tests__/relay.test.ts`. Modify `lib/supabase/middleware.ts` (public `/api/relay`, not `/api/relay/try`).

**Interfaces:**
- Consumes: Task 1 `connectionFor`, `effectiveApis`, `ApiConnection`.
- Produces: `relay(req: Request, deps: RelayDeps): Promise<Response>` where `RelayDeps = { apisFor(projectId: string): Promise<ApiConnection[]>; send(target: PublicTarget, init: { method: string; headers: Record<string,string>; body?: Uint8Array }): Promise<{ status: number; contentType: string; body: Uint8Array } | { error: "unreachable" | "timeout" | "too-large" | "too-many-redirects" }>; resolve(url: string): Promise<PublicTarget | null> }`; `projectApis(projectId): Promise<ApiConnection[]>` (api-server.ts: project row `skill_id`, `apis` + `resolveSkillForProject`); `sendToTarget` (the real `send`, dials the validated address, TLS servername = hostname, caps 5 MB, 15 s, redirects GET/HEAD only ≤ 3 re-resolved).
- Response headers on every answer: `Access-Control-Allow-Origin: *`, `Cross-Origin-Resource-Policy: cross-origin`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: sandbox; default-src 'none'`. OPTIONS → 204 with `Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE` and `Access-Control-Allow-Headers: content-type, accept, <connection header names>`.
- `/api/relay/try`: POST `{ connection: ApiConnection, method, path, body? }`, signed-in user (`getUser` from the existing server auth helper), same resolve/send, returns `{ status, contentType, text }` (first 2 KB).

- [ ] Step 1: tests with fake deps — 400 without `p`/`url`; 403 when no connection matches (and `send` never called); 400 when `resolve` returns null (private); forwards only declared header names + content-type/accept; body > 1 MB → 413; upstream non-JSON passes through with the four headers; OPTIONS answer; upstream `too-large` → 502 "ข้อมูลใหญ่เกิน"; timeout → 504.
- [ ] Step 2: run → FAIL. Step 3: implement (route wires `projectApis`, `sendToTarget`, `resolvePublicTarget(url, { anyPort: true })`, `rateLimit(\`relay:${clientIp}\`, 240)`). Step 4: PASS + typecheck.
- [ ] Step 5: commit `feat(api): a relay that sends a demo's API calls to its connections`.

### Task 3: The client we write, and its address on every mount

**Files:** Create `lib/skills/api-client.ts`, `lib/__tests__/api-client.test.ts`. Modify `lib/asset-retarget.ts` (regex and target cover `/api/relay?` as well as `/api/asset?url=`), `lib/__tests__/asset-retarget.test.ts`.

**Interfaces:**
- Consumes: Task 1 types.
- Produces: `API_CLIENT_PATH = "src/api/client.ts"`; `apiClientSource(apis: ApiConnection[], at: { siteUrl: string; projectId: string }): string` — exports `type ApiConnectionId`, `class ApiError extends Error { status: number }`, `async function api<T = unknown>(connection: ApiConnectionId, path: string, init?: { method?: ApiMethod; body?: unknown }): Promise<T>`; JSON body → `content-type: application/json`; empty body → `null`; non-2xx → `ApiError` with Thai message `เรียก API ไม่สำเร็จ (สถานะ <n>)`; every literal emitted with `JSON.stringify`.

- [ ] Step 1: tests — source contains the relay base `${siteUrl}/api/relay?p=${projectId}&url=`, each header pair, the union of ids; a value with quotes/backticks/`*/` round-trips (evaluate the emitted object literal via `new Function` on the extracted constant); retarget rewrites `http://localhost:3000/api/relay?p=…` to the given origin and leaves other URLs.
- [ ] Step 2: FAIL. Step 3: implement. Step 4: PASS.
- [ ] Step 5: commit `feat(api): the demo's API client, written by the studio`.

### Task 4: The build rules

**Files:** Modify `lib/prompts.ts`; create `lib/__tests__/api-prompt.test.ts`.

**Interfaces:**
- Consumes: Task 1 types, Task 3 `API_CLIENT_PATH`.
- Produces: `renderApiConnections(apis: ApiConnection[]): string`; `buildGenerationSystemPrompt(spec?, persona?, skill?, kit?, apis?: ApiConnection[])`; `buildIterationSystemPrompt(persona?, apis?: ApiConnection[])`.
- The RUNTIME_RULES line becomes: "Never call external APIs or backends yourself — EXCEPT the API connections listed under API CONNECTIONS, and only through `api()` from src/api/client.ts. All other data is local mock data in the React code." plus a rule for `<api>` / `<api-remove id=""/>`: emit only when the user's message gives the API (address + endpoints or what to fetch) — JSON exactly in the ApiConnection shape — ask instead when the address, endpoints or key are missing, and never write a key or base URL into any source file.
- The block (both prompts, only when `apis.length`): per connection id, name, base URL, each endpoint `METHOD path — description` and its sample (≤ 20 KB, fenced), and the usage rules from spec §5.

- [ ] Step 1: tests — no connections → no "API CONNECTIONS" block in either prompt and the exception sentence still present; with a connection → block in both, listing `GET /orders` and its sample, and not the header value; directive rule present in both.
- [ ] Step 2: FAIL. Step 3: implement. Step 4: PASS (plus existing `edit-prompt`, `motion-prompt` tests).
- [ ] Step 5: commit `feat(api): build and edit rules for API connections and the <api> directive`.

### Task 5: Parse `<api>`, wire the generate route

**Files:** Modify `lib/stream-parse.ts` (+ tests in `lib/__tests__/stream-parse.test.ts`), `app/api/generate/route.ts`; add `keyLeaks(files: ProjectFiles, apis: ApiConnection[]): string[]` to `lib/skills/api.ts` (+ test in api-connections.test.ts).

**Interfaces:**
- Consumes: Tasks 1–4.
- Produces: `FileStreamParser.push()` returns `apis: ApiDirective[]` (from `<api>…</api>` and `<api-remove id="…"/>`, removed from the buffer like `<deps>`).
- Route: after `skill` resolves, `projectApisRaw` = project row `apis` (only with `ctxProjectId`); `apis = effectiveApis(skill?.apis, projectApisRaw)`; prompts receive `apis`; when `ctxProjectId && siteUrl && apis.length`, ship `API_CLIENT_PATH` before the model writes and treat it as shipped (the model's version of it is ignored). Collected directives are applied after the stream with `applyApiDirectives(projectApisRaw ?? [], …)`; when changed: update `fittbuilder_projects.apis` (service role), recompute `apis`, re-ship the client; notes + `keyLeaks` warnings (`กุญแจของ API อยู่ในไฟล์ <path> ด้วย — ควรใช้ผ่าน src/api/client.ts เท่านั้น`) join the final reply like `assetNote`.

- [ ] Step 1: tests — parser yields add/remove directives and strips them from the note; `keyLeaks` finds a header value (≥ 8 chars) in `src/pages/A.tsx` and ignores `src/api/client.ts`.
- [ ] Step 2: FAIL. Step 3: implement parser, `keyLeaks`, route wiring. Step 4: PASS; full suite; typecheck.
- [ ] Step 5: commit `feat(api): the studio adds API connections from a prompt and ships the client every turn`.

### Task 6: The editors

**Files:** Create `components/skills/ApiConnectionsEditor.tsx`. Modify `components/admin/SkillTemplateForm.tsx` (state `apis`, payload `apis`), `components/org/DomainSkillStudio.tsx` (section "API ของ workspace" under the saved specialist), `lib/org-skills.ts` (`saveOrgSkillApis(orgId: string, apis: ApiConnection[]): Promise<void>`, select list gains `apis`).

**Interfaces:** Consumes Task 1 schema (validate before save, Thai error per field), Task 2 `/api/relay/try`. Props: `ApiConnectionsEditor({ value: ApiConnection[]; onChange(next: ApiConnection[]): void })`.

- [ ] Step 1: implement (base URL, headers with show/hide, endpoint rows, ลองเรียก showing status + first 2 KB and filling an empty sample, the key warning line, add/remove connection, limits enforced by disabled add buttons).
- [ ] Step 2: typecheck; run the app in the worktree on a spare port (not 3000) and drive both editors in the browser: add, try, save, reload.
- [ ] Step 3: commit `feat(api): edit API connections in the admin template form and the workspace specialist`.

### Task 7: End to end, changelog, guide

**Files:** Modify `lib/changelog.ts` (0.133.0 feature entry, `guide: "template-api"`), `lib/guide.ts` (section `template-api`: adding an API to a template, adding one by prompt, the key warning).

- [ ] Step 1: manual on the worktree app with a local database? — no: production data is not touched; use a public test API (e.g. a JSON placeholder service) in a test template on the local dev stack if it runs, otherwise verify the client + relay against the public API from a scratch preview, and record what was and was not verified.
- [ ] Step 2: full suite + typecheck. Step 3: commit `docs(changelog): 0.133.0, real APIs in templates and from the studio`.
