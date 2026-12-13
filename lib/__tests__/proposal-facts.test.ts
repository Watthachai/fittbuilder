import { describe, expect, it } from "vitest";
import { newProposal, parseProposal } from "@/lib/proposal";
import {
  answerQuestion,
  applySuggestions,
  confirmFacts,
  editFacts,
  emptyFacts,
  isAnswerPath,
  isConfirmed,
  missingFacts,
  moduleShortName,
  orderedModules,
  rolloutLabel,
  type DealFacts,
  type FactQuestion,
} from "@/lib/proposal-facts";

/**
 * The facts page 1 is written from: what the customer said, what they decide
 * on, which demo case they can press, the rollout. A person confirms them
 * before the writer may use them. Sample: an invented furniture maker.
 */

const complete = (): DealFacts => ({
  ...emptyFacts(),
  meeting: { who: "คุณมานี", date: "2026-12-01" },
  customerShort: "ร้านไม้ดี",
  ourShort: "ทีมเรา",
  heard: ["ตัดไม้ผิดขนาดบ่อย"],
  criteria: ["ใช้ง่าย"],
  currentSystem: "จดในสมุด",
  deadline: "เปิดสาขาใหม่ต้นปี",
  demoReady: ["สั่งตัดโต๊ะ 1 ตัว"],
  whyUs: ["เดโมของร้านพร้อมให้ลอง"],
  rollout: [{ modules: ["งานขาย"], when: "", label: "" }],
  pricingModel: "บริการรายเดือน",
  names: ["คุณมานี"],
  nextStep: { who: ["คุณมานี"], what: "นัดดูเดโม" },
});

describe("a proposal saved before the facts existed", () => {
  it("reads with empty facts and nothing else changed", () => {
    const old = { ...newProposal("ร้านไม้ดี", "2026-12-01") } as Record<string, unknown>;
    delete old.facts;
    const parsed = parseProposal(old, "2026-12-01")!;
    expect(parsed.facts).toEqual(emptyFacts());
    expect({ ...parsed, facts: undefined }).toEqual({ ...newProposal("ร้านไม้ดี", "2026-12-01"), facts: undefined });
  });
});

describe("what is still missing", () => {
  it("lists every required field of an empty set", () => {
    const missing = missingFacts(emptyFacts(), []);
    for (const k of ["meeting", "customerShort", "ourShort", "heard", "criteria", "currentSystem", "deadline", "demoReady", "whyUs", "rollout", "pricingModel", "names", "nextStep", "excluded"]) {
      expect(missing).toContain(k);
    }
    expect(missing).not.toContain("numbers");
  });

  it("is empty once everything required is there", () => {
    expect(missingFacts(complete(), ["งานบัญชี"])).toEqual([]);
  });

  it("does not count a field the person chose to leave out", () => {
    expect(missingFacts({ ...complete(), demoReady: [], declined: ["demoReady"] }, ["งานบัญชี"])).toEqual([]);
  });

  it("counts a field still holding an unreviewed AI draft", () => {
    expect(missingFacts({ ...complete(), drafts: ["criteria"] }, ["งานบัญชี"])).toEqual(["criteria"]);
  });

  it("counts a raised worry with no answer", () => {
    expect(missingFacts({ ...complete(), risks: [{ raised: "ไฟดับบ่อย", answer: "" }] }, ["งานบัญชี"])).toEqual(["risks"]);
  });
});

describe("confirming", () => {
  it("is refused while something is missing", () => {
    expect(() => confirmFacts(emptyFacts(), [], "u1", "2026-12-13T10:00:00Z")).toThrow("ยังขาด");
  });

  it("records who, when, and the next version", () => {
    const done = confirmFacts(complete(), ["งานบัญชี"], "u1", "2026-12-13T10:00:00Z");
    expect(done).toMatchObject({ version: 1, confirmedBy: "u1", confirmedAt: "2026-12-13T10:00:00Z" });
    expect(isConfirmed(done)).toBe(true);
  });

  it("drops when a confirmed field is edited", () => {
    const done = confirmFacts(complete(), ["งานบัญชี"], "u1", "2026-12-13T10:00:00Z");
    const edited = editFacts(done, "criteria", { criteria: ["เร็ว"] });
    expect(edited.criteria).toEqual(["เร็ว"]);
    expect(isConfirmed(edited)).toBe(false);
    expect(edited.version).toBe(1);
  });
});

describe("answering a question", () => {
  const q = (path: string): FactQuestion => ({ id: "q-1", path, question: "?", options: [], multi: false, why: "" });

  it("writes one part of a list item", () => {
    const facts = { ...complete(), risks: [{ raised: "ไฟดับบ่อย", answer: "" }], questions: [q("risks.0.answer")] };
    const answered = answerQuestion(facts, facts.questions[0], "มีสำรองไฟให้");
    expect(answered.risks[0]).toEqual({ raised: "ไฟดับบ่อย", answer: "มีสำรองไฟให้" });
    expect(answered.questions).toEqual([]);
  });

  it("adds chosen options to a list once each", () => {
    const facts = { ...complete(), demoReady: ["เคส A"], questions: [q("demoReady")], drafts: ["demoReady" as const] };
    const answered = answerQuestion(facts, facts.questions[0], ["เคส A", "เคส B"]);
    expect(answered.demoReady).toEqual(["เคส A", "เคส B"]);
    expect(answered.drafts).toEqual([]);
  });
});

describe("suggestions from the AI", () => {
  it("fill only empty fields the person did not decline, and are marked as drafts", () => {
    const facts = { ...emptyFacts(), currentSystem: "Excel", declined: ["numbers" as const] };
    const next = applySuggestions(facts, { deadline: "ก่อนสิ้นปี", currentSystem: "สมุด", numbers: ["4 เดือน"] });
    expect(next.deadline).toBe("ก่อนสิ้นปี");
    expect(next.currentSystem).toBe("Excel");
    expect(next.numbers).toEqual([]);
    expect(next.drafts).toEqual(["deadline"]);
  });
});

describe("the rollout", () => {
  const facts: DealFacts = {
    ...emptyFacts(),
    rollout: [
      { modules: ["ข้อมูลเดิม"], when: "ช่วงต้นปี", label: "" },
      { modules: ["Module: Sales (งานขาย)", "ค่าใช้จ่าย"], when: "", label: "" },
      { modules: ["สต็อก"], when: "", label: "" },
      { modules: ["แอปส่งมอบ"], when: "ปลายปี 2570", label: "" },
    ],
  };

  it("labels each module from its step", () => {
    expect(rolloutLabel(facts, "ข้อมูลเดิม")).toBe("ลำดับแรก ช่วงต้นปี");
    expect(rolloutLabel(facts, "Module: Sales (งานขาย)")).toBe("เปิดใช้งานพร้อมค่าใช้จ่าย");
    expect(rolloutLabel(facts, "ค่าใช้จ่าย")).toBe("เปิดใช้งานพร้อมงานขาย");
    expect(rolloutLabel(facts, "สต็อก")).toBe("ตามหลังงานขายและค่าใช้จ่าย");
    expect(rolloutLabel(facts, "แอปส่งมอบ")).toBe("เปิดใช้งานปลายปี 2570");
    expect(rolloutLabel(facts, "งานบัญชี")).toBe("");
  });

  it("takes a step's own label over the computed one", () => {
    const own = { ...facts, rollout: facts.rollout.map((s, i) => (i === 2 ? { ...s, label: "เดือนที่ 3" } : s)) };
    expect(rolloutLabel(own, "สต็อก")).toBe("เดือนที่ 3");
  });

  it("orders modules by step and leaves the unlisted ones last", () => {
    const mods = [{ name: "งานบัญชี" }, { name: "สต็อก" }, { name: "ข้อมูลเดิม" }, { name: "Module: Sales (งานขาย)" }];
    expect(orderedModules(mods, facts).map((m) => m.name)).toEqual(["ข้อมูลเดิม", "Module: Sales (งานขาย)", "สต็อก", "งานบัญชี"]);
  });

  it("reads a module's short name", () => {
    expect(moduleShortName("Module: Sales Management (งานขาย)")).toBe("งานขาย");
    expect(moduleShortName("งานบัญชี")).toBe("งานบัญชี");
    expect(moduleShortName("Module: Inventory")).toBe("Inventory");
  });
});

describe("a question may only fill a fact", () => {
  const q = (path: string): FactQuestion => ({ id: "q-9", path, question: "?", options: [], multi: false, why: "" });

  it("refuses a path into the confirmation's own fields", () => {
    for (const path of ["declined", "drafts", "version", "confirmedAt", "confirmedBy", "questions", "risks.0.raised.x", "rollout.0.modules", "meeting.where"]) {
      expect(isAnswerPath(path), path).toBe(false);
      expect(() => answerQuestion({ ...emptyFacts(), questions: [q(path)] }, q(path), ["heard"]), path).toThrow("คำถามนี้ตอบไม่ได้");
    }
  });

  it("accepts the paths a question can fill", () => {
    for (const path of ["heard", "deadline", "meeting.date", "nextStep.what", "nextStep.who", "risks.2.answer", "rollout.1.when", "rollout.1.label"]) {
      expect(isAnswerPath(path), path).toBe(true);
    }
  });

  it("drops a stored question whose path cannot be answered", () => {
    const parsed = parseProposal({ ...newProposal("x", "2026-12-01"), facts: { questions: [q("declined"), q("heard")] } }, "2026-12-01")!;
    expect(parsed.facts.questions.map((x) => x.path)).toEqual(["heard"]);
  });
});
