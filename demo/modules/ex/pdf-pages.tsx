import { useEffect, useRef, useState } from "react";
import { FileText, Loader2 } from "lucide-react";

/**
 * A PDF receipt drawn page by page, by pdf.js rather than the browser's own viewer.
 *
 * The browser's viewer (an <object>) is a plugin, and the studio's preview frame
 * is sandboxed ("allow-scripts allow-same-origin allow-forms",
 * components/studio/PreviewPanel.tsx), which turns plugins off: the person saw a
 * bare "เปิดไฟล์ PDF" link where their receipt should have been (case #58), and
 * without allow-popups that link could not open either. pdf.js draws onto
 * canvases, which works in the sandboxed preview and in /erp alike.
 *
 * It is fetched from the CDN when a PDF is first shown, so a project needs no
 * new package and a page that never shows a PDF never downloads it. Fetched, not
 * imported: each file's SHA-384 is checked against the fingerprint pinned here
 * before it runs, and only then is it run from a same-origin blob — this code
 * also runs on FITT Builder's own origin (/erp), where a changed file on the CDN
 * must not get to execute. The fingerprints are of pdfjs-dist 6.5.438 as npm
 * publishes it (the CDN's bytes were compared with the npm tarball).
 */

export const PDFJS_BASE = "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build/";

export const PDFJS_FILES = {
  lib: { name: "pdf.min.mjs", sha384: "6MTG6VynDVMfHzijur0VKc9BdrA6HaXHZd+pK6iGWh2acDj3CibR0CRwHizMoy1N" },
  worker: { name: "pdf.worker.min.mjs", sha384: "/+r9qqXFj/8aZJ0d2yiuf6sqAR9T1UyN6NdZoI8cMvzccicdUNx62wDS8JsPedce" },
};

/** SHA-384 in base64, as a browser's integrity attribute writes it. */
export async function sha384(bytes: ArrayBuffer): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-384", bytes));
  return btoa(String.fromCharCode(...digest));
}

/** A same-origin blob URL of the file — only when its bytes match the pinned fingerprint. */
export async function trusted(bytes: ArrayBuffer, file: { name: string; sha384: string }): Promise<string> {
  if ((await sha384(bytes)) !== file.sha384) throw new Error(`${file.name} ไม่ตรงกับไฟล์ที่ตรวจไว้`);
  return URL.createObjectURL(new Blob([bytes], { type: "text/javascript" }));
}

async function fetchTrusted(file: { name: string; sha384: string }): Promise<string> {
  const res = await fetch(PDFJS_BASE + file.name);
  if (!res.ok) throw new Error(`โหลด ${file.name} ไม่ได้ (สถานะ ${res.status})`);
  return trusted(await res.arrayBuffer(), file);
}

/** Pages drawn at most — a receipt is a page or two; a long file shows its start. */
export const MAX_PAGES = 10;

/** How large a page is drawn: the box's width at 100%, then the zoom on top. */
export function pageScale(pageWidth: number, boxWidth: number, zoom: number): number {
  return (Math.max(1, boxWidth) / pageWidth) * (zoom / 100);
}

type Viewport = { width: number; height: number };
type PdfPage = {
  getViewport(o: { scale: number; rotation?: number }): Viewport;
  render(o: { canvas: HTMLCanvasElement; viewport: Viewport }): { promise: Promise<void> };
};
type PdfDoc = { numPages: number; getPage(n: number): Promise<PdfPage> };
/** pdf.js 6 closes a document through the task that opened it; the document itself has no destroy(). */
type PdfTask = { promise: Promise<PdfDoc>; destroy(): Promise<void> };
type PdfLib = {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument(src: { data: ArrayBuffer }): PdfTask;
};

let loading: Promise<PdfLib> | null = null;

function loadPdfjs(): Promise<PdfLib> {
  loading ??= Promise.all([fetchTrusted(PDFJS_FILES.lib), fetchTrusted(PDFJS_FILES.worker)])
    .then(async ([libUrl, workerUrl]) => {
      const lib = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ /* @vite-ignore */ libUrl)) as PdfLib;
      lib.GlobalWorkerOptions.workerSrc = workerUrl;
      return lib;
    })
    .catch((e: unknown) => {
      loading = null; // let the next PDF try again
      throw e;
    });
  return loading;
}

/**
 * Opens the PDF at `url` and hands it to `onOpen`; returns what closes it when
 * the page goes away. It closes through the loading task: the 0.137.1 viewer
 * called the document's own destroy(), which pdf.js 6 no longer has, and the
 * page crashed as it closed ("a?.destroy is not a function", on pressing
 * สร้างใบเบิก from the AI reading page).
 */
export function openPdf(load: () => Promise<PdfLib>, url: string, onOpen: (doc: PdfDoc) => void, onFail: () => void): () => void {
  let alive = true;
  let task: PdfTask | null = null;
  (async () => {
    const lib = await load();
    const data = await (await fetch(url)).arrayBuffer();
    if (!alive) return;
    task = lib.getDocument({ data });
    const doc = await task.promise;
    if (alive) onOpen(doc);
  })().catch(() => alive && onFail());
  return () => {
    alive = false;
    void task?.destroy();
  };
}

export function PdfPages({ url, name, zoom, turn }: { url: string; name: string; zoom: number; turn: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    setState("loading");
    return openPdf(loadPdfjs, url, setDoc, () => setState("failed"));
  }, [url]);

  useEffect(() => {
    const host = box.current;
    if (!doc || !host) return;
    let alive = true;
    (async () => {
      const width = host.clientWidth;
      const dpr = window.devicePixelRatio || 1;
      const canvases: HTMLCanvasElement[] = [];
      for (let n = 1; n <= Math.min(doc.numPages, MAX_PAGES); n++) {
        const page = await doc.getPage(n);
        const scale = pageScale(page.getViewport({ scale: 1, rotation: turn }).width, width, zoom);
        const viewport = page.getViewport({ scale: scale * dpr, rotation: turn });
        const canvas = document.createElement("canvas");
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width = `${Math.floor(viewport.width / dpr)}px`;
        canvas.className = "mx-auto mb-3 block max-w-none rounded-lg bg-white shadow-md";
        canvas.setAttribute("aria-label", `${name} หน้า ${n}`);
        await page.render({ canvas, viewport }).promise;
        canvases.push(canvas);
      }
      if (!alive) return;
      host.replaceChildren(...canvases);
      setState("ready");
    })().catch(() => alive && setState("failed"));
    return () => {
      alive = false;
    };
  }, [doc, zoom, turn, name]);

  return (
    <div>
      {state === "loading" && (
        <p className="flex items-center justify-center gap-2 py-10 text-[12.5px] text-slate-500 dark:text-slate-400">
          <Loader2 size={15} className="animate-spin" /> กำลังเปิด PDF…
        </p>
      )}
      {state === "failed" && (
        <div className="mx-auto flex max-w-sm flex-col items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-6 text-center text-[12.5px] text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
          <FileText size={22} className="text-slate-400" />
          แสดงตัวอย่าง PDF นี้ไม่ได้ (ไฟล์อาจเสีย หรือเครื่องต่ออินเทอร์เน็ตไม่ได้)
          <a href={url} target="_blank" rel="noreferrer" className="font-medium text-violet-600 underline dark:text-violet-300">
            เปิดไฟล์ในแท็บใหม่
          </a>
        </div>
      )}
      {doc && doc.numPages > MAX_PAGES && state === "ready" && (
        <p className="mb-2 text-center text-[11.5px] text-slate-500">แสดง {MAX_PAGES} หน้าแรกจาก {doc.numPages} หน้า</p>
      )}
      <div ref={box} />
    </div>
  );
}
