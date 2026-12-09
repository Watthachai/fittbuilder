import { describe, expect, it } from "vitest";
import { bangkokDayStart, capVerdict, sha256Hex, toReading } from "@/lib/receipt-reading";

/**
 * What the AI document service hands back, turned into the reading a claim is
 * filled from. Expected figures come from the receipt (baht on paper, satang in
 * the record), not from the code that converts them.
 */
describe("a reading from the document service", () => {
  it("turns baht into satang and keeps the receipt's own total", () => {
    const r = toReading({
      request_id: "req_1",
      data: {
        merchant_name: "ร้านเอ",
        receipt_number: "R-9",
        receipt_date: "2026-09-20",
        total_paid: 100,
        items: [{ name: "ปากกา", quantity: 3, unit_price: 33.33, line_total: 100 }],
        additional_fields: [{ section: "ท้ายใบเสร็จ", label: "แคชเชียร์", value: "001" }],
      },
    });
    expect(r).toMatchObject({ origin: "AI", merchant: "ร้านเอ", receiptNo: "R-9", date: "2026-09-20", totalSatang: 10000, requestId: "req_1" });
    expect(r.items).toEqual([{ name: "ปากกา", qty: 3, unitSatang: 3333, amountSatang: 10000 }]);
    expect(r.extra).toEqual([{ section: "ท้ายใบเสร็จ", label: "แคชเชียร์", value: "001" }]);
    expect(r.needsReview).toEqual([]);
  });

  it("fills a missing quantity with 1 and a missing line total with quantity × unit price", () => {
    const r = toReading({
      data: { merchant_name: "ร้านชา", receipt_date: "2026-09-20", total_paid: 50, items: [{ name: "ชา", quantity: null, unit_price: 50 }] },
    });
    expect(r.items[0]).toEqual({ name: "ชา", qty: 1, unitSatang: 5000, amountSatang: 5000 });
  });

  it("flags what it could not read, and items that do not add up to the total", () => {
    const r = toReading({
      data: { merchant_name: null, receipt_date: null, total_paid: 120, items: [{ name: "a", quantity: 1, unit_price: 100, line_total: 100 }] },
    });
    expect(r.needsReview).toEqual(expect.arrayContaining(["merchant", "date", "รายการ"]));
    expect(r.needsReview).not.toContain("total");
  });

  it("flags a missing total", () => {
    const r = toReading({ data: { merchant_name: "x", receipt_date: "2026-09-20", total_paid: null, items: [] } });
    expect(r.totalSatang).toBe(0);
    expect(r.needsReview).toContain("total");
  });
});

describe("what else the service reads off the paper", () => {
  it("keeps the title, time, subtotal, tax and payment method as extra fields, after the service's own", () => {
    // As the real service answered on 2026-12-09 for a PDF receipt.
    const r = toReading({
      data: {
        document_title: "ใบเสร็จรับเงิน",
        receipt_time: "10:14",
        subtotal: 84.11,
        tax_amount: 5.89,
        payment_method: "เงินสด",
        receipt_time_unused: null,
        merchant_name: "ร้านทดสอบใบเสร็จ",
        receipt_date: "2026-09-20",
        total_paid: 90,
        items: [{ name: "แฟ้มเอกสาร", quantity: 2, unit_price: 45, line_total: 90 }],
        additional_fields: [{ section: "ท้ายใบเสร็จ", label: "แคชเชียร์", value: "001" }],
      },
    });
    expect(r.extra).toEqual([
      { section: "ท้ายใบเสร็จ", label: "แคชเชียร์", value: "001" },
      { section: "", label: "ชื่อเอกสาร", value: "ใบเสร็จรับเงิน" },
      { section: "", label: "เวลา", value: "10:14" },
      { section: "", label: "ยอดก่อนภาษี", value: "84.11" },
      { section: "", label: "ภาษี", value: "5.89" },
      { section: "", label: "ชำระโดย", value: "เงินสด" },
    ]);
  });

  it("leaves out what the service did not read", () => {
    const r = toReading({ data: { receipt_time: null, subtotal: 90, merchant_name: "x", receipt_date: "2026-09-20", total_paid: 90, items: [] } });
    expect(r.extra).toEqual([{ section: "", label: "ยอดก่อนภาษี", value: "90.00" }]);
  });
});

describe("the daily caps", () => {
  it("starts the Bangkok day at 17:00 UTC the day before", () => {
    expect(bangkokDayStart(new Date("2026-12-09T02:00:00Z")).toISOString()).toBe("2026-12-08T17:00:00.000Z");
    expect(bangkokDayStart(new Date("2026-12-09T18:30:00Z")).toISOString()).toBe("2026-12-09T17:00:00.000Z");
  });

  it("stops a person at 20 readings and everyone together at 300", () => {
    expect(capVerdict(19, 299)).toBe("ok");
    expect(capVerdict(20, 10)).toBe("user");
    expect(capVerdict(0, 300)).toBe("all");
  });
});

describe("the idempotency key", () => {
  it("is the SHA-256 of the file's bytes, the same every time", async () => {
    expect(await sha256Hex(new TextEncoder().encode("abc"))).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
  });
});

/* ---------------------------------------------------------------- the route's rules */

import { handleReading } from "@/lib/receipt-reading";
import type { ProviderAnswer, ReadingDeps, UploadedFile } from "@/lib/receipt-reading";
import { analyzeWithService } from "@/lib/receipt-reading-send";

const png: UploadedFile = { bytes: new Uint8Array([1, 2, 3]), name: "r.png", type: "image/png" };

const completed = {
  request_id: "req_7",
  job_id: "job_7",
  status: "completed",
  data: { merchant_name: "ร้านบี", receipt_number: "B-1", receipt_date: "2026-09-21", total_paid: 35, items: [{ name: "กาแฟ", quantity: 1, unit_price: 35, line_total: 35 }] },
};

/** The route's rules over fake people, counts and service. Records what it was asked to do. */
function harness(over: Partial<ReadingDeps> = {}) {
  const calls: { file: UploadedFile; key: string; idem: string }[] = [];
  const logs: Parameters<ReadingDeps["log"]>[0][] = [];
  const deps: ReadingDeps = {
    userId: async () => "u1",
    key: "server-key",
    countSince: async () => ({ user: 0, all: 0 }),
    analyze: async (file, key, idem): Promise<ProviderAnswer> => {
      calls.push({ file, key, idem });
      return { status: 200, body: completed };
    },
    log: async (row) => {
      logs.push(row);
    },
    now: () => new Date("2026-12-09T03:00:00Z"),
    ...over,
  };
  return { deps, calls, logs };
}

describe("reading a receipt on the server", () => {
  it("refuses a signed-out caller before anything else", async () => {
    const { deps, calls } = harness({ userId: async () => null });
    const res = await handleReading(png, deps);
    expect(res.status).toBe(401);
    expect(res.body.code).toBe("SIGN_IN");
    expect(calls).toHaveLength(0);
  });

  it("says the key is not set", async () => {
    const { deps, calls } = harness({ key: undefined });
    const res = await handleReading(png, deps);
    expect(res.status).toBe(503);
    expect(res.body.code).toBe("NO_KEY");
    expect(calls).toHaveLength(0);
  });

  it("refuses a missing file, a type it cannot read and a file over 10 MB", async () => {
    const { deps, calls } = harness();
    expect((await handleReading(null, deps)).status).toBe(400);
    expect((await handleReading({ ...png, type: "text/plain" }, deps)).status).toBe(400);
    expect((await handleReading({ ...png, bytes: new Uint8Array(10 * 1024 * 1024 + 1) }, deps)).status).toBe(413);
    expect((await handleReading({ ...png, bytes: new Uint8Array(10 * 1024 * 1024) }, deps)).status).toBe(200);
    expect(calls).toHaveLength(1);
  });

  it("stops at the person's daily cap and at everyone's, counting from Bangkok midnight", async () => {
    let since: Date | undefined;
    const person = harness({ countSince: async (_u, s) => ((since = s), { user: 20, all: 20 }) });
    const res = await handleReading(png, person.deps);
    expect(res.status).toBe(429);
    expect(res.body.code).toBe("DAILY_CAP");
    expect(since?.toISOString()).toBe("2026-12-08T17:00:00.000Z");
    const everyone = harness({ countSince: async () => ({ user: 0, all: 300 }) });
    expect((await handleReading(png, everyone.deps)).status).toBe(429);
    expect(person.calls.length + everyone.calls.length).toBe(0);
  });

  it("sends the file's hash as the idempotency key, logs the call and returns the reading", async () => {
    const { deps, calls, logs } = harness();
    const res = await handleReading(png, deps);
    expect(res.status).toBe(200);
    expect(calls[0].key).toBe("server-key");
    expect(calls[0].idem).toBe(await sha256Hex(png.bytes));
    expect(res.body.reading).toMatchObject({ origin: "AI", merchant: "ร้านบี", totalSatang: 3500 });
    expect(res.body.raw).toEqual(completed);
    expect(res.body.requestId).toBe("req_7");
    expect(logs).toEqual([expect.objectContaining({ userId: "u1", status: 200, bytes: 3, mime: "image/png" })]);
  });

  it("passes the service's own daily budget on as 429 with its wait", async () => {
    const { deps } = harness({
      analyze: async () => ({ status: 429, body: { error: { code: "DAILY_INFERENCE_BUDGET_EXHAUSTED", message: "budget" } }, retryAfter: 3600 }),
    });
    const res = await handleReading(png, deps);
    expect(res.status).toBe(429);
    expect(res.body).toMatchObject({ code: "PROVIDER_BUDGET", retryAfter: 3600 });
  });

  it("answers 504 when the job never finishes and 502 with the service's words when it fails", async () => {
    const slow = harness({ analyze: async () => ({ error: "timeout" }) });
    const slowRes = await handleReading(png, slow.deps);
    expect(slowRes.status).toBe(504);
    expect(slowRes.body.code).toBe("TIMEOUT");
    expect(slow.logs[0].status).toBe(504);
    const broken = harness({ analyze: async () => ({ status: 500, body: { error: { code: "X", message: "อ่านไม่ได้" } } }) });
    const brokenRes = await handleReading(png, broken.deps);
    expect(brokenRes.status).toBe(502);
    expect(brokenRes.body).toMatchObject({ code: "FAILED", message: "อ่านไม่ได้" });
  });
});

describe("talking to the document service", () => {
  type Seen = { url: string; method: string; auth: string | null; idem: string | null };

  /** A fake fetch that answers from a script and records what was asked. */
  function fakeFetch(answers: Response[]) {
    const seen: Seen[] = [];
    const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const headers = new Headers(init?.headers);
      seen.push({ url: String(input), method: init?.method ?? "GET", auth: headers.get("authorization"), idem: headers.get("idempotency-key") });
      const next = answers.shift();
      if (!next) throw new Error("no more answers");
      return next;
    }) as typeof fetch;
    return { impl, seen };
  }
  const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
    new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

  it("posts the file with the key and the idempotency key", async () => {
    const { impl, seen } = fakeFetch([json(200, completed)]);
    const res = await analyzeWithService(png, "k1", "idem-1", { fetchImpl: impl, sleep: async () => {} });
    expect(res).toEqual({ status: 200, body: completed });
    expect(seen[0]).toEqual({ url: "https://aidocument.digitalvalue.co.th/api/v1/analyze", method: "POST", auth: "Bearer k1", idem: "idem-1" });
  });

  it("polls a 202 job, with the key, until it completes", async () => {
    const { impl, seen } = fakeFetch([
      json(202, { status: "processing", status_url: "/api/v1/jobs/j1" }, { "retry-after": "2" }),
      json(202, { status: "processing" }),
      json(200, completed),
    ]);
    const waits: number[] = [];
    const res = await analyzeWithService(png, "k1", "idem-1", { fetchImpl: impl, sleep: async (ms) => void waits.push(ms) });
    expect(res).toEqual({ status: 200, body: completed });
    expect(seen.slice(1).map((s) => [s.method, s.url, s.auth])).toEqual([
      ["GET", "https://aidocument.digitalvalue.co.th/api/v1/jobs/j1", "Bearer k1"],
      ["GET", "https://aidocument.digitalvalue.co.th/api/v1/jobs/j1", "Bearer k1"],
    ]);
    expect(waits[0]).toBe(2000);
  });

  it("gives up on a job that never finishes", async () => {
    const forever = Array.from({ length: 50 }, () => json(202, { status: "processing", status_url: "https://aidocument.digitalvalue.co.th/api/v1/jobs/j2" }));
    const { impl } = fakeFetch(forever);
    let clock = 0;
    const res = await analyzeWithService(png, "k1", "idem-1", {
      fetchImpl: impl,
      sleep: async (ms) => void (clock += ms),
      now: () => clock,
      deadlineMs: 5_000,
    });
    expect(res).toEqual({ error: "timeout" });
  });

  it("reads the wait the service asks for on 429", async () => {
    const { impl } = fakeFetch([json(429, { error: { code: "DAILY_INFERENCE_BUDGET_EXHAUSTED" } }, { "retry-after": "120" })]);
    const res = await analyzeWithService(png, "k1", "idem-1", { fetchImpl: impl, sleep: async () => {} });
    expect(res).toMatchObject({ status: 429, retryAfter: 120 });
  });

  it("says unreachable when the network fails", async () => {
    const impl = (async () => {
      throw new TypeError("fetch failed");
    }) as typeof fetch;
    expect(await analyzeWithService(png, "k1", "idem-1", { fetchImpl: impl, sleep: async () => {} })).toEqual({ error: "unreachable" });
  });
});

describe("the key stays with the service", () => {
  it("never follows a job address on another host", async () => {
    const seen: string[] = [];
    const impl = (async (input: RequestInfo | URL) => {
      seen.push(String(input));
      return new Response(JSON.stringify({ status: "processing", status_url: "https://elsewhere.example/jobs/1" }), { status: 202 });
    }) as typeof fetch;
    expect(await analyzeWithService(png, "k1", "idem-1", { fetchImpl: impl, sleep: async () => {} })).toEqual({ error: "unreachable" });
    expect(seen).toEqual(["https://aidocument.digitalvalue.co.th/api/v1/analyze"]);
  });
});
