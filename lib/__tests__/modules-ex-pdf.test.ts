import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { MAX_PAGES, PDFJS_BASE, pageScale } from "../../demo/modules/ex/pdf-pages";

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
