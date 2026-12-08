import "server-only";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { resolvePublicTarget, type PublicTarget } from "./asset-check";
import type { SendInit, SendResult } from "./relay";

/**
 * The relay's real network side (lib/relay.ts holds the rules).
 *
 * Same discipline as the media relay (lib/asset-proxy.ts): it DIALS THE VALIDATED
 * ADDRESS, never the hostname (the name travels in Host and in TLS servername, so
 * certificates still verify), follows redirects by hand re-checking every hop —
 * and only for GET/HEAD, since replaying a POST at a new place is not what the
 * caller asked for — and abandons a body past the cap mid-stream.
 */

const MAX_RESPONSE_BYTES = 5 * 1024 * 1024;
const TIMEOUT_MS = 15_000;
const MAX_REDIRECTS = 3;

type Hop = SendResult | { redirect: string };

function hop(target: PublicTarget, init: SendInit): Promise<Hop> {
  return new Promise((resolve) => {
    const send = target.protocol === "https:" ? httpsRequest : httpRequest;
    const req = send(
      {
        host: target.address,
        family: target.family,
        servername: target.protocol === "https:" ? target.hostname : undefined,
        port: target.port,
        path: target.path,
        method: init.method,
        headers: {
          ...init.headers,
          Host: target.port === 80 || target.port === 443 ? target.hostname : `${target.hostname}:${target.port}`,
          "User-Agent": "FITT-Builder-API-Relay/1.0",
          "Accept-Encoding": "identity",
          ...(init.body ? { "Content-Length": String(init.body.length) } : {}),
        },
        timeout: TIMEOUT_MS,
      },
      (res) => {
        const status = res.statusCode ?? 502;
        if (status >= 300 && status < 400 && res.headers.location && (init.method === "GET" || init.method === "HEAD")) {
          res.destroy();
          resolve({ redirect: new URL(res.headers.location, `${target.protocol}//${target.hostname}${target.path}`).toString() });
          return;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_RESPONSE_BYTES) {
            res.destroy();
            resolve({ error: "too-large" });
            return;
          }
          chunks.push(chunk);
        });
        res.on("end", () =>
          resolve({ status, contentType: String(res.headers["content-type"] ?? ""), body: new Uint8Array(Buffer.concat(chunks)) })
        );
        res.on("error", () => resolve({ error: "unreachable" }));
      }
    );
    req.on("timeout", () => {
      req.destroy();
      resolve({ error: "timeout" });
    });
    req.on("error", () => resolve({ error: "unreachable" }));
    if (init.body) req.write(Buffer.from(init.body));
    req.end();
  });
}

export async function sendToTarget(first: PublicTarget, init: SendInit): Promise<SendResult> {
  let target = first;
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const out = await hop(target, init);
    if (!("redirect" in out)) return out;
    const next = await resolvePublicTarget(out.redirect, { anyPort: true });
    if (!next) return { error: "unreachable" };
    target = next;
  }
  return { error: "too-many-redirects" };
}
