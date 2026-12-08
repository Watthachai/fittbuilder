import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { resolvePublicTarget } from "@/lib/asset-check";
import { sendToTarget } from "@/lib/relay-send";
import { API_METHODS, apiConnectionSchema } from "@/lib/skills/api";
import { clientIp, rateLimit } from "@/lib/rate-limit";

/**
 * "ลองเรียก" in the connection editors: call one endpoint of a connection that is
 * still being written (no project yet, so the public relay cannot vouch for it).
 * Signed-in only — the path sits under the public /api/relay prefix, so the check
 * is here. Same SSRF guard and network side as the relay.
 */
export const runtime = "nodejs";

const bodySchema = z.object({
  connection: apiConnectionSchema,
  method: z.enum(API_METHODS),
  path: z.string().max(300),
  body: z.string().max(1024 * 1024).optional(),
});

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return Response.json({ error: "ต้องเข้าสู่ระบบก่อน" }, { status: 401 });
  const limit = await rateLimit(`relay-try:${clientIp(request)}`, 30);
  if (!limit.ok) return Response.json({ error: "ลองเรียกถี่เกินไป รอสักครู่" }, { status: 429 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ error: parsed.error.issues[0]?.message ?? "ข้อมูลไม่ครบ" }, { status: 400 });
  const { connection, method, path, body } = parsed.data;

  const url = `${connection.baseUrl.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
  const target = await resolvePublicTarget(url, { anyPort: true });
  if (!target) return Response.json({ error: "ที่อยู่ API นี้เข้าถึงไม่ได้ (ต้องเป็นที่อยู่สาธารณะ)" }, { status: 400 });

  const headers: Record<string, string> = { accept: "application/json" };
  for (const h of connection.headers) headers[h.name] = h.value;
  if (body) headers["content-type"] = "application/json";
  const answer = await sendToTarget(target, { method, headers, body: body ? new TextEncoder().encode(body) : undefined });
  if ("error" in answer) return Response.json({ error: answer.error }, { status: 502 });
  return Response.json({
    status: answer.status,
    contentType: answer.contentType,
    text: new TextDecoder().decode(answer.body.slice(0, 2048)),
  });
}
