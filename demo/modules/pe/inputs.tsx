import { useEffect, useRef, useState } from "react";
import { Ellipsis } from "lucide-react";
import { FIELD, Overlay } from "../ui";

/**
 * ช่องกรอกและเมนูคำสั่งที่ทั้งระบบ Payroll ใช้ร่วมกัน — ช่องกรอกเต็มความกว้างของคอลัมน์
 * และเมนู ⋯ เปิดเหนือทุกอย่างจึงไม่ถูกขอบตารางตัด
 */

const INPUT = FIELD + " w-full";
const bad = (error?: boolean) => (error ? " border-rose-400 dark:border-rose-500" : "");

export function Txt({ value, onChange, placeholder, error, type = "text" }: { value: string; onChange: (v: string) => void; placeholder?: string; error?: boolean; type?: string }) {
  return <input type={type} className={INPUT + bad(error)} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />;
}

export function Num({ value, onChange, error, step = "any", min }: { value: number; onChange: (v: number) => void; error?: boolean; step?: string; min?: number }) {
  return (
    <input
      type="number"
      step={step}
      min={min}
      className={INPUT + " text-right tabular-nums" + bad(error)}
      value={Number.isFinite(value) ? value : 0}
      onChange={(e) => onChange(Number(e.target.value))}
    />
  );
}

export function Pick({ value, onChange, options, error }: { value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; error?: boolean }) {
  return (
    <select className={INPUT + bad(error)} value={value} onChange={(e) => onChange(e.target.value)}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function Check({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex items-center gap-2 text-[13px] text-slate-700 dark:text-slate-200">
      <input type="checkbox" className="h-4 w-4 accent-violet-600" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  );
}

export type Step = { label: string; run: () => void; danger?: boolean };

export function ActionMenu({ steps, label = "คำสั่ง" }: { steps: Step[]; label?: string }) {
  const [at, setAt] = useState<{ top: number; right: number; up: boolean } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!at) return;
    const close = (e: Event) => {
      const t = e.target as Node;
      if (menu.current?.contains(t) || button.current?.contains(t)) return;
      setAt(null);
    };
    const shut = () => setAt(null);
    document.addEventListener("mousedown", close);
    window.addEventListener("scroll", shut, true);
    window.addEventListener("resize", shut);
    return () => {
      document.removeEventListener("mousedown", close);
      window.removeEventListener("scroll", shut, true);
      window.removeEventListener("resize", shut);
    };
  }, [at]);
  if (!steps.length) return null;
  const toggle = () => {
    if (at) return setAt(null);
    const r = button.current!.getBoundingClientRect();
    const up = window.innerHeight - r.bottom < Math.min(360, steps.length * 36 + 16);
    setAt({ top: up ? r.top - 4 : r.bottom + 4, right: window.innerWidth - r.right, up });
  };
  return (
    <div onClick={(e) => e.stopPropagation()}>
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-expanded={at !== null}
        onClick={toggle}
        className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
      >
        <Ellipsis size={16} />
      </button>
      {at && (
        <Overlay>
          <div
            ref={menu}
            role="menu"
            style={{ position: "fixed", right: at.right, ...(at.up ? { bottom: window.innerHeight - at.top } : { top: at.top }) }}
            className="z-[80] max-h-[360px] min-w-56 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 text-[13px] shadow-xl dark:border-slate-700 dark:bg-slate-900"
          >
            {steps.map((s) => (
              <button
                key={s.label}
                type="button"
                role="menuitem"
                onClick={() => {
                  setAt(null);
                  s.run();
                }}
                className={
                  "block w-full rounded-lg px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800 " +
                  (s.danger ? "text-rose-600 dark:text-rose-400" : "text-slate-700 dark:text-slate-200")
                }
              >
                {s.label}
              </button>
            ))}
          </div>
        </Overlay>
      )}
    </div>
  );
}
