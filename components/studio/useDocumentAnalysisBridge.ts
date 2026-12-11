"use client";

import { useEffect, type RefObject } from "react";

export function useDocumentAnalysisBridge(
  frameRef: RefObject<HTMLIFrameElement | null>,
  previewUrl: string | null,
  projectId: string | undefined,
) {
  useEffect(() => {
    if (!previewUrl || !projectId) return;
    const previewOrigin = new URL(previewUrl).origin;
    const endpoint = `/api/projects/${encodeURIComponent(projectId)}/document-analysis`;
    let active: AbortController | null = null;

    async function onMessage(event: MessageEvent) {
      if (event.origin !== previewOrigin || event.source !== frameRef.current?.contentWindow) return;
      const { data, ports } = event;
      if (data?.type !== "fitt:document-analysis" || ports.length !== 1) return;
      const port = ports[0];
      const replyError = (status: number, code: string, message: string) => {
        port.postMessage({ status, body: { error: { code, message, retryable: status >= 429 } } });
        port.close();
      };
      if (!(data.file instanceof File) || data.file.size > 10 * 1024 * 1024 || data.file.size === 0) {
        replyError(400, "INVALID_UPLOAD", "กรุณาแนบไฟล์ใบเสร็จขนาดไม่เกิน 10 MB");
        return;
      }
      if (typeof data.key !== "string" || !/^[!-~]{1,128}$/.test(data.key)) {
        replyError(400, "INVALID_IDEMPOTENCY_KEY", "Idempotency-Key ไม่ถูกต้อง");
        return;
      }
      if (active) {
        replyError(429, "ANALYSIS_IN_PROGRESS", "กำลังวิเคราะห์ใบเสร็จ กรุณารอให้รายการเดิมเสร็จ");
        return;
      }

      active = new AbortController();
      try {
        const body = new FormData();
        body.append("files", data.file, data.file.name);
        const response = await fetch(endpoint, {
          method: "POST",
          headers: { "Idempotency-Key": data.key },
          body,
          redirect: "manual",
          signal: AbortSignal.any([active.signal, AbortSignal.timeout(140_000)]),
        });
        if (response.type === "opaqueredirect" || response.status === 401) {
          replyError(401, "UNAUTHENTICATED", "กรุณาเข้าสู่ระบบ FITT Builder อีกครั้ง");
          return;
        }
        const result = await response.json();
        port.postMessage({
          status: response.status,
          body: result,
          idempotencyKey: response.headers.get("idempotency-key"),
        });
      } catch (error) {
        const timeout = error instanceof Error && error.name === "TimeoutError";
        replyError(timeout ? 504 : 502, timeout ? "DOCUMENT_ANALYSIS_TIMEOUT" : "BUILDER_CONNECTION_ERROR",
          timeout ? "หมดเวลารอผลวิเคราะห์ใบเสร็จ" : "ติดต่อบริการวิเคราะห์ใบเสร็จไม่ได้");
      } finally {
        port.close();
        active = null;
      }
    }

    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("message", onMessage);
      active?.abort();
    };
  }, [frameRef, previewUrl, projectId]);
}
