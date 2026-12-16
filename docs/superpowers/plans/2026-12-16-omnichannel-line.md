# รวมแชทลูกค้า + LINE จริง — Implementation Plan

> Executed inline (owner rule: no subagents). Steps are test-first.

**Goal:** module `ch` (รวมแชทลูกค้า) in the marketplace, and real LINE for projects made from it.

**Spec:** docs/superpowers/specs/2026-12-16-omnichannel-line-design.md

**Tech:** Next.js 16 route handlers (nodejs runtime), Supabase service role, vitest, module kit (demo/modules).

## Global constraints

- Channel secret / access token: only in `fittbuilder_line_channels`, read by service role; never in a response, file, log.
- Demo key: 32 random bytes base64url; only its sha256 hex is stored.
- CORS `*` + `Cross-Origin-Resource-Policy: cross-origin` on the demo-facing routes (same as /api/relay).
- UI text Thai. Sample data invented; no New Better names.
- Module files only under `demo/modules/ch/`; `npm run modules:sync` after any change there.

## Tasks

### 1. LINE rules (pure) — `lib/line/rules.ts`
- `verifySignature(rawBody: string, signature: string | null, secret: string): boolean` (HMAC-SHA256 base64, timingSafeEqual, false on missing/length mismatch).
- `eventsOf(body: unknown): InboundEvent[]` — message/follow/unfollow from `source.type === "user"`; text, or a Thai label per message type; keeps webhookEventId, replyToken, timestamp.
- `sendWay(lastInbound: { replyToken: string | null; receivedAt: number; replyUsedAt: number | null } | null, now: number): "reply" | "push"` — reply when unused and `now - receivedAt < 55_000`.
- `newDemoKey(): string`, `keyHash(key: string): string`.
- `lineLinkSource(link: LineLink | null): string` — the file a project gets at `src/modules/ch/line-link.ts`.
- Test: `lib/__tests__/line-rules.test.ts`.

### 2. LINE platform calls — `lib/line/platform.ts`
- `linePlatform(token, fetchImpl = fetch)` → `{ botInfo, setWebhook, testWebhook, profile, reply, push }` against `https://api.line.me/v2/bot/...`; errors become `LineError(status, thaiMessage)`.
- Test with a fake fetch: `lib/__tests__/line-platform.test.ts`.

### 3. Storage — migration `supabase/migrations/0075_line_channels.sql`, `lib/line/store.ts`
- Tables `fittbuilder_line_channels`, `fittbuilder_line_events`, `fittbuilder_line_people` (RLS on, no policies).
- Store functions (server-only, admin client): channel by id / by project, save (replace) channel, delete, insert events (ignore duplicate webhookEventId), sweep > 30 days, events after id, people missing, save person, last inbound of a user, mark reply used, has user.
- Update `lib/db/types.ts` for the three tables.

### 4. Handlers + routes — `lib/line/handlers.ts`, `app/api/line/**`
- Handlers take deps `{ store, platform(token) }` so tests run without network/DB:
  `connect`, `status`, `disconnect`, `receiveWebhook`, `readEvents`, `sendText`.
- Routes: `connect` (signed in + `fittbuilder_can_edit_project`), `webhook/[channel]`, `[channel]/events`, `[channel]/send` (Bearer key, CORS, rate limits).
- Test: `lib/__tests__/line-handlers.test.ts` (fake store + fake platform).

### 5. Module `ch` — `demo/modules/ch/*`, `lib/modules/chat/ch.ts`
- data.ts: types, invented seed on the real clock, window rules, SLA, assignment, reply/assign/resolve/notes/tags/merge/unmerge/quick replies/rules/automations/channel toggles, audit for every action, `absorbLine(events, people)`.
- line-link.ts (null), line.ts (poll + send through the link), screen.tsx (overview + sections), inbox.tsx, people.tsx (contacts + orders), setup.tsx (quick replies, routing & SLA, automations, channels, audit).
- Catalogue: family `chat` in types (FAMILY_ORDER, SYSTEM_NAMES), registry (MODULES, FAMILIES), icons (MessagesSquare), `/erp` SCREENS + roles (admin, new `cs`).
- Test: `lib/__tests__/modules-ch-actions.test.ts`.

### 6. Studio — `components/studio/LineConnect.tsx`
- Button when the project has `src/modules/ch/line-link.ts`; panel: secret + token, connect/disconnect, OA name, webhook result, the warning and LINE console steps. Writes `line-link.ts` as a new undoable version and reboots the preview.

### 7. Release pieces
- `lib/changelog.ts` 0.141.0 (guide section), `lib/guide.ts` section, full vitest, `tsc --incremental false`, `next build --webpack`, run in a browser: /erp chat module, a project from it, simulated signed webhook end to end once the migration is applied (owner OK).
