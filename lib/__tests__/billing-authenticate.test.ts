import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";

const store = {
  binding: { id: "bind_1" } as { id: string } | null,
  fail: false,
  lookedUp: [] as string[],
};
const touched = vi.fn();
vi.mock("@/lib/billing/store", () => ({
  findBillingBinding: async (hash: string) => {
    store.lookedUp.push(hash);
    if (store.fail) throw new Error("db down");
    return store.binding;
  },
  touchBillingBinding: async (id: string) => touched(id),
}));

const { authenticateBilling } = await import("@/lib/billing/authenticate");

beforeEach(() => {
  store.binding = { id: "bind_1" };
  store.fail = false;
  store.lookedUp = [];
  touched.mockReset();
});

describe("authenticateBilling", () => {
  it("looks the token up by its SHA-256 and counts the use", async () => {
    const r = await authenticateBilling("Bearer fbb_secret", "req_1");
    expect(r).toEqual({ ok: true, binding: { id: "bind_1" } });
    expect(store.lookedUp).toEqual([createHash("sha256").update("fbb_secret", "utf8").digest("hex")]);
    expect(touched).toHaveBeenCalledWith("bind_1");
  });

  it("refuses a missing header, a non-Bearer header and an unknown or revoked token", async () => {
    expect(await authenticateBilling(null, "req_1")).toMatchObject({ ok: false, code: "unauthorized" });
    expect(await authenticateBilling("Basic abc", "req_1")).toMatchObject({ ok: false, code: "unauthorized" });
    store.binding = null;
    expect(await authenticateBilling("Bearer fvb_voice_token", "req_1")).toMatchObject({ ok: false, code: "unauthorized" });
    expect(touched).not.toHaveBeenCalled();
  });

  it("answers internal, not unauthorized, when the database is down", async () => {
    store.fail = true;
    expect(await authenticateBilling("Bearer fbb_secret", "req_1")).toMatchObject({ ok: false, code: "internal" });
  });

  it("logs a database failure under the request id Billing is answered with", async () => {
    store.fail = true;
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await authenticateBilling("Bearer fbb_secret", "3865edc6-3bd5-44b4-ada0-385605188f46");
    expect(log).toHaveBeenCalledWith("[billing] authenticate failed (3865edc6-3bd5-44b4-ada0-385605188f46): db down");
    log.mockRestore();
  });
});
