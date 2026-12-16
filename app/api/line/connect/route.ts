import { createClient } from "@/lib/supabase/server";
import { UUID } from "@/lib/deploy/guard";
import { publicSiteUrl } from "@/lib/origin";
import { connect, disconnect, status } from "@/lib/line/handlers";
import { lineDeps } from "@/lib/line/store";
import { rateLimit } from "@/lib/rate-limit";

/**
 * The studio's "เชื่อม LINE": connect a project to a LINE OA, see whether it is
 * connected, disconnect it. Only someone who may edit the project. The channel
 * secret and token come in here once and are never sent back.
 */
export const runtime = "nodejs";

const NO_STORE = { "cache-control": "no-store" };
const answer = (body: unknown, status = 200) => Response.json(body, { status, headers: NO_STORE });

async function editor(projectId: string | null): Promise<{ userId: string } | Response> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return answer({ error: "ต้องเข้าสู่ระบบก่อน" }, 401);
  if (!projectId || !UUID.test(projectId)) return answer({ error: "ไม่พบโปรเจกต์" }, 404);
  const can = await supabase.rpc("fittbuilder_can_edit_project", { pid: projectId, uid: user.id });
  if (can.error) return answer({ error: "ตรวจสิทธิ์ไม่สำเร็จ ลองใหม่อีกครั้ง" }, 500);
  if (can.data !== true) return answer({ error: "ไม่มีสิทธิ์แก้โปรเจกต์นี้" }, 403);
  return { userId: user.id };
}

function siteOf(request: Request): string | Response {
  const site = publicSiteUrl(request);
  return site ?? answer({ error: "เซิร์ฟเวอร์ยังไม่ได้ตั้งที่อยู่สาธารณะ (PUBLIC_SITE_URL)" }, 500);
}

export async function GET(request: Request) {
  const projectId = new URL(request.url).searchParams.get("project");
  const who = await editor(projectId);
  if (who instanceof Response) return who;
  const site = siteOf(request);
  if (site instanceof Response) return site;
  return answer(await status(projectId!, site, lineDeps));
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { projectId?: unknown; secret?: unknown; token?: unknown } | null;
  const projectId = typeof body?.projectId === "string" ? body.projectId : null;
  const who = await editor(projectId);
  if (who instanceof Response) return who;
  const limit = await rateLimit(`line-connect:${who.userId}`, 10);
  if (!limit.ok) return answer({ error: "ลองเชื่อมถี่เกินไป รอสักครู่" }, 429);
  const site = siteOf(request);
  if (site instanceof Response) return site;
  const result = await connect(
    {
      projectId: projectId!,
      secret: typeof body?.secret === "string" ? body.secret : "",
      token: typeof body?.token === "string" ? body.token : "",
      userId: who.userId,
      site,
    },
    lineDeps
  );
  return answer(result.body, result.status);
}

export async function DELETE(request: Request) {
  const projectId = new URL(request.url).searchParams.get("project");
  const who = await editor(projectId);
  if (who instanceof Response) return who;
  await disconnect(projectId!, lineDeps);
  return new Response(null, { status: 204, headers: NO_STORE });
}
