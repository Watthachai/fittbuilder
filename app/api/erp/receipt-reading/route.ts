import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { MAX_FILE_BYTES, handleReading } from "@/lib/receipt-reading";
import type { UploadedFile } from "@/lib/receipt-reading";
import { analyzeWithService } from "@/lib/receipt-reading-send";

/**
 * Read a receipt with the AI document service for the expense system in /erp.
 *
 * Under a public prefix so a signed-out visitor gets a sentence ("เข้าสู่ระบบก่อน")
 * rather than a login page; the sign-in check is in `handleReading`. The key is
 * `DOCSERVICE_API_KEY`, a server secret: it is read here and sent only to the
 * service. The admin client is used for the readings log alone — the caller is
 * checked first, and the log holds no file and no reading.
 */
export const runtime = "nodejs";

/** Room for the multipart wrapping around a file at the limit. */
const MAX_REQUEST_BYTES = MAX_FILE_BYTES + 64 * 1024;

export async function POST(request: Request) {
  const limit = await rateLimit(`receipt-read:${clientIp(request)}`, 10);
  if (!limit.ok) {
    return Response.json({ code: "RATE", message: "ส่งอ่านถี่เกินไป รอสักครู่แล้วลองใหม่", retryAfter: limit.retryAfter }, { status: 429 });
  }
  if (Number(request.headers.get("content-length") ?? 0) > MAX_REQUEST_BYTES) {
    return Response.json({ code: "SIZE", message: "ไฟล์ใหญ่เกิน 10 MB" }, { status: 413 });
  }

  const form = await request.formData().catch(() => null);
  const entry = form?.get("file");
  const file: UploadedFile | null =
    entry instanceof File ? { bytes: new Uint8Array(await entry.arrayBuffer()), name: entry.name, type: entry.type } : null;

  const supabase = await createClient();
  const admin = createAdminClient();
  const readings = () => admin.from("fittbuilder_receipt_readings");

  const answer = await handleReading(file, {
    userId: async () => (await supabase.auth.getUser()).data.user?.id ?? null,
    key: process.env.DOCSERVICE_API_KEY,
    countSince: async (userId, since) => {
      const from = since.toISOString();
      const [mine, everyone] = await Promise.all([
        readings().select("id", { count: "exact", head: true }).eq("user_id", userId).gte("created_at", from),
        readings().select("id", { count: "exact", head: true }).gte("created_at", from),
      ]);
      if (mine.error) throw mine.error;
      if (everyone.error) throw everyone.error;
      return { user: mine.count ?? 0, all: everyone.count ?? 0 };
    },
    analyze: (f, key, idempotencyKey) => analyzeWithService(f, key, idempotencyKey),
    log: async (row) => {
      const { error } = await readings().insert({ user_id: row.userId, status: row.status, ms: row.ms, bytes: row.bytes, mime: row.mime });
      if (error) console.error("[receipt-reading] log failed:", error.message);
    },
    now: () => new Date(),
  });
  return Response.json(answer.body, { status: answer.status });
}
