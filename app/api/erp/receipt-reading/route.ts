import { clientIp, rateLimit } from "@/lib/rate-limit";
import { ALL_DAILY_CAP, CALLER_DAILY_CAP, MAX_FILE_BYTES, handleReading } from "@/lib/receipt-reading";
import type { Quota, UploadedFile } from "@/lib/receipt-reading";
import { analyzeWithService } from "@/lib/receipt-reading-send";

/**
 * Read a receipt with the AI document service — for the expense system in the
 * marketplace (/erp) and in every project taken from it.
 *
 * A project's preview runs on *.webcontainer-api.io, which the service will not
 * answer from a browser, so the module sends the file here and this route
 * attaches `DOCSERVICE_API_KEY`, a server secret set in the Cloud Build trigger.
 * The key is sent only to the service; it is never in git and never reaches a
 * browser. Open to any origin and needs no sign-in (the preview carries no
 * cookies); a daily quota per address and overall guards the service's budget.
 */
export const runtime = "nodejs";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "content-type",
  "Access-Control-Max-Age": "600",
  "Cross-Origin-Resource-Policy": "cross-origin",
};

const DAY_MS = 24 * 60 * 60 * 1000;
/** Room for the multipart wrapping around a file at the limit. */
const MAX_REQUEST_BYTES = MAX_FILE_BYTES + 64 * 1024;

const answer = (body: Record<string, unknown>, status: number) => Response.json(body, { status, headers: CORS });

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS });
}

export async function POST(request: Request) {
  const ip = clientIp(request);
  const burst = await rateLimit(`receipt-read:${ip}`, 10);
  if (!burst.ok) return answer({ code: "RATE", message: "ส่งอ่านถี่เกินไป รอสักครู่แล้วลองใหม่", retryAfter: burst.retryAfter }, 429);
  if (Number(request.headers.get("content-length") ?? 0) > MAX_REQUEST_BYTES) {
    return answer({ code: "SIZE", message: "ไฟล์ใหญ่เกิน 10 MB" }, 413);
  }

  const form = await request.formData().catch(() => null);
  const entry = form?.get("file");
  const file: UploadedFile | null =
    entry instanceof File ? { bytes: new Uint8Array(await entry.arrayBuffer()), name: entry.name, type: entry.type } : null;

  const result = await handleReading(file, {
    key: process.env.DOCSERVICE_API_KEY,
    quota: async (): Promise<Quota> => {
      const caller = await rateLimit(`receipt-read-day:${ip}`, CALLER_DAILY_CAP, DAY_MS);
      if (!caller.ok) return { ok: false, who: "caller", retryAfter: caller.retryAfter };
      const everyone = await rateLimit("receipt-read-day:all", ALL_DAILY_CAP, DAY_MS);
      if (!everyone.ok) return { ok: false, who: "all", retryAfter: everyone.retryAfter };
      return { ok: true };
    },
    analyze: (f, key, idempotencyKey) => analyzeWithService(f, key, idempotencyKey),
  });
  return answer(result.body, result.status);
}
