import { describe, expect, it } from "vitest";
import { readBounded } from "@/lib/line/http";

/** The webhook's body is read only up to its limit: a larger one is refused without being held in memory. */
describe("reading a webhook body", () => {
  const post = (body: BodyInit, headers: Record<string, string> = {}) => new Request("https://x.test/hook", { method: "POST", body, headers });

  it("returns the bytes of a body within the limit", async () => {
    const got = await readBounded(post("สวัสดี"), 1024);
    expect(new TextDecoder().decode(got!)).toBe("สวัสดี");
  });

  it("refuses a body whose declared length is over the limit before reading it", async () => {
    expect(await readBounded(post("x".repeat(10), { "content-length": "5000" }), 100)).toBeNull();
  });

  it("refuses a body that turns out longer than the limit while streaming", async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        for (let i = 0; i < 5; i++) c.enqueue(new Uint8Array(40));
        c.close();
      },
    });
    const req = new Request("https://x.test/hook", { method: "POST", body: stream, duplex: "half" } as RequestInit);
    expect(await readBounded(req, 100)).toBeNull();
  });
});
