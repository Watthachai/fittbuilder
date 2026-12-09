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
