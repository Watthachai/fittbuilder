import { after } from "next/server";
import { z } from "zod";
import { generateText, MissingApiKeyError, type TokenUsage } from "@/lib/gemini";
import { currentUserId, recordUsage } from "@/lib/ai-usage";
import { clientIp, rateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";
import { factLabel, parseFacts } from "@/lib/proposal-facts";
import { combineRuns, type ReviewRun } from "@/lib/proposal-review";
import { buildReviewUser, parseReviewRun, REVIEW_SYSTEM } from "@/lib/proposal-review-write";

/**
 * "ตรวจก่อนส่ง": three runs of the reviewer that never see each other,
 * combined by median (lib/proposal-review). Whatever runs come back are
 * combined; fewer than three asks for a person to read it too.
 *
 * The project is read as the caller only to authorise — the paper's text, the
 * facts and the quotation brief come from the panel, which already holds them.
 */
const clamped = (n: number) => z.preprocess((v) => (typeof v === "string" ? v.slice(0, n) : ""), z.string());

const bodySchema = z.object({
  projectId: z.string().uuid(),
  text: clamped(40_000),
  facts: z.unknown(),
  excluded: z.array(clamped(300)).transform((a) => a.slice(0, 30)).catch([]),
  quote: clamped(8_000).default(""),
});

const RUNS = 3;

export async function POST(request: Request) {
  const limit = await rateLimit(`proposal:${clientIp(request)}`, 20);
  if (!limit.ok) return Response.json({ error: "คำขอถี่เกินไป" }, { status: 429 });

  let body: z.infer<typeof bodySchema>;
  try {
    body = bodySchema.parse(await request.json());
  } catch {
    return Response.json({ error: "คำขอไม่ถูกต้อง" }, { status: 400 });
  }
  if (!body.text.trim()) return Response.json({ error: "ยังไม่มีข้อเสนอให้ตรวจ" }, { status: 400 });

  const supabase = await createClient();
  const { data: row } = await supabase.from("fittbuilder_projects").select("id").eq("id", body.projectId).maybeSingle();
  if (!row) return Response.json({ error: "ไม่มีสิทธิ์เข้าถึงโปรเจกต์นี้" }, { status: 403 });

  const facts = parseFacts(body.facts);
  const user = buildReviewUser({ text: body.text, facts, excluded: body.excluded, quote: body.quote });

  let usage: TokenUsage | null = null;
  const addUsage = (u: TokenUsage) => {
    usage = usage
      ? { promptTokens: usage.promptTokens + u.promptTokens, outputTokens: usage.outputTokens + u.outputTokens, totalTokens: usage.totalTokens + u.totalTokens }
      : u;
  };
  const userId = await currentUserId();
  after(() => void recordUsage({ userId, projectId: body.projectId, kind: "proposal_review", usage }));

  const once = async () =>
    parseReviewRun(await generateText({ system: REVIEW_SYSTEM, user, json: true, level: "high", maxOutputTokens: 8192, onUsage: addUsage }));

  const settled = await Promise.allSettled(Array.from({ length: RUNS }, once));
  for (const r of settled) {
    if (r.status === "rejected") {
      if (r.reason instanceof MissingApiKeyError) return Response.json({ error: r.reason.message }, { status: 500 });
      console.error("[proposal/review] run failed:", r.reason);
    }
  }
  const runs = settled.flatMap((r) => (r.status === "fulfilled" && r.value ? [r.value as ReviewRun] : []));
  if (runs.length === 0) return Response.json({ error: "ตรวจไม่สำเร็จ ลองอีกครั้งได้ครับ" }, { status: 422 });

  const review = combineRuns(runs, body.quote.trim() !== "", facts.declined.map(factLabel));
  return Response.json({ review });
}
