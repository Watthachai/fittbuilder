import type { ProviderAnswer, UploadedFile } from "./receipt-reading";

/**
 * The network side of reading a receipt: the AI document service itself.
 *
 * The key travels only from here, only to the service's own host. A background
 * job is waited on here too, so the person's browser makes one request and
 * gets one answer.
 */

const SERVICE = "https://aidocument.digitalvalue.co.th";

type Options = {
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  /** How long to wait for a job, in all. */
  deadlineMs?: number;
};

const readBody = async (res: Response): Promise<unknown> => {
  const raw = await res.text();
  try {
    return JSON.parse(raw);
  } catch {
    return { error: { code: "NOT_JSON", message: raw.slice(0, 300) } };
  }
};

const retryAfterOf = (res: Response): number | undefined => {
  const n = Number(res.headers.get("retry-after"));
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

/** The job's address, only if it is on the service's own host — never send the key anywhere else. */
function statusUrlOf(body: unknown): string | null | "foreign" {
  const raw = body !== null && typeof body === "object" ? (body as Record<string, unknown>).status_url : undefined;
  if (typeof raw !== "string" || !raw) return null;
  const url = new URL(raw, SERVICE);
  return url.origin === SERVICE ? url.toString() : "foreign";
}

export async function analyzeWithService(
  file: UploadedFile,
  key: string,
  idempotencyKey: string,
  opts: Options = {}
): Promise<ProviderAnswer> {
  const doFetch = opts.fetchImpl ?? fetch;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = opts.now ?? Date.now;
  const deadline = now() + (opts.deadlineMs ?? 120_000);
  const auth = { authorization: `Bearer ${key}`, accept: "application/json" };
  const remaining = () => Math.max(1_000, deadline - now());

  const form = new FormData();
  form.append("files", new Blob([file.bytes as BlobPart], { type: file.type }), file.name);

  try {
    let res = await doFetch(`${SERVICE}/api/v1/analyze`, {
      method: "POST",
      headers: { ...auth, "idempotency-key": idempotencyKey },
      body: form,
      signal: AbortSignal.timeout(remaining()),
    });
    let body = await readBody(res);
    let jobUrl: string | null = null;

    while (res.status === 202) {
      const next = statusUrlOf(body);
      if (next === "foreign") return { error: "unreachable" };
      if (next) jobUrl = next;
      if (!jobUrl) return { status: 502, body: { error: { code: "NO_STATUS_URL", message: "บริการไม่ได้บอกที่ติดตามงาน" } } };
      const wait = Math.max(retryAfterOf(res) ?? 2, 1) * 1000;
      if (now() + wait > deadline) return { error: "timeout" };
      await sleep(wait);
      res = await doFetch(jobUrl, { method: "GET", headers: auth, signal: AbortSignal.timeout(remaining()) });
      body = await readBody(res);
    }

    const retryAfter = res.status === 429 ? retryAfterOf(res) : undefined;
    return { status: res.status, body, ...(retryAfter !== undefined ? { retryAfter } : {}) };
  } catch (e) {
    if (e instanceof Error && e.name === "TimeoutError") return { error: "timeout" };
    return { error: "unreachable" };
  }
}
