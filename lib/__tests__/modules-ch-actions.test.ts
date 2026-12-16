import { describe, expect, it } from "vitest";
import {
  AGENTS, AUDIT, AUTOMATIONS, CHANNELS, CONTACTS, CONVERSATIONS, RULES, SETTINGS,
  absorbLine, assign, conversationOf, duplicatesOf, expandShortcut, fuller, inBusinessHours, mergeContacts, receive, reply,
  setAutomationActive, setChannelEnabled, setHumanAgent, setRuleActive, setStatus, slaOf, unmergeContact, windowOf,
} from "../../demo/modules/ch/data";
import type { Conversation, Platform } from "../../demo/modules/ch/data";

/**
 * รวมแชทลูกค้า, held to what the prototype promised and a support lead checks:
 * each platform's reply window, the first-response clock, who a new chat goes
 * to, what is said automatically, one customer across channels, a trail of
 * everything staff did, and real LINE chats arriving once each.
 *
 * The records are shared arrays and tests change them, so each test makes its
 * own conversations.
 */

const H = 3_600_000;
// Tuesday 2026-12-15 10:00 in Bangkok (03:00 UTC): inside business hours.
const WORKDAY_10AM = Date.UTC(2026, 11, 15, 3, 0, 0);
// Tuesday 2026-12-15 21:00 in Bangkok: after hours.
const WORKDAY_9PM = Date.UTC(2026, 11, 15, 14, 0, 0);

const ADMIN = AGENTS.find((a) => a.role === "ผู้ดูแลระบบ")!.id;
const LEAD = AGENTS.find((a) => a.role === "หัวหน้าทีม")!.id;
const AGENT = AGENTS.find((a) => a.role === "เจ้าหน้าที่")!.id;
const VIEWER = AGENTS.find((a) => a.role === "ผู้ดูอย่างเดียว")!.id;

let seq = 0;
function freshChat(platform: Platform, lastCustomerAgoMs: number, now = WORKDAY_10AM): Conversation {
  const channel = CHANNELS.find((c) => c.platform === platform)!;
  const contact = { id: `t-contact-${++seq}`, name: `ลูกค้าทดสอบ ${seq}`, company: "", phone: `08${String(seq).padStart(8, "0")}`, email: "", segment: "ลูกค้าออนไลน์" as const, tags: [], ids: [{ platform, userId: `t-${seq}` }], mergedFrom: [] };
  CONTACTS.push(contact);
  const conv = receive(contact.id, channel.id, "สวัสดีครับ", now - lastCustomerAgoMs);
  conv.agentId = AGENT;
  return conv;
}

describe("the reply window of each platform", () => {
  it("never closes on LINE and TikTok Shop", () => {
    expect(windowOf(freshChat("line", 400 * H), WORKDAY_10AM)).toMatchObject({ open: true, closesAt: null });
    expect(windowOf(freshChat("tiktok_shop", 400 * H), WORKDAY_10AM).open).toBe(true);
  });

  it("closes Facebook after 24 hours, and the human-agent tag opens it up to 7 days", () => {
    const c = freshChat("facebook", 30 * H);
    expect(windowOf(c, WORKDAY_10AM).open).toBe(false);
    setHumanAgent(c.id, true, AGENT);
    expect(windowOf(c, WORKDAY_10AM).open).toBe(true);
    const old = freshChat("facebook", 8 * 24 * H);
    setHumanAgent(old.id, true, AGENT);
    expect(windowOf(old, WORKDAY_10AM).open).toBe(false);
  });

  it("gives Instagram 24 hours, TikTok 48, Shopee 7 days and Lazada 30", () => {
    expect(windowOf(freshChat("instagram", 23 * H), WORKDAY_10AM).open).toBe(true);
    expect(windowOf(freshChat("instagram", 25 * H), WORKDAY_10AM).open).toBe(false);
    expect(windowOf(freshChat("tiktok", 47 * H), WORKDAY_10AM).open).toBe(true);
    expect(windowOf(freshChat("tiktok", 49 * H), WORKDAY_10AM).open).toBe(false);
    expect(windowOf(freshChat("shopee", 6 * 24 * H), WORKDAY_10AM).open).toBe(true);
    expect(windowOf(freshChat("shopee", 8 * 24 * H), WORKDAY_10AM).open).toBe(false);
    expect(windowOf(freshChat("lazada", 29 * 24 * H), WORKDAY_10AM).open).toBe(true);
  });

  it("holds Shopee to 600 characters", () => {
    expect(windowOf(freshChat("shopee", H), WORKDAY_10AM).maxChars).toBe(600);
  });
});

describe("answering a chat", () => {
  it("adds the reply, starts nothing twice, waits for the customer, and is logged", () => {
    const c = freshChat("line", 10 * 60_000);
    const before = AUDIT.length;
    reply(c.id, "สวัสดีครับ ยินดีให้บริการ", AGENT, WORKDAY_10AM);
    reply(c.id, "สนใจสินค้ารุ่นไหนครับ", AGENT, WORKDAY_10AM + 60_000);
    expect(c.messages.filter((m) => m.dir === "out" && !m.auto).map((m) => m.text)).toEqual(["สวัสดีครับ ยินดีให้บริการ", "สนใจสินค้ารุ่นไหนครับ"]);
    expect(c.firstResponseAt).toBe(WORKDAY_10AM);
    expect(c.status).toBe("รอลูกค้า");
    expect(AUDIT.slice(before).map((a) => a.action)).toEqual(["ตอบแชท", "ตอบแชท"]);
  });

  it("is refused outside the window, over the platform's length, or for someone who may only look", () => {
    expect(() => reply(freshChat("instagram", 30 * H).id, "ขอโทษที่ตอบช้า", AGENT, WORKDAY_10AM)).toThrow(/24 ชม/);
    expect(() => reply(freshChat("shopee", H).id, "ก".repeat(601), AGENT, WORKDAY_10AM)).toThrow(/600/);
    expect(() => reply(freshChat("line", H).id, "สวัสดี", VIEWER, WORKDAY_10AM)).toThrow(/ดูอย่างเดียว/);
    expect(() => reply(freshChat("line", H).id, "   ", AGENT, WORKDAY_10AM)).toThrow(/พิมพ์/);
  });
});

describe("the first-response clock", () => {
  it("counts down, then over, against the SLA minutes", () => {
    const sla = SETTINGS.firstResponseMinutes;
    expect(slaOf(freshChat("line", (sla - 15) * 60_000), WORKDAY_10AM)).toMatchObject({ state: "รอตอบ", text: "เหลือ 15 นาที" });
    expect(slaOf(freshChat("line", (sla + 75) * 60_000), WORKDAY_10AM)).toMatchObject({ state: "เกินเวลา", text: "เกิน 1 ชม. 15 นาที" });
  });

  it("says how fast it was answered, or that it was late", () => {
    const fast = freshChat("line", 30 * 60_000);
    reply(fast.id, "ได้ครับ", AGENT, WORKDAY_10AM - 20 * 60_000);
    expect(slaOf(fast, WORKDAY_10AM)).toMatchObject({ state: "ตอบแล้ว", text: "ตอบใน 10 นาที" });
    const late = freshChat("line", 3 * H);
    reply(late.id, "ขออภัยที่ตอบช้าครับ", AGENT, WORKDAY_10AM);
    expect(slaOf(late, WORKDAY_10AM)).toMatchObject({ state: "ตอบช้า" });
  });
});

describe("a new chat coming in", () => {
  const contactOn = (platform: Platform) => {
    const c = { id: `t-in-${++seq}`, name: `ผู้ทัก ${seq}`, company: "", phone: "", email: "", segment: "ลูกค้าออนไลน์" as const, tags: [], ids: [{ platform, userId: `in-${seq}` }], mergedFrom: [] };
    CONTACTS.push(c);
    return c;
  };

  it("goes to the next person in turn under a round-robin rule", () => {
    const rule = RULES.find((r) => r.strategy === "วนตามคิว" && r.platforms.includes("facebook"))!;
    const fb = CHANNELS.find((c) => c.platform === "facebook")!;
    const first = receive(contactOn("facebook").id, fb.id, "สอบถามครับ", WORKDAY_10AM);
    const second = receive(contactOn("facebook").id, fb.id, "สอบถามครับ", WORKDAY_10AM);
    expect(rule.agentIds).toContain(first.agentId);
    expect(rule.agentIds).toContain(second.agentId);
    expect(second.agentId).not.toBe(first.agentId);
  });

  it("stays unassigned when its rule is switched off", () => {
    const rule = RULES.find((r) => r.platforms.includes("instagram"))!;
    setRuleActive(rule.id, false, LEAD);
    const ig = CHANNELS.find((c) => c.platform === "instagram")!;
    expect(receive(contactOn("instagram").id, ig.id, "ราคาเท่าไหร่คะ", WORKDAY_10AM).agentId).toBeNull();
    setRuleActive(rule.id, true, LEAD);
  });

  it("is welcomed in business hours and told when someone will answer after hours", () => {
    const line = CHANNELS.find((c) => c.platform === "line" && !c.real)!;
    expect(inBusinessHours(WORKDAY_10AM)).toBe(true);
    expect(inBusinessHours(WORKDAY_9PM)).toBe(false);
    const welcome = AUTOMATIONS.find((a) => a.kind === "ต้อนรับ")!;
    const away = AUTOMATIONS.find((a) => a.kind === "นอกเวลาทำการ")!;
    const day = receive(contactOn("line").id, line.id, "สวัสดีครับ", WORKDAY_10AM);
    const night = receive(contactOn("line").id, line.id, "สวัสดีครับ", WORKDAY_9PM);
    expect(day.messages.map((m) => m.text)).toContain(welcome.text);
    expect(night.messages.map((m) => m.text)).toContain(away.text);
    setAutomationActive(welcome.id, false, LEAD);
    const quiet = receive(contactOn("line").id, line.id, "สวัสดีครับ", WORKDAY_10AM);
    expect(quiet.messages.map((m) => m.text)).not.toContain(welcome.text);
    setAutomationActive(welcome.id, true, LEAD);
  });
});

describe("one customer across channels", () => {
  it("finds the same phone on another channel, merges it, and can undo the merge", () => {
    const keep = { id: `t-keep-${++seq}`, name: "คุณนภา ทดสอบ", company: "บจก. ทดสอบ", phone: "089-555-0101", email: "napa@test.example", segment: "ลูกค้าองค์กร" as const, tags: ["VIP"], ids: [{ platform: "line" as const, userId: "L-napa" }], mergedFrom: [] };
    const drop = { id: `t-drop-${++seq}`, name: "Napa T.", company: "", phone: "0895550101", email: "", segment: "ลูกค้าออนไลน์" as const, tags: [], ids: [{ platform: "facebook" as const, userId: "F-napa" }], mergedFrom: [] };
    CONTACTS.push(keep, drop);
    const fbChat = receive(drop.id, CHANNELS.find((c) => c.platform === "facebook")!.id, "ขอแคตตาล็อกค่ะ", WORKDAY_10AM);
    expect(duplicatesOf(keep.id).map((c) => c.id)).toContain(drop.id);

    mergeContacts(keep.id, drop.id, LEAD);
    expect(CONTACTS.some((c) => c.id === drop.id)).toBe(false);
    expect(keep.ids.map((i) => i.userId)).toEqual(["L-napa", "F-napa"]);
    expect(conversationOf(fbChat.id)!.contactId).toBe(keep.id);
    expect(AUDIT.at(-1)!.action).toBe("รวมรายชื่อลูกค้า");

    unmergeContact(keep.id, LEAD);
    expect(CONTACTS.some((c) => c.id === drop.id)).toBe(true);
    expect(keep.ids.map((i) => i.userId)).toEqual(["L-napa"]);
    expect(conversationOf(fbChat.id)!.contactId).toBe(drop.id);
    expect(AUDIT.at(-1)!.action).toBe("แยกรายชื่อลูกค้า");
  });
});

describe("which record of a customer is kept", () => {
  it("is the one that says more: company, e-mail, phone, tags and channels", () => {
    const rich = { id: "x1", name: "คุณวิชัย", company: "บจก. ทดสอบ", phone: "081", email: "a@b.example", segment: "ลูกค้าองค์กร" as const, tags: ["VIP"], ids: [{ platform: "line" as const, userId: "L" }], mergedFrom: [] };
    const thin = { id: "x2", name: "Wichai S.", company: "", phone: "081", email: "", segment: "ลูกค้าออนไลน์" as const, tags: [], ids: [{ platform: "facebook" as const, userId: "F" }], mergedFrom: [] };
    expect(fuller(rich, thin)).toBe(true);
    expect(fuller(thin, rich)).toBe(false);
  });
});

describe("who may change what", () => {
  it("lets only an administrator switch a channel, and logs it", () => {
    const ch = CHANNELS.find((c) => c.platform === "lazada")!;
    expect(() => setChannelEnabled(ch.id, false, AGENT)).toThrow(/ผู้ดูแลระบบ/);
    setChannelEnabled(ch.id, false, ADMIN);
    expect(ch.enabled).toBe(false);
    expect(AUDIT.at(-1)).toMatchObject({ action: "เปลี่ยนการตั้งค่า", actor: AGENTS.find((a) => a.id === ADMIN)!.name });
    setChannelEnabled(ch.id, true, ADMIN);
  });

  it("logs assigning and closing with who did it", () => {
    const c = freshChat("line", H);
    assign(c.id, LEAD, LEAD);
    setStatus(c.id, "ปิดแล้ว", LEAD);
    expect(c.agentId).toBe(LEAD);
    expect(c.status).toBe("ปิดแล้ว");
    expect(AUDIT.slice(-2).map((a) => a.action)).toEqual(["มอบหมายแชท", "ปิดแชท"]);
  });
});

describe("quick replies", () => {
  it("expand a shortcut typed at the start of the message", () => {
    expect(expandShortcut("/greeting")).toMatch(/สวัสดี/);
    expect(expandShortcut("/no-such-shortcut")).toBeNull();
    expect(expandShortcut("hello")).toBeNull();
  });
});

describe("a real LINE OA", () => {
  const ev = (id: number, direction: "in" | "out", userId: string, text: string, kind: "message" | "follow" | "unfollow" = "message") => ({
    id, direction, kind, userId, text, at: new Date(WORKDAY_10AM + id * 1000).toISOString(),
  });

  it("turns each person into a contact and a chat marked real, and takes each event once", () => {
    const people = [{ userId: "Ureal1", name: "คุณมานี จากLINE", picture: null }];
    const added = absorbLine([ev(1, "in", "Ureal1", "", "follow"), ev(2, "in", "Ureal1", "สนใจสั่งของครับ")], people, WORKDAY_10AM);
    expect(added).toBe(1);
    const chat = CONVERSATIONS.find((c) => c.lineUserId === "Ureal1")!;
    expect(chat.real).toBe(true);
    const contact = CONTACTS.find((c) => c.id === chat.contactId)!;
    expect(contact.name).toBe("คุณมานี จากLINE");
    expect(chat.messages.map((m) => [m.dir, m.text])).toEqual([
      ["system", "เพิ่ม OA เป็นเพื่อน"],
      ["in", "สนใจสั่งของครับ"],
    ]);

    expect(absorbLine([ev(2, "in", "Ureal1", "สนใจสั่งของครับ"), ev(3, "out", "Ureal1", "ได้เลยครับ")], people, WORKDAY_10AM)).toBe(0);
    expect(chat.messages.map((m) => m.text).slice(-2)).toEqual(["สนใจสั่งของครับ", "ได้เลยครับ"]);
    expect(chat.messages.filter((m) => m.text === "สนใจสั่งของครับ")).toHaveLength(1);
  });
});
