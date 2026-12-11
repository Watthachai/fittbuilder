import { randomUUID } from "node:crypto";
import { publicSiteUrl } from "@/lib/origin";
import { rateLimit } from "@/lib/rate-limit";
import { readCapped } from "@/lib/relay";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const studioOrigin = "https://fitt-builder.fittbsa.com";
const analyzeURL = "https://aidocument.digitalvalue.co.th/api/v1/analyze";
const fileLimit = 10 * 1024 * 1024;
const allowedTypes = new Set(["application/pdf", "image/jpeg", "image/png"]);
const idempotencyPattern = /^[!-~]{1,128}$/;

function problem(status: number, code: string, message: string, retryAfter?: number) {
  const headers = new Headers({ "cache-control": "no-store" });
  if (retryAfter) headers.set("retry-after", String(retryAfter));
  return Response.json({ error: { code, message, retryable: status === 429 || status >= 500 } }, { status, headers });
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const origin = process.env.NODE_ENV === "development" ? publicSiteUrl(request) : studioOrigin;
  if (!origin || request.headers.get("origin") !== origin) {
    return problem(403, "ORIGIN_DENIED", "กรุณาส่งใบเสร็จจากหน้า FITT Builder");
  }

  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return problem(401, "UNAUTHENTICATED", "กรุณาเข้าสู่ระบบ FITT Builder");

  const { id } = await params;
  if (id !== process.env.DOCUMENT_ANALYSIS_PROJECT_ID) {
    return problem(404, "PROJECT_NOT_FOUND", "ไม่พบโปรเจกต์ที่เปิดให้วิเคราะห์ใบเสร็จ");
  }
  const { data: canEdit, error } = await db.rpc("fittbuilder_can_edit_project", { pid: id, uid: user.id });
  if (error) return problem(503, "PROJECT_ACCESS_UNAVAILABLE", "ระบบตรวจสิทธิ์โปรเจกต์ไม่พร้อม");
  if (canEdit !== true) return problem(404, "PROJECT_NOT_FOUND", "ไม่พบโปรเจกต์ที่เปิดให้วิเคราะห์ใบเสร็จ");

  const apiKey = process.env.DOCSERVICE_API_KEY?.trim();
  if (!apiKey) return problem(503, "DOCUMENT_SERVICE_UNAVAILABLE", "ยังไม่ได้ตั้งค่าบริการวิเคราะห์ใบเสร็จ");

  const limit = await rateLimit(`project-document-analysis:${id}:${user.id}`, 10);
  if (!limit.ok) return problem(429, "RATE_LIMITED", "ส่งใบเสร็จถี่เกินไป กรุณารอสักครู่", limit.retryAfter);

  const key = request.headers.get("idempotency-key") ?? randomUUID();
  if (!idempotencyPattern.test(key)) {
    return problem(400, "INVALID_IDEMPOTENCY_KEY", "Idempotency-Key ไม่ถูกต้อง");
  }

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().startsWith("multipart/form-data;")) {
    return problem(415, "INVALID_UPLOAD", "กรุณาส่งไฟล์ใบเสร็จแบบ multipart/form-data");
  }
  let form: FormData;
  try {
    const bytes = await readCapped(request, fileLimit + 64 * 1024);
    if (!bytes) return problem(413, "FILE_TOO_LARGE", "รองรับไฟล์ขนาดไม่เกิน 10 MB");
    form = await new Response(new Uint8Array(bytes), { headers: { "content-type": contentType } }).formData();
  } catch {
    return problem(400, "INVALID_UPLOAD", "อ่านไฟล์ที่อัปโหลดไม่ได้");
  }
  const entries = Array.from(form.entries());
  const [field, file] = entries[0] ?? [];
  if (entries.length !== 1 || field !== "files" || !(file instanceof File) || !file.size) {
    return problem(400, "INVALID_UPLOAD", "กรุณาแนบไฟล์ใบเสร็จ 1 ไฟล์");
  }
  if (file.size > fileLimit) return problem(413, "FILE_TOO_LARGE", "รองรับไฟล์ขนาดไม่เกิน 10 MB");
  if (!allowedTypes.has(file.type)) return problem(415, "UNSUPPORTED_MEDIA_TYPE", "รองรับเฉพาะ PDF, JPG และ PNG");

  const body = new FormData();
  body.append("files", file, file.name);
  try {
    const upstream = await fetch(analyzeURL, {
      method: "POST",
      headers: { accept: "application/json", authorization: `Bearer ${apiKey}`, "idempotency-key": key },
      body,
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(130_000)]),
    });
    if (!upstream.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
      return problem(502, "INVALID_DOCUMENT_SERVICE_RESPONSE", "บริการวิเคราะห์ตอบกลับผิดรูปแบบ");
    }
    const result = await upstream.json();
    const headers = new Headers({ "cache-control": "no-store" });
    for (const name of ["idempotency-key", "x-request-id", "retry-after"]) {
      const value = upstream.headers.get(name);
      if (value !== null) headers.set(name, value);
    }
    return Response.json(result, { status: upstream.status, headers });
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      return problem(504, "DOCUMENT_ANALYSIS_TIMEOUT", "หมดเวลารอผลวิเคราะห์ใบเสร็จ");
    }
    return problem(502, "DOCUMENT_SERVICE_UNAVAILABLE", "ติดต่อบริการวิเคราะห์ใบเสร็จไม่ได้");
  }
}
