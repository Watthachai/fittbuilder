# รวมแชทลูกค้า (omnichannel inbox) in the marketplace, with real LINE

Date: 2026-12-16. Owner asked: "แล้วก็ module marketplace อันต่อไปครับ … ทำเหมือนของพี่ Niran เลย",
then "อยากได้ line จริงเลย".

## Intent

A workspace member (Sarunporn) built an omnichannel inbox prototype in the studio for a customer
(project 0776a4e6…, "Omnichannel Inbox - บริษัท", 94 files, React + Vite, mock data). The owner wants
it in the marketplace the way the expense system was brought in: ported onto the shared module kit,
a system card of its own, buyable and composable like every other module.

The owner also wants it to talk to a real LINE Official Account in the first round, so a sales
person can say "add our OA and type something" and the message appears in the demo's inbox, and a
reply typed in the demo arrives in LINE.

## Goals

- A new family/system **รวมแชทลูกค้า** with ONE module `ch` (owner did not want the ex/exa split
  surprise again; agent and supervisor screens are always bought together).
- The prototype's behaviour, on the kit: unified inbox (3 panes), contacts with duplicate merge,
  marketplace orders, quick replies, assignment rules + SLA + business hours, automations
  (welcome / away), channel settings for 7 platforms, dashboard, audit log.
- The prototype's stated limitation closed: the audit log records every new action.
- Real LINE in projects made from the module: FITT Builder receives the OA's webhook, stores the
  events, the demo polls them; replies go back through FITT Builder.

## Non-goals

- Real Facebook, Instagram, TikTok, Shopee, Lazada (stay simulated).
- Real LINE in the public `/erp` trial: it is one shared demo that anyone can open, so real people's
  messages must not appear there. `/erp` stays simulated and says that LINE connects in a project.
- Production chat for a customer's daily work. The delivered system keeps its own receiver
  (answer to Sarunporn's question 1); FITT Builder's receiver is for demos and pilots.
- Images, stickers, files from LINE beyond a text label ("[รูปภาพ]", "[สติกเกอร์]").

## Anti-goals

- A channel secret or access token reaching a browser, a project file, a log or a response.
- A demo that can message anyone on LINE: replies only go to people who wrote to that OA first.
- Real customer data in the template: the prototype's company and staff (`@newbetter.co.th`) are
  replaced by the marketplace's sample company and invented people.

## Approaches considered

1. **FITT Builder as the receiver (chosen).** New routes on the existing server, tables in the
   existing database, the demo polls. Works today for every project; no new service to run.
2. A separate small service per connection (Cloud Run / function). Closer to production but a new
   deployable, new secrets path and new cost for every demo — the wrong weight for a demo feature.
3. Supabase Realtime push into the demo instead of polling. Faster, but the demo would need a
   Supabase client and channel authorisation inside WebContainer and share pages; polling every
   3 s is enough for a chat demo and has one moving part.

## Decisions

### Module `ch`

- Family `chat`, system name "รวมแชทลูกค้า", icon `MessagesSquare` (added to MODULE_ICONS),
  sapCode `CRM-IC` (search alias only), tier base, provides `chatContact`, `conversation`,
  needs nothing — no other system is pulled into a project. effortDays 15, maPerMonth 5,000
  (my call: one and a half times the expense module).
- Overview + sections: กล่องข้อความรวม · ลูกค้า · ออเดอร์ Marketplace · ข้อความตอบด่วน ·
  กฎแจกงานและ SLA · ระบบอัตโนมัติ · ตั้งค่าช่องทาง · บันทึกประวัติ.
- Who is working is picked at the top ("ทำงานในฐานะ") from invented staff with the four prototype
  roles; a Viewer cannot reply, an Agent cannot change settings — the same rule the prototype's
  menu enforced, kept as disabled actions.
- Data and rules live in `demo/modules/ch/data.ts` (kit `commit`/`useData` store): reply window
  per platform (Meta 24 h with a 7-day human-agent tag, TikTok 48 h, Shopee 7 days and 600
  characters, LINE / TikTok Shop / Lazada open), first-response SLA counted from the demo's TODAY,
  round-robin / least-busy assignment, merge and unmerge of duplicate contacts, every action
  appended to the audit log.
- `/erp`: the module is added to the admin role and a new role ฝ่ายบริการลูกค้า (cs).

### Real LINE

- **Tables** (migration 0075, service role only, RLS on with no policies):
  - `fittbuilder_line_channels`: one per project (unique project_id, cascade on project delete):
    bot user id/name/basic id/picture, channel secret, access token, sha256 of the demo key,
    who connected, when.
  - `fittbuilder_line_events`: inbound message/follow/unfollow and outbound replies; unique
    webhookEventId (LINE redelivers); reply token + when it arrived; kept 30 days (swept on
    every webhook).
  - `fittbuilder_line_people`: display name and picture per LINE user, filled lazily.
- **Routes** (all `runtime = "nodejs"`):
  - `POST/GET/DELETE /api/line/connect` — signed in and `fittbuilder_can_edit_project`. POST takes
    the channel secret and access token, checks the token with `GET /v2/bot/info`, stores the
    channel, sets the webhook with `PUT /v2/bot/channel/webhook/endpoint`, runs
    `POST /v2/bot/channel/webhook/test`, and returns the OA's name and the demo key once. GET
    tells the studio whether a project is connected (never the secrets). DELETE removes the
    channel and its events.
  - `POST /api/line/webhook/[channel]` — public; LINE signs it. HMAC-SHA256 of the raw body with
    the channel secret, base64, compared in constant time against `x-line-signature`; anything
    else is 401 and nothing is stored. A body with no events (LINE's check) is 200.
  - `GET /api/line/[channel]/events?after=` and `POST /api/line/[channel]/send` — for the demo;
    `Authorization: Bearer <demo key>`, CORS `*` and CORP `cross-origin` like the relay. Send uses
    the person's reply token when it is unused and under 55 s old (LINE: once, within one minute),
    else a push; only to a LINE user who has an event on that channel; 5,000 characters max.
- **The demo's side**: `src/modules/ch/line-link.ts` ships as `null`. Connecting in the studio
  rewrites it in the project with `{ api, key, name, basicId }` (a new undoable version, like
  adding a package); disconnecting writes `null` back. The module polls every 3 s while the page is
  visible and turns each LINE user into a contact and a LINE conversation marked "LINE จริง".
- **Who sees what**: the demo key is in the project's code, so anyone who can open that demo
  (studio, short share link) sees and can answer its LINE chats. The studio says so beside the
  connect button: connect an OA meant for demos.
- **Studio**: a "เชื่อม LINE" button (shown when the project has the `ch` module) opens a panel:
  paste the channel secret and channel access token, connect, see the OA's name and the webhook
  result, disconnect. Steps to do in LINE's own consoles (Messaging API on, auto-reply off) are
  listed there.

## Left to the builder

Screen layout within the kit's look, the sample data itself (invented, Thai, plausible), test
names, and where the panel button sits in the studio chrome.

## Release

Migration 0075 needs the owner's OK before it touches production. Evening batch per the release
rule. A real LINE test needs an OA's channel secret and token, typed by the owner into the panel.
