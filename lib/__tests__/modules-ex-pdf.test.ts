import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { MAX_PAGES, PDFJS_BASE, PDFJS_FILES, openPdf, pageScale, sha384, trusted } from "../../demo/modules/ex/pdf-pages";

/**
 * A PDF receipt is drawn by pdf.js, not the browser's viewer, which does not load
 * inside a project's preview (case #58: a bare "เปิดไฟล์ PDF" link stood where the
 * receipt should have been).
 */

describe("a PDF receipt", () => {
  it("is drawn to the box's width, then zoomed", () => {
    // a US-letter page is 612 points wide
    expect(pageScale(612, 306, 100)).toBe(0.5);
    expect(pageScale(612, 612, 150)).toBe(1.5);
  });

  it("comes from a pinned pdf.js, and shows at most ten pages", () => {
    expect(PDFJS_BASE).toMatch(/pdfjs-dist@\d+\.\d+\.\d+\/build\/$/);
    expect(MAX_PAGES).toBe(10);
  });

  it("no longer leans on the browser's PDF viewer", () => {
    const view = readFileSync("demo/modules/ex/receipt-view.tsx", "utf8");
    expect(view).not.toContain('type="application/pdf"');
    expect(view).toContain("<PdfPages");
  });
});

describe("the pdf.js it runs", () => {
  const bytes = (t: string) => new TextEncoder().encode(t).buffer as ArrayBuffer;

  it("is fingerprinted with SHA-384 the way a browser's integrity check is", async () => {
    // FIPS 180-2 test vector for "abc"
    expect(await sha384(bytes("abc"))).toBe("ywB1P0WjXou1oD1pmsZQBycsMqsO3tFjGotgWkP/W+2AhgcroefMI1i67KE0yCWn");
  });

  it("is refused when the file does not match its pinned fingerprint", async () => {
    await expect(trusted(bytes("console.log('changed on the CDN')"), PDFJS_FILES.lib)).rejects.toThrow("pdf.min.mjs ไม่ตรงกับไฟล์ที่ตรวจไว้");
    await expect(trusted(bytes("abc"), { name: "test.mjs", sha384: "ywB1P0WjXou1oD1pmsZQBycsMqsO3tFjGotgWkP/W+2AhgcroefMI1i67KE0yCWn" })).resolves.toMatch(/^blob:/);
  });
});

describe("opening and closing a PDF", () => {
  // pdf.js 6.5.438 as it is: the opened document has no destroy(); the task that
  // opened it does. The 0.137.1 viewer called the document's destroy() when its
  // page went away, and the page crashed: "a?.destroy is not a function"
  // (pressing สร้างใบเบิก on the AI reading page, 2026-12-14).
  type FakeDoc = { numPages: number; getPage(n: number): Promise<never> };
  const fakePdfjs = () => {
    let open!: (doc: FakeDoc) => void;
    const opened = new Promise<FakeDoc>((resolve) => (open = resolve));
    let asked!: () => void;
    const askedFor = new Promise<void>((resolve) => (asked = resolve));
    const task = { promise: opened, destroy: vi.fn(async () => {}) };
    const lib = {
      GlobalWorkerOptions: { workerSrc: "" },
      getDocument: vi.fn(() => {
        asked();
        return task;
      }),
    };
    const doc: FakeDoc = { numPages: 1, getPage: async () => Promise.reject(new Error("not drawn in this test")) };
    return { lib, task, doc, open: () => open(doc), askedFor };
  };
  const pdf = "data:application/pdf;base64,JVBERi0=";
  const settle = () => new Promise((r) => setTimeout(r, 0));

  it("closes through the task that opened it, once the page goes away", async () => {
    const f = fakePdfjs();
    const onOpen = vi.fn();
    const onFail = vi.fn();
    const close = openPdf(async () => f.lib, pdf, onOpen, onFail);
    await f.askedFor;
    f.open();
    await settle();
    expect(onOpen).toHaveBeenCalledWith(f.doc);
    expect(() => close()).not.toThrow();
    expect(f.task.destroy).toHaveBeenCalledTimes(1);
    expect(onFail).not.toHaveBeenCalled();
  });

  it("stops a PDF still opening when the page goes away, and never shows it", async () => {
    const f = fakePdfjs();
    const onOpen = vi.fn();
    const close = openPdf(async () => f.lib, pdf, onOpen, vi.fn());
    await f.askedFor;
    close();
    f.open();
    await settle();
    expect(f.task.destroy).toHaveBeenCalledTimes(1);
    expect(onOpen).not.toHaveBeenCalled();
  });
});
