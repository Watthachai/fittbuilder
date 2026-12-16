import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { connect, disconnect, readEvents, receiveWebhook, sendText, status } from "@/lib/line/handlers";
import type { ChannelRow, EventRow, LineDeps, LineStore, PersonRow } from "@/lib/line/handlers";
import { LineError } from "@/lib/line/platform";
import type { InboundEvent } from "@/lib/line/rules";

/**
 * The LINE routes' work, end to end on a fake database and a fake LINE: an OA
 * connects and gets its webhook set, only LINE's signed webhooks are stored,
 * the demo reads them with its own key and replies only to people who wrote.
 */

const SITE = "https://builder.example";
const SECRET = "0123456789abcdef0123456789abcdef";
const NOW = 1_765_000_000_000;

type Sent = { way: "reply" | "push"; to: string; text: string };

function memoryStore(): LineStore & { rows: { channels: ChannelRow[]; events: (EventRow & { channelId: string; eventId: string | null; replyToken: string | null; replyUsedAt: number | null; createdAt: number })[]; people: (PersonRow & { channelId: string })[] } } {
  const rows = { channels: [] as ChannelRow[], events: [] as never[], people: [] as never[] } as ReturnType<typeof memoryStore>["rows"];
  let seq = 0;
  let ch = 0;
  return {
    rows,
    channel: async (id) => rows.channels.find((c) => c.id === id) ?? null,
    channelOfProject: async (pid) => rows.channels.find((c) => c.projectId === pid) ?? null,
    replaceChannel: async (row) => {
      rows.channels = rows.channels.filter((c) => c.projectId !== row.projectId);
      const saved: ChannelRow = { ...row, id: `ch-${++ch}`, connectedAt: new Date(NOW).toISOString() };
      rows.channels.push(saved);
      return saved;
    },
    removeChannel: async (pid) => {
      const before = rows.channels.length;
      const gone = rows.channels.filter((c) => c.projectId === pid).map((c) => c.id);
      rows.channels = rows.channels.filter((c) => c.projectId !== pid);
      rows.events = rows.events.filter((e) => !gone.includes(e.channelId));
      return rows.channels.length < before;
    },
    addInbound: async (channelId, events: InboundEvent[]) => {
      for (const e of events) {
        if (rows.events.some((x) => x.channelId === channelId && x.eventId === e.eventId)) continue;
        rows.events.push({
          id: ++seq, channelId, eventId: e.eventId, direction: "in", kind: e.kind, userId: e.userId, text: e.text,
          at: new Date(e.at).toISOString(), replyToken: e.replyToken, replyUsedAt: null, createdAt: NOW,
        });
      }
    },
    sweep: async (channelId, before) => {
      rows.events = rows.events.filter((e) => e.channelId !== channelId || e.createdAt >= before.getTime());
    },
    eventsAfter: async (channelId, after, limit) =>
      rows.events.filter((e) => e.channelId === channelId && e.id > after).slice(0, limit).map(({ id, direction, kind, userId, text, at }) => ({ id, direction, kind, userId, text, at })),
    people: async (channelId, ids) => rows.people.filter((p) => p.channelId === channelId && ids.includes(p.userId)).map(({ userId, name, picture }) => ({ userId, name, picture })),
    savePerson: async (channelId, p) => {
      rows.people = rows.people.filter((x) => !(x.channelId === channelId && x.userId === p.userId));
      rows.people.push({ ...p, channelId });
    },
    lastInbound: async (channelId, userId) => {
      const e = [...rows.events].reverse().find((x) => x.channelId === channelId && x.userId === userId && x.direction === "in" && x.kind === "message");
      return e ? { id: e.id, replyToken: e.replyToken, receivedAt: e.createdAt, replyUsedAt: e.replyUsedAt } : null;
    },
    takeReplyToken: async (id) => {
      const e = rows.events.find((x) => x.id === id);
      if (!e || e.replyUsedAt !== null) return false;
      e.replyUsedAt = NOW;
      return true;
    },
    addOutbound: async (channelId, userId, text) => {
      const row = { id: ++seq, channelId, eventId: null, direction: "out" as const, kind: "message" as const, userId, text, at: new Date(NOW).toISOString(), replyToken: null, replyUsedAt: null, createdAt: NOW };
      rows.events.push(row);
      return { id: row.id, direction: row.direction, kind: row.kind, userId, text, at: row.at };
    },
  };
}

function fakeLine(opts: { badToken?: boolean; webhookFails?: string; profileFails?: boolean } = {}) {
  const sent: Sent[] = [];
  const webhooks: string[] = [];
  const profiles: string[] = [];
  const platform = (token: string) => ({
    botInfo: async () => {
      if (opts.badToken || token !== "good-token") throw new LineError(401, "LINE ไม่รับ Channel access token นี้");
      return { userId: "Ubot", basicId: "@demo123", displayName: "OA ทดสอบ", pictureUrl: "https://example.test/oa.png" };
    },
    setWebhook: async (url: string) => {
      webhooks.push(url);
      return {};
    },
    testWebhook: async () => (opts.webhookFails ? { success: false, reason: "ERROR_STATUS_CODE", detail: opts.webhookFails } : { success: true }),
    profile: async (userId: string) => {
      profiles.push(userId);
      if (opts.profileFails) throw new LineError(404, "LINE ไม่พบสิ่งที่ขอ");
      return { userId, displayName: `ชื่อของ ${userId}`, pictureUrl: undefined };
    },
    reply: async (_token: string, text: string) => {
      sent.push({ way: "reply", to: "(token)", text });
      return {};
    },
    push: async (to: string, text: string) => {
      sent.push({ way: "push", to, text });
      return {};
    },
  });
  return { platform, sent, webhooks, profiles };
}

let store: ReturnType<typeof memoryStore>;
let line: ReturnType<typeof fakeLine>;
let deps: LineDeps;
beforeEach(() => {
  store = memoryStore();
  line = fakeLine();
  deps = { store, platform: line.platform as unknown as LineDeps["platform"], now: () => NOW, sendBudget: async () => true };
});

const signed = (body: unknown, secret = SECRET) => {
  const raw = new TextEncoder().encode(JSON.stringify(body));
  return { raw, signature: createHmac("sha256", secret).update(raw).digest("base64") };
};
const message = (id: string, userId: string, text: string, replyToken = `rt-${id}`) => ({
  webhookEventId: id, type: "message", timestamp: NOW - 1000, replyToken, source: { type: "user", userId }, message: { id, type: "text", text },
});

async function connected() {
  const r = await connect({ projectId: "p1", secret: SECRET, token: "good-token", userId: "u1", site: SITE }, deps);
  if (r.status !== 200) throw new Error("connect failed");
  return r.body as { link: { api: string; key: string }; webhook: { url: string; ok: boolean } };
}

describe("connecting an OA", () => {
  it("checks the token with LINE, stores the channel, sets and tests its webhook, and hands the demo its key once", async () => {
    const r = await connect({ projectId: "p1", secret: ` ${SECRET} `, token: " good-token ", userId: "u1", site: SITE }, deps);
    expect(r.status).toBe(200);
    const body = r.body as { channel: { name: string; basicId: string }; link: { api: string; key: string; name: string; basicId: string }; webhook: { url: string; ok: boolean } };
    const saved = store.rows.channels[0];
    expect(saved).toMatchObject({ projectId: "p1", botUserId: "Ubot", botName: "OA ทดสอบ", secret: SECRET, token: "good-token" });
    expect(body.channel).toMatchObject({ name: "OA ทดสอบ", basicId: "@demo123" });
    expect(body.webhook).toEqual({ url: `${SITE}/api/line/webhook/${saved.id}`, ok: true, reason: null });
    expect(line.webhooks).toEqual([`${SITE}/api/line/webhook/${saved.id}`]);
    expect(body.link).toMatchObject({ api: `${SITE}/api/line/${saved.id}`, name: "OA ทดสอบ", basicId: "@demo123" });
    expect(saved.keyHash).not.toContain(body.link.key);
    expect(JSON.stringify(body)).not.toContain(SECRET);
    expect(JSON.stringify(body)).not.toContain("good-token");
  });

  it("refuses a token LINE does not accept, and stores nothing", async () => {
    const r = await connect({ projectId: "p1", secret: SECRET, token: "bad", userId: "u1", site: SITE }, deps);
    expect(r.status).toBe(400);
    expect((r.body as { error: string }).error).toMatch(/Channel access token/);
    expect(store.rows.channels).toEqual([]);
  });

  it("refuses an empty secret or token before asking LINE", async () => {
    expect((await connect({ projectId: "p1", secret: " ", token: "good-token", userId: "u1", site: SITE }, deps)).status).toBe(400);
    expect((await connect({ projectId: "p1", secret: SECRET, token: "", userId: "u1", site: SITE }, deps)).status).toBe(400);
  });

  it("still connects when LINE's webhook test fails, and says why", async () => {
    line = fakeLine({ webhookFails: "401 Unauthorized" });
    deps = { ...deps, platform: line.platform as unknown as LineDeps["platform"] };
    const r = await connect({ projectId: "p1", secret: SECRET, token: "good-token", userId: "u1", site: SITE }, deps);
    expect(r.status).toBe(200);
    expect((r.body as { webhook: { ok: boolean; reason: string } }).webhook).toMatchObject({ ok: false, reason: expect.stringContaining("401") });
  });

  it("replaces the project's earlier OA, so the old key stops working", async () => {
    const first = await connected();
    const second = await connected();
    expect(store.rows.channels).toHaveLength(1);
    const oldId = first.link.api.split("/").pop()!;
    expect((await readEvents({ channelId: oldId, key: first.link.key, after: 0 }, deps)).status).toBe(404);
    const newId = second.link.api.split("/").pop()!;
    expect((await readEvents({ channelId: newId, key: second.link.key, after: 0 }, deps)).status).toBe(200);
  });

  it("is reported without secrets, and removed on disconnect", async () => {
    await connected();
    const s = await status("p1", SITE, deps);
    expect(s).toMatchObject({ connected: true, name: "OA ทดสอบ", basicId: "@demo123" });
    expect(JSON.stringify(s)).not.toContain(SECRET);
    expect(await disconnect("p1", deps)).toBe(true);
    expect(await status("p1", SITE, deps)).toEqual({ connected: false });
  });
});

describe("a webhook from LINE", () => {
  it("is stored when signed with the channel secret, once even if LINE redelivers it", async () => {
    const { link } = await connected();
    const id = link.api.split("/").pop()!;
    const { raw, signature } = signed({ destination: "Ubot", events: [message("e1", "U1", "สนใจสินค้าครับ")] });
    expect((await receiveWebhook({ channelId: id, raw, signature }, deps)).status).toBe(200);
    expect((await receiveWebhook({ channelId: id, raw, signature }, deps)).status).toBe(200);
    expect(store.rows.events.map((e) => e.text)).toEqual(["สนใจสินค้าครับ"]);
  });

  it("is refused and not stored when the signature is wrong", async () => {
    const { link } = await connected();
    const id = link.api.split("/").pop()!;
    const { raw } = signed({ events: [message("e1", "U1", "ปลอม")] });
    const forged = signed({ events: [message("e1", "U1", "ปลอม")] }, "another-secret").signature;
    expect((await receiveWebhook({ channelId: id, raw, signature: forged }, deps)).status).toBe(401);
    expect((await receiveWebhook({ channelId: id, raw, signature: null }, deps)).status).toBe(401);
    expect(store.rows.events).toEqual([]);
  });

  it("answers LINE's empty check request, and 404 for a channel that is not connected", async () => {
    const { link } = await connected();
    const id = link.api.split("/").pop()!;
    const check = signed({ destination: "Ubot", events: [] });
    expect((await receiveWebhook({ channelId: id, ...check }, deps)).status).toBe(200);
    expect((await receiveWebhook({ channelId: "nope", ...check }, deps)).status).toBe(404);
  });

  it("drops events older than 30 days when a new one arrives", async () => {
    const { link } = await connected();
    const id = link.api.split("/").pop()!;
    store.rows.events.push({ id: 900, channelId: id, eventId: "old", direction: "in", kind: "message", userId: "U9", text: "เก่า", at: "", replyToken: null, replyUsedAt: null, createdAt: NOW - 31 * 86_400_000 });
    const { raw, signature } = signed({ events: [message("e2", "U1", "ใหม่")] });
    await receiveWebhook({ channelId: id, raw, signature }, deps);
    expect(store.rows.events.map((e) => e.text)).toEqual(["ใหม่"]);
  });
});

describe("the demo reading and replying", () => {
  async function withMessage(text = "ขอราคาหน่อยครับ") {
    const { link } = await connected();
    const id = link.api.split("/").pop()!;
    const { raw, signature } = signed({ events: [message("e1", "U1", text)] });
    await receiveWebhook({ channelId: id, raw, signature }, deps);
    return { id, key: link.key };
  }

  it("reads new events with its key, with each person's LINE name looked up once", async () => {
    const { id, key } = await withMessage();
    const first = await readEvents({ channelId: id, key, after: 0 }, deps);
    expect(first.status).toBe(200);
    const body = first.body as { events: EventRow[]; people: PersonRow[]; oa: { name: string } };
    expect(body.events.map((e) => [e.direction, e.userId, e.text])).toEqual([["in", "U1", "ขอราคาหน่อยครับ"]]);
    expect(body.people).toEqual([{ userId: "U1", name: "ชื่อของ U1", picture: null }]);
    expect(body.oa.name).toBe("OA ทดสอบ");
    await readEvents({ channelId: id, key, after: 0 }, deps);
    expect(line.profiles).toEqual(["U1"]);
    const later = await readEvents({ channelId: id, key, after: body.events[0].id }, deps);
    expect((later.body as { events: EventRow[] }).events).toEqual([]);
  });

  it("names a person it could not look up as a LINE user rather than failing the read", async () => {
    line = fakeLine({ profileFails: true });
    deps = { ...deps, platform: line.platform as unknown as LineDeps["platform"] };
    const { id, key } = await withMessage();
    const r = await readEvents({ channelId: id, key, after: 0 }, deps);
    expect(r.status).toBe(200);
    expect((r.body as { people: PersonRow[] }).people).toEqual([{ userId: "U1", name: "ผู้ใช้ LINE", picture: null }]);
  });

  it("is refused without the right key", async () => {
    const { id } = await withMessage();
    expect((await readEvents({ channelId: id, key: "wrong", after: 0 }, deps)).status).toBe(401);
    expect((await sendText({ channelId: id, key: "", to: "U1", text: "x" }, deps)).status).toBe(401);
  });

  it("replies with the person's fresh token first, then pushes", async () => {
    const { id, key } = await withMessage();
    const a = await sendText({ channelId: id, key, to: "U1", text: "ได้เลยครับ" }, deps);
    const b = await sendText({ channelId: id, key, to: "U1", text: "ส่งใบเสนอราคาให้แล้ว" }, deps);
    expect([a.status, b.status]).toEqual([200, 200]);
    expect(line.sent).toEqual([
      { way: "reply", to: "(token)", text: "ได้เลยครับ" },
      { way: "push", to: "U1", text: "ส่งใบเสนอราคาให้แล้ว" },
    ]);
    const read = await readEvents({ channelId: id, key, after: 0 }, deps);
    expect((read.body as { events: EventRow[] }).events.map((e) => [e.direction, e.text])).toEqual([
      ["in", "ขอราคาหน่อยครับ"],
      ["out", "ได้เลยครับ"],
      ["out", "ส่งใบเสนอราคาให้แล้ว"],
    ]);
  });

  it("only answers someone whose last message is under 24 hours old", async () => {
    const { id, key } = await withMessage();
    store.rows.events[0].createdAt = NOW - 25 * 3_600_000;
    const r = await sendText({ channelId: id, key, to: "U1", text: "ตอบช้าไป" }, deps);
    expect(r.status).toBe(403);
    expect((r.body as { error: string }).error).toMatch(/24 ชม/);
    expect(line.sent).toEqual([]);
  });

  it("stops at the OA's sending budget, counted only once the key is right", async () => {
    const { id, key } = await withMessage();
    let asked = 0;
    deps = { ...deps, sendBudget: async () => (asked++, false) };
    expect((await sendText({ channelId: id, key: "wrong", to: "U1", text: "x" }, deps)).status).toBe(401);
    expect(asked).toBe(0);
    expect((await sendText({ channelId: id, key, to: "U1", text: "x" }, deps)).status).toBe(429);
    expect(asked).toBe(1);
  });

  it("only answers people who wrote to the OA, and only text LINE accepts", async () => {
    const { id, key } = await withMessage();
    expect((await sendText({ channelId: id, key, to: "U-stranger", text: "สวัสดี" }, deps)).status).toBe(403);
    expect((await sendText({ channelId: id, key, to: "U1", text: "   " }, deps)).status).toBe(400);
    expect((await sendText({ channelId: id, key, to: "U1", text: "ก".repeat(5001) }, deps)).status).toBe(400);
    expect(line.sent).toEqual([]);
  });
});
