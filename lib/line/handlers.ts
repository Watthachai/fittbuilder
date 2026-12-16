import { randomUUID, timingSafeEqual } from "node:crypto";
import { LineError } from "./platform";
import type { LinePlatform } from "./platform";
import { eventsOf, keyHash, newDemoKey, sendWay, verifySignature } from "./rules";
import type { InboundEvent } from "./rules";
import type { LineLink } from "./link";

/**
 * The work behind /api/line/**: connect an OA, take its webhooks, let the demo
 * read and reply. Storage and LINE come in as deps, so the rules here are
 * tested without a database or a network (lib/__tests__/line-handlers.test.ts).
 */

export type ChannelRow = {
  id: string;
  projectId: string;
  botUserId: string;
  botBasicId: string;
  botName: string;
  botPicture: string | null;
  secret: string;
  token: string;
  keyHash: string;
  connectedAt: string;
};

/** One line of chat as the demo sees it: what a person did, or what the demo sent. */
export type EventRow = { id: number; direction: "in" | "out"; kind: "message" | "follow" | "unfollow"; userId: string; text: string; at: string };

export type PersonRow = { userId: string; name: string; picture: string | null };

export interface LineStore {
  channel(id: string): Promise<ChannelRow | null>;
  channelOfProject(projectId: string): Promise<ChannelRow | null>;
  /** Removes the project's earlier channel (and its events) and stores this one. */
  replaceChannel(row: Omit<ChannelRow, "id" | "connectedAt"> & { connectedBy: string }): Promise<ChannelRow>;
  removeChannel(projectId: string): Promise<boolean>;
  /** Stores what is new; an event LINE redelivers (same webhookEventId) is ignored. */
  addInbound(channelId: string, events: InboundEvent[]): Promise<void>;
  sweep(channelId: string, before: Date): Promise<void>;
  eventsAfter(channelId: string, afterId: number, limit: number): Promise<EventRow[]>;
  people(channelId: string, userIds: string[]): Promise<PersonRow[]>;
  savePerson(channelId: string, person: PersonRow): Promise<void>;
  /** The person's latest message on this channel: its reply token and when it reached us. */
  lastInbound(channelId: string, userId: string): Promise<{ id: number; replyToken: string | null; receivedAt: number; replyUsedAt: number | null } | null>;
  /** Claims the event's reply token; false when another send took it first. */
  takeReplyToken(eventRowId: number): Promise<boolean>;
  addOutbound(channelId: string, userId: string, text: string): Promise<EventRow>;
}

export type LineDeps = {
  store: LineStore;
  platform: (token: string) => LinePlatform;
  now: () => number;
  /** Whether this OA may send one more message now (rate limit), asked only after the demo key is checked. */
  sendBudget: (channelId: string) => Promise<boolean>;
};

export type Answer = { status: number; body: unknown };

const KEEP_DAYS = 30;
const MAX_TEXT = 5000;
const PROFILE_LOOKUPS_PER_READ = 10;
const UNKNOWN_PERSON = "ผู้ใช้ LINE";
/** A demo answers only someone who wrote within this long, not anyone in the 30 days kept. */
const ANSWER_WITHIN_MS = 24 * 3_600_000;

const fail = (status: number, error: string): Answer => ({ status, body: { error } });

/** The address LINE sends this channel's webhooks to. */
export const webhookUrlOf = (site: string, channelId: string) => `${site}/api/line/webhook/${channelId}`;

/** The address the demo reads and replies through. */
export const demoApiOf = (site: string, channelId: string) => `${site}/api/line/${channelId}`;

export async function connect(
  input: { projectId: string; secret: string; token: string; userId: string; site: string },
  deps: LineDeps
): Promise<Answer> {
  const secret = input.secret.trim();
  const token = input.token.trim();
  if (!secret || secret.length > 200) return fail(400, "ใส่ Channel secret ของ OA (ดูได้ในแท็บ Basic settings ของ LINE Developers Console)");
  if (!token || token.length > 2000) return fail(400, "ใส่ Channel access token ของ OA (ออกได้ในแท็บ Messaging API ของ LINE Developers Console)");

  const line = deps.platform(token);
  let info;
  try {
    info = await line.botInfo();
  } catch (e) {
    if (e instanceof LineError) return fail(400, e.message);
    throw e;
  }

  const key = newDemoKey();
  const saved = await deps.store.replaceChannel({
    projectId: input.projectId,
    botUserId: info.userId,
    botBasicId: info.basicId ?? "",
    botName: info.displayName ?? "",
    botPicture: info.pictureUrl ?? null,
    secret,
    token,
    keyHash: keyHash(key),
    connectedBy: input.userId,
  });

  const url = webhookUrlOf(input.site, saved.id);
  let webhook: { url: string; ok: boolean; reason: string | null };
  try {
    await line.setWebhook(url);
    const test = await line.testWebhook();
    webhook = test.success
      ? { url, ok: true, reason: null }
      : { url, ok: false, reason: `LINE ส่งข้อความทดสอบมาแล้วไม่ผ่าน (${[test.reason, test.detail].filter(Boolean).join(" ")}) — ตรวจ Channel secret` };
  } catch (e) {
    if (!(e instanceof LineError)) throw e;
    webhook = { url, ok: false, reason: e.message };
  }

  const link: LineLink = { api: demoApiOf(input.site, saved.id), key, name: saved.botName, basicId: saved.botBasicId };
  return { status: 200, body: { channel: { name: saved.botName, basicId: saved.botBasicId, picture: saved.botPicture }, link, webhook } };
}

export type Status =
  | { connected: false }
  | { connected: true; name: string; basicId: string; picture: string | null; connectedAt: string; webhookUrl: string };

export async function status(projectId: string, site: string, deps: LineDeps): Promise<Status> {
  const c = await deps.store.channelOfProject(projectId);
  if (!c) return { connected: false };
  return { connected: true, name: c.botName, basicId: c.botBasicId, picture: c.botPicture, connectedAt: c.connectedAt, webhookUrl: webhookUrlOf(site, c.id) };
}

export const disconnect = (projectId: string, deps: LineDeps): Promise<boolean> => deps.store.removeChannel(projectId);

export async function receiveWebhook(input: { channelId: string; raw: Uint8Array; signature: string | null }, deps: LineDeps): Promise<Answer> {
  const channel = await deps.store.channel(input.channelId);
  if (!channel) return fail(404, "ไม่พบช่องทางนี้");
  if (!verifySignature(input.raw, input.signature, channel.secret)) return fail(401, "ลายเซ็นไม่ถูกต้อง");
  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder().decode(input.raw));
  } catch {
    return fail(400, "เนื้อหาไม่ใช่ JSON");
  }
  const events = eventsOf(body);
  if (events.length > 0) {
    await deps.store.addInbound(channel.id, events);
    await deps.store.sweep(channel.id, new Date(deps.now() - KEEP_DAYS * 86_400_000));
  }
  return { status: 200, body: {} };
}

function keyMatches(key: string, hash: string): boolean {
  const given = Buffer.from(keyHash(key), "hex");
  const stored = Buffer.from(hash, "hex");
  return given.length === stored.length && timingSafeEqual(given, stored);
}

/** The channel this key opens, or the answer to give instead. */
async function opened(channelId: string, key: string, deps: LineDeps): Promise<ChannelRow | Answer> {
  const channel = await deps.store.channel(channelId);
  if (!channel) return fail(404, "OA นี้ถูกยกเลิกการเชื่อมแล้ว เชื่อมใหม่ในสตูดิโอ");
  if (!key || !keyMatches(key, channel.keyHash)) return fail(401, "กุญแจของเดโมไม่ตรงกับการเชื่อม LINE ล่าสุด");
  return channel;
}

const isAnswer = (x: ChannelRow | Answer): x is Answer => "status" in x && "body" in x;

export async function readEvents(input: { channelId: string; key: string; after: number }, deps: LineDeps): Promise<Answer> {
  const channel = await opened(input.channelId, input.key, deps);
  if (isAnswer(channel)) return channel;

  const events = await deps.store.eventsAfter(channel.id, Math.max(0, input.after), 200);
  const ids = [...new Set(events.map((e) => e.userId))];
  const known = new Set((await deps.store.people(channel.id, ids)).map((p) => p.userId));
  const line = deps.platform(channel.token);
  for (const userId of ids.filter((id) => !known.has(id)).slice(0, PROFILE_LOOKUPS_PER_READ)) {
    let person: PersonRow;
    try {
      const p = await line.profile(userId);
      person = { userId, name: p.displayName || UNKNOWN_PERSON, picture: p.pictureUrl ?? null };
    } catch (e) {
      if (!(e instanceof LineError)) throw e;
      person = { userId, name: UNKNOWN_PERSON, picture: null };
    }
    await deps.store.savePerson(channel.id, person);
  }
  const people = await deps.store.people(channel.id, ids);
  return { status: 200, body: { events, people, oa: { name: channel.botName, basicId: channel.botBasicId } } };
}

export async function sendText(input: { channelId: string; key: string; to: string; text: string }, deps: LineDeps): Promise<Answer> {
  const channel = await opened(input.channelId, input.key, deps);
  if (isAnswer(channel)) return channel;

  const text = input.text.trim();
  if (!text) return fail(400, "พิมพ์ข้อความก่อนส่ง");
  if (text.length > MAX_TEXT) return fail(400, `ข้อความยาวเกิน ${MAX_TEXT.toLocaleString("th-TH")} ตัวอักษรที่ LINE รับได้`);

  const last = await deps.store.lastInbound(channel.id, input.to);
  if (!last) return fail(403, "ตอบได้เฉพาะคนที่ทักเข้ามาที่ OA นี้แล้ว");
  if (deps.now() - last.receivedAt > ANSWER_WITHIN_MS) return fail(403, "เดโมตอบได้ภายใน 24 ชม. หลังข้อความล่าสุดของลูกค้า");
  if (!(await deps.sendBudget(channel.id))) return fail(429, "ส่งถี่เกินไป รอสักครู่");

  const line = deps.platform(channel.token);
  let way = sendWay(last, deps.now());
  try {
    if (way === "reply" && last.replyToken && (await deps.store.takeReplyToken(last.id))) {
      await line.reply(last.replyToken, text);
    } else {
      way = "push";
      await line.push(input.to, text, randomUUID());
    }
  } catch (e) {
    if (e instanceof LineError) return fail(e.status === 429 ? 429 : 502, e.message);
    throw e;
  }
  const event = await deps.store.addOutbound(channel.id, input.to, text);
  return { status: 200, body: { event, way } };
}
