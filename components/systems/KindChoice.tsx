"use client";

import type { ModuleKind } from "@/lib/systems";

const KINDS: { kind: ModuleKind; label: string }[] = [
  { kind: "B", label: "โมดูล (B)" },
  { kind: "C", label: "Consult (C)" },
];

/**
 * Which kind of module a project joins as: a module of the system (B) or a
 * consult module (C) — the same in every way, numbered on its own and listed
 * after the B modules in the customer's menu.
 */
export default function KindChoice({
  value,
  onChange,
  nextCodes,
}: {
  value: ModuleKind;
  onChange: (kind: ModuleKind) => void;
  /** The code each kind would get, when known. */
  nextCodes?: Record<ModuleKind, string>;
}) {
  return (
    <div role="radiogroup" aria-label="ประเภทโมดูล" className="inline-flex rounded-lg border border-night-edge p-0.5">
      {KINDS.map(({ kind, label }) => (
        <button
          key={kind}
          role="radio"
          aria-checked={value === kind}
          onClick={() => onChange(kind)}
          className={`rounded-md px-3 py-1.5 text-[0.75rem] transition ${value === kind ? "bg-shine font-semibold text-night" : "text-chalk-dim hover:text-chalk"}`}
        >
          {label}
          {nextCodes && <span className="ml-1.5 font-mono opacity-80">{nextCodes[kind]}</span>}
        </button>
      ))}
    </div>
  );
}
