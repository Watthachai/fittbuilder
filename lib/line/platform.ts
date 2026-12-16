/**
 * The LINE Messaging API calls FITT Builder makes for a connected OA, with that
 * OA's channel access token. Paths and bodies as LINE documents them
 * (developers.line.biz/en/reference/messaging-api). Errors come back as
 * LineError with a Thai reason the studio or the demo can show as it is.
 */

const API = "https://api.line.me/v2/bot";
const TIMEOUT_MS = 8_000;

export class LineError extends Error {
  /** LINE's HTTP status; 0 when LINE could not be reached at all. */
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = "LineError";
    this.status = status;
  }
}

export type BotInfo = { userId: string; basicId: string; displayName: string; pictureUrl?: string; chatMode?: string };
export type WebhookTest = { success: boolean; statusCode?: number; reason?: string; detail?: string };
export type Profile = { userId: string; displayName: string; pictureUrl?: string };

function reasonFor(status: number, lineMessage: string): string {
  if (status === 401) return "LINE ไม่รับ Channel access token นี้ ตรวจว่าคัดลอกมาครบ และยังไม่ถูกออกใหม่หรือหมดอายุ";
  if (status === 403) return "OA นี้ไม่มีสิทธิ์ใช้คำสั่งนี้ของ LINE";
  if (status === 429) return "ส่งถี่เกินไป หรือโควตาข้อความของ OA เดือนนี้หมดแล้ว";
  if (status === 400) return `LINE ตอบว่าคำขอไม่ถูกต้อง${lineMessage ? `: ${lineMessage}` : ""}`;
  if (status === 404) return `LINE ไม่พบสิ่งที่ขอ${lineMessage ? `: ${lineMessage}` : ""}`;
  return `LINE ตอบกลับสถานะ ${status}${lineMessage ? `: ${lineMessage}` : ""}`;
}

export function linePlatform(token: string, fetchImpl: typeof fetch = fetch) {
  async function call<T>(method: string, path: string, body?: unknown, extra: Record<string, string> = {}): Promise<T> {
    const headers: Record<string, string> = { authorization: `Bearer ${token}`, ...extra };
    if (body !== undefined) headers["content-type"] = "application/json";
    let res: Response;
    try {
      res = await fetchImpl(`${API}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new LineError(0, "ติดต่อ LINE ไม่ได้ ลองใหม่อีกครั้ง");
    }
    const text = await res.text();
    let parsed: unknown = {};
    try {
      parsed = text ? JSON.parse(text) : {};
    } catch {
      parsed = {};
    }
    if (!res.ok) {
      const message = typeof (parsed as { message?: unknown }).message === "string" ? (parsed as { message: string }).message : "";
      throw new LineError(res.status, reasonFor(res.status, message.slice(0, 200)));
    }
    return parsed as T;
  }

  const text = (t: string) => [{ type: "text", text: t }];

  return {
    botInfo: () => call<BotInfo>("GET", "/info"),
    setWebhook: (endpoint: string) => call<object>("PUT", "/channel/webhook/endpoint", { endpoint }),
    testWebhook: () => call<WebhookTest>("POST", "/channel/webhook/test", {}),
    profile: (userId: string) => call<Profile>("GET", `/profile/${encodeURIComponent(userId)}`),
    reply: (replyToken: string, message: string) => call<object>("POST", "/message/reply", { replyToken, messages: text(message) }),
    /** `retryKey` (a UUID) lets LINE drop a second copy if this push is sent again. */
    push: (to: string, message: string, retryKey: string) =>
      call<object>("POST", "/message/push", { to, messages: text(message) }, { "X-Line-Retry-Key": retryKey }),
  };
}

export type LinePlatform = ReturnType<typeof linePlatform>;
