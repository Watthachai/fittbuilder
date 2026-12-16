import type { Answer } from "./handlers";

/**
 * How the demo-facing LINE routes answer: any origin may call them (a project's
 * preview runs on *.webcontainer-api.io, a share page on our own domain), the
 * preview's cross-origin isolation needs CORP cross-origin, and nothing is cached.
 */
export const DEMO_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Cross-Origin-Resource-Policy": "cross-origin",
  "cache-control": "no-store",
};

export const demoAnswer = (a: Answer) => Response.json(a.body, { status: a.status, headers: DEMO_HEADERS });

export const preflight = () => new Response(null, { status: 204, headers: DEMO_HEADERS });

/** The demo key from `Authorization: Bearer <key>`, or "". */
export const bearerOf = (request: Request) => (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
