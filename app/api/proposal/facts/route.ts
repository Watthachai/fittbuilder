import { after } from "next/server";
import { z } from "zod";
import { generateText, MissingApiKeyError, type TokenUsage } from "@/lib/gemini";
import { currentUserId, recordUsage } from "@/lib/ai-usage";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { getProjectOrgDnaContext } from "@/lib/org-context";
import { getProjectVoiceContext } from "@/lib/fittvoice/agent-context";
import { docsFromFiles } from "@/lib/define";
import { screenIndexEntries } from "@/lib/screen-index";
import { parseFacts } from "@/lib/proposal-facts";
import { buildFactsUser, FACTS_SYSTEM, parseFactsAnswer } from "@/lib/proposal-facts-write";
import type { ProjectFiles } from "@/lib/types";

/**
 * The questions round before a proposal's first page: draft what the brief,
 * the screens and the FITT Voice summaries can tell, and ask the rest.
 *
 * Same access rule as /api/proposal: the project is read as the caller, so RLS
 * decides; the meeting summaries are read the same way.
 */
const clamped = (n: number) => z.preprocess((v) => (typeof v === "string" ? v.slice(0, n) : ""), z.string());

const bodySchema = z.object({
  projectId: z.string().uuid(),
  projectName: clamped(200).default(""),
  customerName: clamped(300).default(""),
  brandName: clamped(300).default(""),
  screens: z
    .array(z.object({ name: clamped(200), note: clamped(600).default("") }))
    .transform((a) => a.slice(0, 400))
    .catch([]),
  journey: z.array(clamped(300)).transform((a) => a.slice(0, 400)).catch([]),
  modules: z.array(clamped(200)).transform((a) => a.slice(0, 60)).catch([]),
  facts: z.unknown(),
  excluded: z.array(clamped(300)).transform((a) => a.slice(0, 30)).catch([]),
});

export async function POST(request: Request) {
  const limit = await rateLimit(`proposal:${clientIp(request)}`, 20);
  if (!limit.ok) return Response.json({ error: "คำขอถี่เกินไป" }, { status: 429 });

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch {
    return Response.json({ error: "คำขอไม่ถูกต้อง" }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: row } = await supabase.from("fittbuilder_projects").select("files").eq("id", body.projectId).maybeSingle();
  if (!row) return Response.json({ error: "ไม่มีสิทธิ์เข้าถึงโปรเจกต์นี้" }, { status: 403 });

  const files = (row.files ?? {}) as ProjectFiles;
  const docs = docsFromFiles(files);
  const [orgContext, voice] = await Promise.all([
    getProjectOrgDnaContext(body.projectId),
    getProjectVoiceContext(body.projectId),
  ]);
  const facts = parseFacts(body.facts);
  const screens = body.screens.length ? body.screens : screenIndexEntries(files).map((e) => ({ name: e.name, note: "" }));

  let usage: TokenUsage | null = null;
  const userId = await currentUserId();
  after(() => void recordUsage({ userId, projectId: body.projectId, kind: "proposal", usage }));

  try {
    const raw = await generateText({
      system: FACTS_SYSTEM,
      user: buildFactsUser({
        projectName: body.projectName,
        customerName: body.customerName,
        brandName: body.brandName,
        brd: docs.brd ?? "",
        prd: docs.prd ?? "",
        voice,
        orgContext,
        screens,
        journey: body.journey,
        modules: body.modules,
        facts,
        excluded: body.excluded,
      }),
      json: true,
      level: "medium",
      maxOutputTokens: 12288,
      onUsage: (u) => {
        usage = u;
      },
    });
    const answer = parseFactsAnswer(raw, facts);
    if (!answer) return Response.json({ error: "เตรียมคำถามไม่สำเร็จ ลองอีกครั้งได้ครับ" }, { status: 422 });
    return Response.json(answer);
  } catch (error) {
    if (error instanceof MissingApiKeyError) return Response.json({ error: error.message }, { status: 500 });
    console.error("[proposal/facts] failed:", error);
    return Response.json({ error: "เตรียมคำถามไม่สำเร็จ กรุณาลองใหม่" }, { status: 500 });
  }
}
