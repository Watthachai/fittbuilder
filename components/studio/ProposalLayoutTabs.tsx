"use client";

import type { ProposalLayout } from "@/lib/proposal";

const LAYOUTS: { key: ProposalLayout; label: string }[] = [
  { key: "new", label: "แบบใหม่" },
  { key: "classic", label: "แบบเดิม" },
];

/**
 * แบบใหม่ / แบบเดิม at the top of the proposal: a team not used to page 1 yet
 * keeps the proposal as it was. Switching hides, never deletes (ProposalDoc.layout).
 */
export default function ProposalLayoutTabs({
  layout,
  onChange,
  readOnly,
}: {
  layout: ProposalLayout;
  onChange: (layout: ProposalLayout) => void;
  readOnly: boolean;
}) {
  return (
    <div data-tour="proposal-layout" className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-night-edge p-2.5">
      <span className="font-display text-[0.78125rem] text-chalk-dim">รูปแบบข้อเสนอ</span>
      <div className="flex rounded-full border border-night-edge p-0.5" role="group" aria-label="รูปแบบข้อเสนอ">
        {LAYOUTS.map(({ key, label }) => (
          <button
            key={key}
            onClick={() => onChange(key)}
            disabled={readOnly}
            aria-pressed={layout === key}
            className={`rounded-full px-3 py-1 font-display text-[0.78125rem] transition disabled:cursor-not-allowed ${
              layout === key ? "bg-chalk text-night" : "text-chalk-dim hover:text-chalk"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="min-w-0 flex-1 text-[0.75rem] leading-relaxed text-chalk-dim">
        {layout === "classic"
          ? "พิมพ์แบบที่ใช้อยู่ก่อนหน้า: สภาพการทำงานในปัจจุบัน ปัญหา → สิ่งที่ระบบทำให้ → ผลที่ได้ และประโยคปิดท้าย สลับกลับเป็นแบบใหม่ได้ตลอด หน้าแรกที่เขียนไว้ไม่หาย"
          : "มีหน้าแรกสรุป 1 หน้าจากข้อมูลที่คุยกับลูกค้า ถ้ายังไม่ชิน เลือก “แบบเดิม” ได้ ข้อความที่เขียนไว้ไม่หาย"}
      </p>
    </div>
  );
}
