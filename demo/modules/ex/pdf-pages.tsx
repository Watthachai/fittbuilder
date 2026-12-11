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
 * It is loaded from the CDN when a PDF is first shown, the same way the
 * project's index.html loads Tailwind, so a project needs no new package and
 * the page that never shows a PDF never downloads it. The version is pinned.
 */

export const PDFJS_BASE = "https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build/";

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
type PdfDoc = { numPages: number; getPage(n: number): Promise<PdfPage>; destroy(): Promise<void> };
type PdfLib = {
  GlobalWorkerOptions: { workerSrc: string };
  getDocument(src: { data: ArrayBuffer }): { promise: Promise<PdfDoc> };
};

let loading: Promise<PdfLib> | null = null;

function loadPdfjs(): Promise<PdfLib> {
  loading ??= (import(/* webpackIgnore: true */ /* turbopackIgnore: true */ /* @vite-ignore */ `${PDFJS_BASE}pdf.min.mjs`) as Promise<PdfLib>)
    .then((lib) => {
      // A cross-origin worker is wrapped in a same-origin blob by pdf.js itself.
      lib.GlobalWorkerOptions.workerSrc = `${PDFJS_BASE}pdf.worker.min.mjs`;
      return lib;
    })
    .catch((e: unknown) => {
      loading = null; // let the next PDF try again
      throw e;
    });
  return loading;
}

export function PdfPages({ url, name, zoom, turn }: { url: string; name: string; zoom: number; turn: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    let alive = true;
    let opened: PdfDoc | null = null;
    setState("loading");
    (async () => {
      const lib = await loadPdfjs();
      const data = await (await fetch(url)).arrayBuffer();
      opened = await lib.getDocument({ data }).promise;
      if (!alive) return void opened.destroy();
      setDoc(opened);
    })().catch(() => alive && setState("failed"));
    return () => {
      alive = false;
      void opened?.destroy();
    };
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
