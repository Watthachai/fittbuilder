import { receiveWebhook } from "@/lib/line/handlers";
import { lineDeps } from "@/lib/line/store";
import { readBounded } from "@/lib/line/http";
import { clientIp, rateLimit } from "@/lib/rate-limit";

/**
 * Where LINE sends a connected OA's webhooks (set by /api/line/connect). Public:
 * LINE signs every request with the channel secret, and nothing unsigned is
 * stored. Answers fast — profiles are looked up later, when the demo reads.
 */
export const runtime = "nodejs";

const MAX_BODY = 1024 * 1024;

export async function POST(request: Request, ctx: { params: Promise<{ channel: string }> }) {
  const limit = await rateLimit(`line-webhook:${clientIp(request)}`, 1200);
  if (!limit.ok) return Response.json({ error: "ถี่เกินไป" }, { status: 429 });
  const { channel } = await ctx.params;
  const raw = await readBounded(request, MAX_BODY);
  if (!raw) return Response.json({ error: "เนื้อหาใหญ่เกินไป" }, { status: 413 });
  const answer = await receiveWebhook({ channelId: channel, raw, signature: request.headers.get("x-line-signature") }, lineDeps);
  return Response.json(answer.body, { status: answer.status });
}
