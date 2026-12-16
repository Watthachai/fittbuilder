import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ProposalGrowth from "@/components/studio/ProposalGrowth";
import { newProposal, type ProposalDoc } from "@/lib/proposal";
import { newGrowth } from "@/lib/proposal-growth";

/** Page 3 in the proposal panel. Invented sample. */

const base = { ...newProposal("ไม้งาม", "2026-12-14"), customerName: "บริษัท ไม้งาม จำกัด" };
const editor = (doc: ProposalDoc, readOnly = false) => renderToStaticMarkup(createElement(ProposalGrowth, { doc, edit: () => {}, readOnly }));

describe("page 3 in the panel", () => {
  it("offers to add the page until it exists", () => {
    const html = editor(base);
    expect(html).toContain("เพิ่มหน้านี้");
    expect(html).not.toContain("หัวข้อ");
  });

  it("edits every box once added, and can take the page out", () => {
    const html = editor({ ...base, growth: newGrowth(base) });
    for (const x of ["เอาหน้านี้ออก", "หัวข้อ", "1 วางรากฐาน (รวมในข้อเสนอนี้)", "2 ต่อยอด AI สู่การทำงานจริง", "3 พัฒนาต่อเนื่อง ปรับได้เสมอ", "4 ขยายโมดูลใหม่ (เสนอราคาแยกเมื่อพร้อม)", "แถบสรุปใต้กล่อง", "ติดตั้งบนเครื่องของลูกค้า"]) {
      expect(html).toContain(x);
    }
    expect(html).not.toContain("จำนวนผู้ใช้");
  });

  it("gives the AI line most of the row and its short tag the rest", () => {
    const html = editor({ ...base, growth: newGrowth(base) });
    expect(html).toContain("sm:grid-cols-[2fr_1fr]");
  });

  it("asks for users and price only for the customer's own server", () => {
    const html = editor({ ...base, growth: { ...newGrowth(base), hardware: { users: 20, price: 80000 } } });
    expect(html).toContain("จำนวนผู้ใช้");
    expect(html).toContain('value="80000"');
  });

  it("offers no buttons to someone who may only read", () => {
    const html = editor({ ...base, growth: newGrowth(base) }, true);
    expect(html).not.toContain("เอาหน้านี้ออก");
    expect(editor(base, true)).not.toContain("เพิ่มหน้านี้");
  });
});
