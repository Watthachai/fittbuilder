import { describe, expect, it } from "vitest";
import { LineError, linePlatform } from "@/lib/line/platform";

/**
 * The calls FITT Builder makes to LINE on an OA's behalf, against a fake fetch:
 * the right address, the token as a bearer, the body LINE documents, and a Thai
 * reason when LINE says no.
 */

type Call = { url: string; method: string; headers: Record<string, string>; body: unknown };

function fakeFetch(answer: { status: number; body?: unknown } = { status: 200, body: {} }) {
  const calls: Call[] = [];
  const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({
      url: String(input),
      method: init?.method ?? "GET",
      headers: Object.fromEntries(new Headers(init?.headers).entries()),
      body: init?.body ? JSON.parse(String(init.body)) : undefined,
    });
    const text = answer.body === undefined ? "" : JSON.stringify(answer.body);
    return new Response(text, { status: answer.status, headers: { "content-type": "application/json" } });
  }) as typeof fetch;
  return { calls, impl };
}

describe("calls to LINE", () => {
  it("reads the OA's own information with the token as a bearer", async () => {
    const f = fakeFetch({ status: 200, body: { userId: "Ubot", basicId: "@demo123", displayName: "ร้านตัวอย่าง", chatMode: "bot" } });
    const info = await linePlatform("tok-1", f.impl).botInfo();
    expect(info).toMatchObject({ userId: "Ubot", basicId: "@demo123", displayName: "ร้านตัวอย่าง" });
    expect(f.calls[0]).toMatchObject({ url: "https://api.line.me/v2/bot/info", method: "GET" });
    expect(f.calls[0].headers.authorization).toBe("Bearer tok-1");
  });

  it("sets and tests the webhook address", async () => {
    const f = fakeFetch({ status: 200, body: { success: true, statusCode: 200, reason: "OK", detail: "200" } });
    const line = linePlatform("tok", f.impl);
    await line.setWebhook("https://builder.example/api/line/webhook/c1");
    const test = await line.testWebhook();
    expect(f.calls[0]).toMatchObject({
      url: "https://api.line.me/v2/bot/channel/webhook/endpoint",
      method: "PUT",
      body: { endpoint: "https://builder.example/api/line/webhook/c1" },
    });
    expect(f.calls[1]).toMatchObject({ url: "https://api.line.me/v2/bot/channel/webhook/test", method: "POST" });
    expect(test.success).toBe(true);
  });

  it("reads a person's profile by user id", async () => {
    const f = fakeFetch({ status: 200, body: { userId: "U1", displayName: "คุณสมหญิง", pictureUrl: "https://profile.line-scdn.net/x" } });
    const p = await linePlatform("tok", f.impl).profile("U1");
    expect(p.displayName).toBe("คุณสมหญิง");
    expect(f.calls[0].url).toBe("https://api.line.me/v2/bot/profile/U1");
  });

  it("replies with a token, and pushes to a user with a retry key", async () => {
    const f = fakeFetch({ status: 200, body: {} });
    const line = linePlatform("tok", f.impl);
    await line.reply("rt-1", "ได้เลยครับ");
    await line.push("U1", "ส่งใบเสนอราคาให้แล้วครับ", "123e4567-e89b-12d3-a456-426614174000");
    expect(f.calls[0]).toMatchObject({
      url: "https://api.line.me/v2/bot/message/reply",
      method: "POST",
      body: { replyToken: "rt-1", messages: [{ type: "text", text: "ได้เลยครับ" }] },
    });
    expect(f.calls[1]).toMatchObject({
      url: "https://api.line.me/v2/bot/message/push",
      body: { to: "U1", messages: [{ type: "text", text: "ส่งใบเสนอราคาให้แล้วครับ" }] },
    });
    expect(f.calls[1].headers["x-line-retry-key"]).toBe("123e4567-e89b-12d3-a456-426614174000");
  });
});

describe("when LINE says no", () => {
  const failing = async (status: number, body?: unknown) => {
    const f = fakeFetch({ status, body });
    return linePlatform("tok", f.impl)
      .botInfo()
      .then(() => null, (e: unknown) => e);
  };

  it("names a token LINE does not accept", async () => {
    const e = await failing(401, { message: "Authentication failed" });
    expect(e).toBeInstanceOf(LineError);
    expect((e as LineError).status).toBe(401);
    expect((e as LineError).message).toMatch(/Channel access token/);
  });

  it("passes LINE's own reason through on a bad request, and names a used-up quota", async () => {
    expect(((await failing(400, { message: "Invalid reply token" })) as LineError).message).toContain("Invalid reply token");
    expect(((await failing(429, { message: "You have reached your monthly limit." })) as LineError).message).toMatch(/โควตา|ถี่/);
  });

  it("says LINE could not be reached when the network fails", async () => {
    const impl = (async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch;
    const e = await linePlatform("tok", impl).botInfo().then(() => null, (x: unknown) => x);
    expect(e).toBeInstanceOf(LineError);
    expect((e as LineError).status).toBe(0);
    expect((e as LineError).message).toMatch(/ติดต่อ LINE ไม่ได้/);
  });
});
