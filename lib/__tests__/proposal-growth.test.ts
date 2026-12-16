import { describe, expect, it } from "vitest";
import { newProposal, parseProposal, type ProposalDoc } from "@/lib/proposal";
import { emptyFacts } from "@/lib/proposal-facts";
import { hardwareStrip, moduleTitle, newGrowth, parseGrowth, prepareLine, scopeIntro } from "@/lib/proposal-growth";

/**
 * Page 3 of the paper, "ระบบเดียว ที่โตไปกับ{ลูกค้า}", as in the owner's v20
 * proposal: what the system starts with, what grows on it, and — for a system
 * installed on the customer's own server — what that hardware buys them.
 * Invented sample: a furniture maker.
 */

const doc = (over: Partial<ProposalDoc> = {}): ProposalDoc => ({
  ...newProposal("ไม้งาม", "2026-12-14"),
  modules: [
    { id: "m2", name: "Module: Production (สั่งผลิตและสต็อกไม้)", parts: [] },
    { id: "m1", name: "Module: Sales (งานขาย)", parts: [] },
  ],
  facts: {
    ...emptyFacts(),
    customerShort: "ไม้งาม",
    rollout: [
      { modules: ["งานขาย"], when: "เดือนแรก", label: "" },
      { modules: ["สั่งผลิตและสต็อกไม้"], when: "", label: "" },
    ],
  },
  ...over,
});

describe("a new page 3", () => {
  it("is titled for the customer", () => {
    const g = newGrowth(doc());
    expect(g.title).toBe("ระบบเดียว ที่โตไปกับไม้งาม ต่อยอด AI ได้โดยไม่ต้องเปลี่ยนโปรแกรมอีก");
    expect(g.subtitle).toBe("ทุกฝ่าย ทุกข้อมูล อยู่ในระบบเดียวกัน");
  });

  it("starts with the modules in rollout order, by their short names", () => {
    expect(newGrowth(doc()).phase).toEqual(["งานขาย", "สั่งผลิตและสต็อกไม้"]);
  });

  it("starts with the modules as listed when there is no rollout", () => {
    const d = doc({ facts: { ...emptyFacts(), customerShort: "ไม้งาม" } });
    expect(newGrowth(d).phase).toEqual(["สั่งผลิตและสต็อกไม้", "งานขาย"]);
  });

  it("carries the company's AI and adjustment offers in the owner's v19 wording, the last AI line in the customer's name", () => {
    const g = newGrowth(doc());
    expect(g.ai).toEqual([
      { text: "รู้ล่วงหน้าว่าวัตถุดิบจะขาด", tag: "AI Forecast" },
      { text: "ถ่ายรูปบิล ระบบกรอกให้เอง", tag: "OCR" },
      { text: "ถามสต็อกได้เหมือนคุยกับคน", tag: "AI Chat" },
      { text: "สร้างอาวุธลับ ที่คู่แข่งของไม้งามยังไม่มี", tag: "" },
    ]);
    expect(g.adjust).toEqual([
      "เมื่อหน้างานเปลี่ยน ระบบสามารถปรับตามได้",
      "ลดขั้นตอนการทำงานให้สั้นลง",
      "เพิ่มรายงานที่ผู้บริหารอยากเห็น",
      "ปรับสิทธิ์การมองเห็นตามตำแหน่ง",
    ]);
  });

  it("has the shared-data line first among new modules, the banner, and no hardware yet", () => {
    const g = newGrowth(doc());
    expect(g.next).toEqual(["ใช้ข้อมูลร่วมกันทุกระบบที่มี ไม่ต้องคีย์ซ้ำ"]);
    expect(g.banner).toBe("นอกจากการขยายโมดูลใหม่ ทุกอย่างรวมในค่าบริการรายเดือน");
    expect(g.start).toBe("");
    expect(g.hardware).toBeNull();
  });
});

describe("a saved page 3", () => {
  it("is absent on a new proposal and on one saved before page 3 existed", () => {
    expect(newProposal("x", "2026-12-14").growth).toBeNull();
    const old = { ...newProposal("x", "2026-12-14") } as Record<string, unknown>;
    delete old.growth;
    expect(parseProposal(old, "2026-12-14")?.growth).toBeNull();
  });

  it("comes back as saved", () => {
    const d = { ...newProposal("x", "2026-12-14"), growth: { ...newGrowth(doc()), hardware: { users: 20, price: 80000 } } };
    expect(parseProposal(JSON.parse(JSON.stringify(d)), "2026-12-14")?.growth).toEqual(d.growth);
  });

  it("is absent when nothing was saved", () => {
    expect(parseGrowth(undefined)).toBeNull();
    expect(parseGrowth("x")).toBeNull();
  });

  it("keeps its fields and drops a hardware block without users or price", () => {
    const g = parseGrowth({ title: "ท", subtitle: "", start: "โอนข้อมูล", phase: ["งานขาย", 3], ai: [{ text: "ก", tag: "OCR" }, "x"], adjust: ["ข"], next: [], banner: "", hardware: { users: 0, price: 80000 } });
    expect(g).toEqual({ title: "ท", subtitle: "", start: "โอนข้อมูล", phase: ["งานขาย"], ai: [{ text: "ก", tag: "OCR" }], adjust: ["ข"], next: [], banner: "", hardware: null });
  });

  it("keeps a hardware block with users and price", () => {
    expect(parseGrowth({ hardware: { users: 20, price: 80000 } })?.hardware).toEqual({ users: 20, price: 80000 });
  });
});

describe("the hardware the customer buys", () => {
  const g = { ...newGrowth(doc()), hardware: { users: 20, price: 80000 } };

  it("is three steps in the customer's name, with the price written out", () => {
    const s = hardwareStrip(g, "ไม้งาม");
    expect(s.title).toBe("ลงทุนฮาร์ดแวร์ของไม้งามเอง ได้อะไรกลับมา");
    // two lines each, broken where the owner's v20 breaks them
    expect(s.steps.map((x) => x.title)).toEqual(["เตรียม Server\nเพียงเครื่องเดียว", "ข้อมูลปลอดภัย\nอยู่บนเครื่องของไม้งาม", "ใช้ AI กี่คน กี่ครั้ง\nก็ไม่มีค่าใช้จ่ายเพิ่ม"]);
    expect(s.steps[0].text).toBe("พร้อมการ์ดจอ เพื่อการใช้งาน 20 คน");
    expect(s.steps[0].strong).toBe("ประมาณ 80,000 บาท");
  });

  it("is what the customer prepares, at the end of the paper", () => {
    expect(prepareLine(g)).toBe(
      "เครื่อง PC ใหม่พร้อมการ์ดจอ 1 เครื่อง สำหรับใช้เป็น Server และ AI Server ของระบบ ราคาประมาณ 80,000 บาท (ไม่รวมในค่าบริการรายเดือน) ทีมเราช่วยแนะนำสเปกก่อนซื้อและติดตั้งระบบให้"
    );
    expect(prepareLine({ ...g, hardware: null })).toBe("");
    expect(prepareLine(null)).toBe("");
  });
});

describe("the scope", () => {
  it("names a module in Thai first, English after", () => {
    expect(moduleTitle("Module: Sales (งานขาย)")).toBe("งานขาย (Sales)");
    expect(moduleTitle("Module: Data Migration")).toBe("Data Migration");
    expect(moduleTitle("งานขาย")).toBe("งานขาย");
  });

  it("opens with the parts it has, in rollout order", () => {
    expect(scopeIntro(["Module: Sales (งานขาย)", "Module: Production (สั่งผลิตและสต็อกไม้)"])).toBe("ขอบเขตงานมี 2 ส่วน ได้แก่ งานขาย และสั่งผลิตและสต็อกไม้ เรียงตามลำดับการเปิดใช้งาน");
    expect(scopeIntro(["งานขาย", "สต็อก", "จัดซื้อ"])).toBe("ขอบเขตงานมี 3 ส่วน ได้แก่ งานขาย สต็อก และจัดซื้อ เรียงตามลำดับการเปิดใช้งาน");
    expect(scopeIntro(["งานขาย"])).toBe("");
  });
});
