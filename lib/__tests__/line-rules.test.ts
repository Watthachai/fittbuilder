import { createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { eventsOf, keyHash, newDemoKey, sendWay, verifySignature } from "@/lib/line/rules";
import { lineLinkSource } from "@/lib/line/link";

/**
 * The rules FITT Builder follows when it stands between a LINE Official Account
 * and a demo: only LINE's signed requests get in, only people's own messages
 * become chat, a reply token is used once and only while it is fresh, and the
 * file a project gets says nothing but what the demo needs.
 */

const SECRET = "test-channel-secret";
const sign = (body: string, secret = SECRET) => createHmac("sha256", secret).update(body, "utf8").digest("base64");

describe("a webhook signature", () => {
  const body = JSON.stringify({ destination: "Ubot", events: [] });

  it("is accepted when it is LINE's HMAC-SHA256 of the raw body with the channel secret", () => {
    expect(verifySignature(body, sign(body), SECRET)).toBe(true);
    expect(verifySignature(new TextEncoder().encode(body), sign(body), SECRET)).toBe(true);
  });

  it("is refused when missing, made with another secret, or for another body", () => {
    expect(verifySignature(body, null, SECRET)).toBe(false);
    expect(verifySignature(body, "", SECRET)).toBe(false);
    expect(verifySignature(body, sign(body, "another-secret"), SECRET)).toBe(false);
    expect(verifySignature(body + " ", sign(body), SECRET)).toBe(false);
    expect(verifySignature(body, "short", SECRET)).toBe(false);
  });

  it("is checked on the exact bytes, Thai text included", () => {
    const thai = JSON.stringify({ events: [{ message: { text: "สวัสดีครับ สนใจสินค้า" } }] });
    expect(verifySignature(thai, sign(thai), SECRET)).toBe(true);
  });
});

describe("the events a webhook carries", () => {
  const base = { webhookEventId: "01H0000000000000000000000A", timestamp: 1_765_000_000_000, source: { type: "user", userId: "U1" }, mode: "active" };

  it("keeps a person's text message with its reply token", () => {
    const events = eventsOf({
      destination: "Ubot",
      events: [{ ...base, type: "message", replyToken: "rt-1", message: { id: "m1", type: "text", text: "ขอใบเสนอราคาหน่อยครับ" } }],
    });
    expect(events).toEqual([
      { eventId: base.webhookEventId, kind: "message", userId: "U1", text: "ขอใบเสนอราคาหน่อยครับ", replyToken: "rt-1", at: base.timestamp },
    ]);
  });

  it("turns other message types into a short Thai label", () => {
    const of = (type: string) =>
      eventsOf({ events: [{ ...base, type: "message", replyToken: "rt", message: { id: "m", type } }] })[0]?.text;
    expect(of("image")).toBe("[รูปภาพ]");
    expect(of("sticker")).toBe("[สติกเกอร์]");
    expect(of("video")).toBe("[วิดีโอ]");
    expect(of("audio")).toBe("[ข้อความเสียง]");
    expect(of("file")).toBe("[ไฟล์]");
    expect(of("location")).toBe("[ตำแหน่งที่ตั้ง]");
    expect(of("something-new")).toBe("[ข้อความ]");
  });

  it("keeps follow and unfollow, and drops groups, rooms and events it does not use", () => {
    const events = eventsOf({
      events: [
        { ...base, webhookEventId: "e-follow", type: "follow", replyToken: "rt-f" },
        { ...base, webhookEventId: "e-unfollow", type: "unfollow" },
        { ...base, webhookEventId: "e-group", type: "message", replyToken: "rt-g", source: { type: "group", groupId: "C1", userId: "U1" }, message: { type: "text", text: "x" } },
        { ...base, webhookEventId: "e-postback", type: "postback", replyToken: "rt-p", postback: { data: "a" } },
        { ...base, webhookEventId: "", type: "message", message: { type: "text", text: "no id" } },
      ],
    });
    expect(events.map((e) => [e.eventId, e.kind, e.text, e.replyToken])).toEqual([
      ["e-follow", "follow", "", "rt-f"],
      ["e-unfollow", "unfollow", "", null],
    ]);
  });

  it("is nothing for LINE's empty check request or a body that is not a webhook", () => {
    expect(eventsOf({ destination: "Ubot", events: [] })).toEqual([]);
    expect(eventsOf(null)).toEqual([]);
    expect(eventsOf("text")).toEqual([]);
    expect(eventsOf({ events: "nope" })).toEqual([]);
  });
});

describe("how a reply is sent", () => {
  const now = 1_765_000_100_000;

  it("uses the reply token when it is unused and under 55 seconds old", () => {
    expect(sendWay({ replyToken: "rt", receivedAt: now - 54_000, replyUsedAt: null }, now)).toBe("reply");
  });

  it("pushes once the token is used, old, missing, or there was no message", () => {
    expect(sendWay({ replyToken: "rt", receivedAt: now - 1_000, replyUsedAt: now - 500 }, now)).toBe("push");
    expect(sendWay({ replyToken: "rt", receivedAt: now - 55_000, replyUsedAt: null }, now)).toBe("push");
    expect(sendWay({ replyToken: null, receivedAt: now, replyUsedAt: null }, now)).toBe("push");
    expect(sendWay(null, now)).toBe("push");
  });
});

describe("the demo key", () => {
  it("is 32 random bytes, different every time, kept only as its sha256", () => {
    const a = newDemoKey();
    const b = newDemoKey();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(a).not.toBe(b);
    expect(keyHash(a)).toMatch(/^[a-f0-9]{64}$/);
    expect(keyHash(a)).toBe(keyHash(a));
    expect(keyHash(a)).not.toBe(keyHash(b));
  });
});

describe("the project's line-link file", () => {
  it("is exactly the module's shipped file when nothing is connected", () => {
    const shipped = readFileSync(join(process.cwd(), "demo/modules/ch/line-link.ts"), "utf8");
    expect(lineLinkSource(null)).toBe(shipped);
  });

  it("carries the address, the key and the OA's name, each as a safe string", () => {
    const source = lineLinkSource({ api: "https://example.test/api/line/abc", key: "k\"ey`${x}", name: "ร้าน \"ตัวอย่าง\"", basicId: "@demo" });
    expect(source).toContain('"https://example.test/api/line/abc"');
    expect(source).toContain(JSON.stringify("k\"ey`${x}"));
    expect(source).toContain(JSON.stringify("ร้าน \"ตัวอย่าง\""));
    expect(source).not.toContain("= null;");
  });
});
