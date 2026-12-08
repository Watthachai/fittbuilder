import { describe, expect, it } from "vitest";
import { relay, type RelayDeps, type SendInit } from "@/lib/relay";
import type { ApiConnection } from "@/lib/skills/api";
import type { PublicTarget } from "@/lib/asset-check";

const erp: ApiConnection = {
  id: "erp",
  name: "ERP",
  baseUrl: "https://api.example.com/v1",
  headers: [{ name: "x-api-key", value: "demo-key-123456" }],
  endpoints: [{ method: "GET", path: "/orders", description: "" }],
};

const target: PublicTarget = { address: "93.184.216.34", family: 4, hostname: "api.example.com", port: 443, protocol: "https:", path: "/v1/orders" };

/** The relay with a fake network: records what it was asked to send. */
function harness(over: Partial<RelayDeps> = {}) {
  const sent: { target: PublicTarget; init: SendInit }[] = [];
  const deps: RelayDeps = {
    apisFor: async (p) => (p === "p1" ? [erp] : []),
    resolve: async () => target,
    send: async (t, init) => {
      sent.push({ target: t, init });
      return { status: 200, contentType: "application/json", body: new TextEncoder().encode('[{"id":1}]') };
    },
    ...over,
  };
  const call = (url: string, init?: RequestInit) => relay(new Request(url, init), deps);
  return { sent, call };
}

const at = (target: string, p = "p1") => `https://fitt.test/api/relay?p=${p}&url=${encodeURIComponent(target)}`;

describe("the relay", () => {
  it("needs a project and an address", async () => {
    const { call, sent } = harness();
    expect((await call("https://fitt.test/api/relay?p=p1")).status).toBe(400);
    expect((await call(`https://fitt.test/api/relay?url=${encodeURIComponent("https://api.example.com/v1/orders")}`)).status).toBe(400);
    expect(sent).toHaveLength(0);
  });

  it("refuses an address none of the project's connections covers, without sending anything", async () => {
    const { call, sent } = harness();
    expect((await call(at("https://other.example.com/v1/orders"))).status).toBe(403);
    expect((await call(at("https://api.example.com/v1/orders", "no-such-project"))).status).toBe(403);
    expect(sent).toHaveLength(0);
  });

  it("refuses a private address", async () => {
    const { call, sent } = harness({ resolve: async () => null });
    expect((await call(at("https://api.example.com/v1/orders"))).status).toBe(400);
    expect(sent).toHaveLength(0);
  });

  it("sends the method and body on, with only the headers the connection declares", async () => {
    const { call, sent } = harness();
    const res = await call(at("https://api.example.com/v1/orders"), {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": "demo-key-123456", cookie: "sid=1", "x-other": "no" },
      body: '{"a":1}',
    });
    expect(res.status).toBe(200);
    expect(sent[0].init.method).toBe("POST");
    expect(sent[0].init.headers).toEqual({ "content-type": "application/json", "x-api-key": "demo-key-123456" });
    expect(new TextDecoder().decode(sent[0].init.body)).toBe('{"a":1}');
  });

  it("refuses a body over 1 MB", async () => {
    const { call, sent } = harness();
    const res = await call(at("https://api.example.com/v1/orders"), { method: "POST", body: "x".repeat(1024 * 1024 + 1) });
    expect(res.status).toBe(413);
    expect(sent).toHaveLength(0);
  });

  it("passes the answer through as it came, sandboxed and readable from the preview", async () => {
    const { call } = harness({ send: async () => ({ status: 404, contentType: "text/html", body: new TextEncoder().encode("<h1>no</h1>") }) });
    const res = await call(at("https://api.example.com/v1/orders"));
    expect(res.status).toBe(404);
    expect(await res.text()).toBe("<h1>no</h1>");
    expect(res.headers.get("content-type")).toBe("text/html");
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
    expect(res.headers.get("cross-origin-resource-policy")).toBe("cross-origin");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("content-security-policy")).toBe("sandbox; default-src 'none'");
  });

  it("answers the browser's preflight with the methods and the connection's header names", async () => {
    const { call, sent } = harness();
    const res = await call(at("https://api.example.com/v1/orders"), { method: "OPTIONS" });
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-methods")).toBe("GET, POST, PUT, PATCH, DELETE");
    expect(res.headers.get("access-control-allow-headers")).toBe("content-type, accept, x-api-key");
    expect(sent).toHaveLength(0);
  });

  it("says why when the far side is too big, too slow or not there", async () => {
    for (const [error, status] of [["too-large", 502], ["timeout", 504], ["unreachable", 502], ["too-many-redirects", 502]] as const) {
      const { call } = harness({ send: async () => ({ error }) });
      const res = await call(at("https://api.example.com/v1/orders"));
      expect(res.status).toBe(status);
      expect(res.headers.get("access-control-allow-origin")).toBe("*");
    }
  });

  it("stops reading a body that never ends once it passes 1 MB", async () => {
    const { sent } = harness();
    let pulled = 0;
    const endless = new ReadableStream<Uint8Array>({
      // slow and small, so a relay that buffers everything holds little before the test gives up on it
      async pull(controller) {
        pulled++;
        await new Promise((r) => setTimeout(r, 1));
        controller.enqueue(new Uint8Array(16 * 1024));
      },
    });
    const deps = { apisFor: async () => [erp], resolve: async () => target, send: async () => ({ error: "unreachable" as const }) };
    const res = await relay(
      new Request(at("https://api.example.com/v1/orders"), { method: "POST", body: endless, duplex: "half" } as RequestInit),
      deps
    );
    expect(res.status).toBe(413);
    expect(pulled).toBeLessThan(80);
    expect(sent).toHaveLength(0);
  }, 2_000);
});

