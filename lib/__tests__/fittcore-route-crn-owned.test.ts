import { beforeEach, expect, it, vi } from "vitest";

// A module whose code lives at the Code Runner is never sent from FITT Builder:
// the studio's window refuses it, and so does the route, whatever the client sends.
const owned = new Set<string>();
const sent = vi.fn(async () => new Response(JSON.stringify({ job_id: "j1", status: "queued", build_no: 1 }), { status: 202 }));

process.env.FITTCORE_DIRECT_CRN_URL = "http://crn.test";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/admin-server", () => ({ getAdminUser: async () => ({ id: "staff-1" }) }));
vi.mock("@/lib/rate-limit", () => ({ clientIp: () => "1.2.3.4", rateLimit: async () => ({ ok: true }) }));
vi.mock("@/lib/systems-server", () => ({ isCrnOwned: async (id: string) => owned.has(id) }));
vi.stubGlobal("fetch", sent);

const { POST } = await import("../../app/api/fittcore/route");
const send = (projectId: string) =>
  POST(
    new Request("http://x/api/fittcore", {
      method: "POST",
      body: JSON.stringify({ org_id: "org-1", project_id: projectId, name: "BSA Funnel", zip_base64: "AAAA", zip_bytes: 3, prompts: [] }),
    })
  );

beforeEach(() => {
  owned.clear();
  sent.mockClear();
});

it("refuses a project whose code lives at the Code Runner, and sends nothing", async () => {
  owned.add("p-bsa");
  const r = await send("p-bsa");
  expect(r.status).toBe(409);
  expect(((await r.json()) as { error: string }).error).toMatch(/ดูแลที่ Code Runner/);
  expect(sent).not.toHaveBeenCalled();
});

it("sends any other project as before", async () => {
  const r = await send("p-new");
  expect(r.status).toBe(200); // the route answers the studio 200 { jobId, state } for CRN's 202
  expect(sent).toHaveBeenCalledOnce();
});
