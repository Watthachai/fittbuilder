import { sendText } from "@/lib/line/handlers";
import { bearerOf, demoAnswer, preflight } from "@/lib/line/http";
import { lineDeps } from "@/lib/line/store";
import { clientIp, rateLimit } from "@/lib/rate-limit";

/**
 * A demo answering a person on LINE. Only people who wrote to the OA, text only,
 * reply token first and push after (lib/line/handlers.ts sendText).
 */
export const runtime = "nodejs";

export async function POST(request: Request, ctx: { params: Promise<{ channel: string }> }) {
  const limit = await rateLimit(`line-send-ip:${clientIp(request)}`, 60);
  if (!limit.ok) return demoAnswer({ status: 429, body: { error: "ส่งถี่เกินไป รอสักครู่" } });
  const { channel } = await ctx.params;
  const body = (await request.json().catch(() => null)) as { to?: unknown; text?: unknown } | null;
  if (!body || typeof body.to !== "string" || typeof body.text !== "string") {
    return demoAnswer({ status: 400, body: { error: "ต้องมีผู้รับ (to) และข้อความ (text)" } });
  }
  return demoAnswer(await sendText({ channelId: channel, key: bearerOf(request), to: body.to, text: body.text }, lineDeps));
}

export const OPTIONS = preflight;
