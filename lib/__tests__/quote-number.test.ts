import { describe, expect, it } from "vitest";
import { newDoc, parseDoc, presetEqual, type QuoteDoc } from "@/lib/quote";
import {
  baseNo,
  nextRev,
  numberAtExport,
  numberLine,
  quoteTitle,
  restoredQuote,
  revisionNote,
  switchKind,
} from "@/lib/quote-number";
import { approvalState, type ApprovalRow } from "@/lib/doc-approval";

/**
 * Cases #53 and #55: one deal drafted yearly, special yearly and monthly, each
 * kept as an edition and re-issued after approval. The reporter typed
 * "SQP-0002-Rev.1" and named editions "V.1-รายปี" by hand; the document now
 * carries its kind, its title suffix, its name and its revisions itself.
 */
const doc = (over: Partial<QuoteDoc> = {}): QuoteDoc => ({ ...newDoc([], "Mabuchi", "2026-12-01"), ...over });

describe("the quotation's title and number line", () => {
  it("prints the title alone, or with its suffix after a dash", () => {
    expect(quoteTitle(doc())).toBe("ใบเสนอราคา");
    expect(quoteTitle(doc({ titleSuffix: "  รายปีราคาพิเศษ " }))).toBe("ใบเสนอราคา - รายปีราคาพิเศษ");
  });

  it("prints the edition's name in brackets after the number", () => {
    expect(numberLine(doc({ quoteNo: "SQP-0002", editionLabel: "Annual – ปีแรก 770,000 บาท" }))).toBe(
      "SQP-0002 (Annual – ปีแรก 770,000 บาท)"
    );
    expect(numberLine(doc({ quoteNo: "SQP-0002", editionLabel: " " }))).toBe("SQP-0002");
    expect(numberLine(doc({ quoteNo: "", editionLabel: "" }))).toBe("—");
  });
});

describe("revisions of a number", () => {
  it("counts -Rev.1, -Rev.2 on the first number, from a hand-typed revision too", () => {
    expect(nextRev("SQP-0002")).toBe("SQP-0002-Rev.1");
    expect(nextRev("SQP-0002-Rev.1")).toBe("SQP-0002-Rev.2");
    expect(nextRev("SQP12605-0010-Rev.9")).toBe("SQP12605-0010-Rev.10");
  });

  it("reads the first number back from any revision", () => {
    expect(baseNo("SQP-0002-Rev.3")).toBe("SQP-0002");
    expect(baseNo("SQP-0002")).toBe("SQP-0002");
  });

  it("notes a revision by the first number, and says nothing on an original", () => {
    expect(revisionNote(doc({ quoteNo: "SQP-0002-Rev.2" }))).toBe(
      "ใบเสนอราคาฉบับนี้เป็นฉบับแก้ไข และใช้แทนใบเสนอราคาเลขที่ SQP-0002 ฉบับเดิม"
    );
    expect(revisionNote(doc({ quoteNo: "SQP-0002" }))).toBeNull();
  });
});

describe("the number a quotation is exported under", () => {
  it("asks for a number when none was issued", () => {
    expect(numberAtExport(doc({ quoteNo: "Q-20261201" }), "r1")).toBe("issue");
    expect(numberAtExport(doc({ quoteNo: "" }), "r1")).toBe("issue");
  });

  it("keeps the number when printed again under the same approval", () => {
    expect(numberAtExport(doc({ quoteNo: "SQP-0002", numberedBy: "r1" }), "r1")).toEqual({
      quoteNo: "SQP-0002",
      numberedBy: "r1",
    });
  });

  it("revises the number once the quotation was approved again", () => {
    expect(numberAtExport(doc({ quoteNo: "SQP-0002", numberedBy: "r1" }), "r2")).toEqual({
      quoteNo: "SQP-0002-Rev.1",
      numberedBy: "r2",
    });
  });

  it("takes the approval in force for a number printed before revisions were counted", () => {
    expect(numberAtExport(doc({ quoteNo: "SQP-0002-Rev.1", numberedBy: null }), "r5")).toEqual({
      quoteNo: "SQP-0002-Rev.1",
      numberedBy: "r5",
    });
  });
});

describe("switching between a yearly and a monthly quotation", () => {
  const yearly = doc({ quoteNo: "SQP-0002", numberedBy: "r1" });

  it("puts the yearly number aside and starts monthly unnumbered, on twelve instalments without shares", () => {
    const monthly = switchKind(yearly, "monthly");
    expect(monthly.kind).toBe("monthly");
    expect(monthly.quoteNo).toBe("");
    expect(monthly.numberedBy).toBeNull();
    expect(monthly.paymentPreset).toBe("equal");
    expect(monthly.payment).toHaveLength(12);
    expect(monthly.showPercent).toBe(false);
  });

  it("brings each kind's number and schedule back", () => {
    const monthly = { ...switchKind(yearly, "monthly"), quoteNo: "SQP-0003", numberedBy: "r2" };
    const back = switchKind(monthly, "yearly");
    expect(back.quoteNo).toBe("SQP-0002");
    expect(back.numberedBy).toBe("r1");
    expect(back.paymentPreset).toBe("uat");
    expect(back.payment).toEqual(yearly.payment);
    expect(back.showPercent).toBe(true);
    const again = switchKind(back, "monthly");
    expect(again.quoteNo).toBe("SQP-0003");
    expect(again.numberedBy).toBe("r2");
    expect(again.showPercent).toBe(false);
  });

  it("leaves a schedule already on the kind's preset as the sender made it", () => {
    const sixMonths = doc({ paymentPreset: "equal", payment: presetEqual(6), showPercent: true });
    const monthly = switchKind(sixMonths, "monthly");
    expect(monthly.payment).toHaveLength(6);
    expect(monthly.showPercent).toBe(true);
  });

  it("changes nothing when the kind is already in use", () => {
    expect(switchKind(yearly, "yearly")).toBe(yearly);
  });
});

describe("going back to an edition", () => {
  const yearly = doc({ quoteNo: "SQP-0002", numberedBy: "r1" });
  const monthly = { ...switchKind(yearly, "monthly"), quoteNo: "SQP-0003", numberedBy: "r2" };

  it("puts a monthly edition under the monthly number while the document is yearly", () => {
    const kept = { ...monthly, editionLabel: "Monthly – 40,000 บาท/เดือน" };
    const live = switchKind(monthly, "yearly");
    const restored = restoredQuote(kept, live);
    expect(restored.kind).toBe("monthly");
    expect(restored.quoteNo).toBe("SQP-0003");
    expect(restored.numberedBy).toBe("r2");
    expect(restored.editionLabel).toBe("Monthly – 40,000 บาท/เดือน");
    expect(restored.payment).toEqual(kept.payment);
    expect(restored.numberSaved.yearly).toEqual({ quoteNo: "SQP-0002", numberedBy: "r1" });
  });

  it("keeps the open document's number for an edition of the same kind", () => {
    const live = doc({ quoteNo: "SQP-0002-Rev.1", numberedBy: "r3" });
    const kept = doc({ quoteNo: "Q-20261130", numberedBy: null, subject: "ราคาก่อนต่อรอง" });
    const restored = restoredQuote(kept, live);
    expect(restored.quoteNo).toBe("SQP-0002-Rev.1");
    expect(restored.numberedBy).toBe("r3");
    expect(restored.subject).toBe("ราคาก่อนต่อรอง");
  });
});

describe("a quotation saved before kinds and revisions", () => {
  const read = (d: unknown) => parseDoc(d, "2026-12-01");
  const old = () => {
    const o = JSON.parse(JSON.stringify(doc({ quoteNo: "SQP-0002" }))) as Record<string, unknown>;
    for (const k of ["kind", "titleSuffix", "editionLabel", "numberedBy", "numberSaved"]) delete o[k];
    return o;
  };
  const approvedOn = (snapshot: unknown): ApprovalRow => ({
    id: "r1",
    approverId: "a",
    requestedBy: "s",
    requestedAt: "2026-11-30T10:00:00Z",
    status: "approved",
    snapshot,
    decidedBy: "a",
    decidedAt: "2026-11-30T11:00:00Z",
    comment: null,
    reviewerId: null,
    stage: "approve",
    reviewedAt: null,
    reviewNote: null,
  });

  it("reads as yearly with no suffix, no name, and no number put aside", () => {
    const d = read(old())!;
    expect(d.kind).toBe("yearly");
    expect(d.titleSuffix).toBe("");
    expect(d.editionLabel).toBe("");
    expect(d.numberedBy).toBeNull();
    expect(d.numberSaved).toEqual({});
  });

  it("stays approved, and numbering it does not undo the approval", () => {
    const live = { ...read(old())!, quoteNo: "SQP-0002-Rev.1", numberedBy: "r1", numberSaved: { monthly: { quoteNo: "SQP-0003", numberedBy: null } } };
    expect(approvalState([approvedOn(old())], read(old())!, read).kind).toBe("approved");
    expect(approvalState([approvedOn(old())], live, read).kind).toBe("approved");
  });

  it("is changed once its kind, suffix or name is", () => {
    const base = read(old())!;
    for (const edit of [{ kind: "monthly" as const }, { titleSuffix: "รายเดือน" }, { editionLabel: "พิเศษ" }]) {
      expect(approvalState([approvedOn(old())], { ...base, ...edit }, read).kind).toBe("changed");
    }
  });
});
