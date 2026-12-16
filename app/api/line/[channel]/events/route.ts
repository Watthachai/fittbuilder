import { readEvents } from "@/lib/line/handlers";
import { bearerOf, demoAnswer, preflight } from "@/lib/line/http";
import { lineDeps } from "@/lib/line/store";
import { clientIp, rateLimit } from "@/lib/rate-limit";

/**
 * A demo reading its OA's chat: events after `?after=<id>`, with the people's
 * LINE names. The demo's key (from its line-link.ts) is the only way in.
 */
export const runtime = "nodejs";

export async function GET(request: Request, ctx: { params: Promise<{ channel: string }> }) {
  const limit = await rateLimit(`line-read:${clientIp(request)}`, 240);
  if (!limit.ok) return demoAnswer({ status: 429, body: { error: "อ่านถี่เกินไป รอสักครู่" } });
  const { channel } = await ctx.params;
  const after = Number(new URL(request.url).searchParams.get("after") ?? "0");
  return demoAnswer(await readEvents({ channelId: channel, key: bearerOf(request), after: Number.isFinite(after) ? after : 0 }, lineDeps));
}

export const OPTIONS = preflight;
