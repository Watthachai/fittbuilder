import { relay } from "@/lib/relay";
import { sendToTarget } from "@/lib/relay-send";
import { resolvePublicTarget } from "@/lib/asset-check";
import { projectApis } from "@/lib/skills/api-server";
import { clientIp, rateLimit } from "@/lib/rate-limit";

/**
 * A demo's API calls, sent on to its project's connections (lib/relay.ts has the
 * rules and why this is public). Every method a demo may use answers here.
 */
export const runtime = "nodejs";

async function handle(request: Request): Promise<Response> {
  if (request.method !== "OPTIONS") {
    const limit = await rateLimit(`relay:${clientIp(request)}`, 240);
    if (!limit.ok) {
      return new Response("เรียก API ถี่เกินไป ลองใหม่อีกครั้ง", {
        status: 429,
        headers: { "Access-Control-Allow-Origin": "*", "Cross-Origin-Resource-Policy": "cross-origin" },
      });
    }
  }
  return relay(request, {
    apisFor: projectApis,
    resolve: (url) => resolvePublicTarget(url, { anyPort: true }),
    send: sendToTarget,
  });
}

export { handle as GET, handle as POST, handle as PUT, handle as PATCH, handle as DELETE, handle as OPTIONS };
