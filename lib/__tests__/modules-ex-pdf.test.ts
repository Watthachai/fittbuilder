import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { MAX_PAGES, PDFJS_BASE, PDFJS_FILES, pageScale, sha384, trusted } from "../../demo/modules/ex/pdf-pages";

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
