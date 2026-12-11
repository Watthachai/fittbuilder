import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getUser, project, rateLimit } = vi.hoisted(() => ({
  getUser: vi.fn(),
  project: vi.fn(),
  rateLimit: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser },
    rpc: project,
  }),
}));
vi.mock("@/lib/rate-limit", () => ({ rateLimit }));

import { POST } from "@/app/api/projects/[id]/document-analysis/route";

const origin = "https://fitt-builder.fittbsa.com";
const id = "4d3bce07-c69d-486a-a768-2d6518f7941b";
const upstream = vi.fn<typeof fetch>();
const context = (projectId = id) => ({ params: Promise.resolve({ id: projectId }) });
function upload(from = origin, size = 5) {
  const body = new FormData();
  body.set("files", new File([new Uint8Array(size)], "synthetic.png", { type: "image/png" }));
  return new Request(origin + "/api/projects/" + id + "/document-analysis", {
    method: "POST",
    headers: { Origin: from, "Idempotency-Key": "synthetic-request-1" },
    body,
  });
}

describe("authenticated document analysis", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("PUBLIC_SITE_URL", "https://fitt-builder-856436363865.asia-southeast1.run.app");
    vi.stubEnv("DOCUMENT_ANALYSIS_PROJECT_ID", id);
    vi.stubEnv("DOCSERVICE_API_KEY", "synthetic-server-key");
    vi.stubGlobal("fetch", upstream);
    getUser.mockResolvedValue({ data: { user: { id: "member" } }, error: null });
    project.mockResolvedValue({ data: true, error: null });
    rateLimit.mockResolvedValue({ ok: true });
    upstream.mockResolvedValue(new Response('{"status":"completed","data":{"items":[]}}', {
      headers: { "content-type": "application/json", "x-request-id": "req_test" },
    }));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("rejects an unauthenticated request before forwarding", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null });
    expect((await POST(upload(), context())).status).toBe(401);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("rejects a project unavailable to the caller.s edit permissions", async () => {
    project.mockResolvedValue({ data: false, error: null });
    expect((await POST(upload(), context())).status).toBe(404);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("rejects cross-origin requests and other projects", async () => {
    expect((await POST(upload("https://other.invalid"), context())).status).toBe(403);
    expect((await POST(upload(), context("8f43e480-0690-4535-9b6e-5572867abad0"))).status).toBe(404);
    expect(upstream).not.toHaveBeenCalled();
  });

  it("forwards the file and key only to the fixed Document Service route", async () => {
    const result = await POST(upload(), context());
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual({ status: "completed", data: { items: [] } });
    expect(result.headers.get("x-request-id")).toBe("req_test");
    expect(result.headers.get("authorization")).toBeNull();
    const [url, init] = upstream.mock.calls[0];
    expect(url).toBe("https://aidocument.digitalvalue.co.th/api/v1/analyze");
    expect(init?.redirect).toBe("error");
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer synthetic-server-key");
    expect(new Headers(init?.headers).get("idempotency-key")).toBe("synthetic-request-1");
    expect((init?.body as FormData).get("files")).toMatchObject({ name: "synthetic.png", size: 5 });
  });

  it("rejects an oversized document before sending it", async () => {
    expect((await POST(upload(origin, 10 * 1024 * 1024 + 1), context())).status).toBe(413);
    expect(upstream).not.toHaveBeenCalled();
  });
});
