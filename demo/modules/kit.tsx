import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  ChevronDown, ChevronLeft, ChevronRight, ChevronUp, ChevronsUpDown, CircleAlert, CircleCheck, Info, Plus,
  Trash2, TriangleAlert, X,
} from "lucide-react";
import { Button, FIELD, Overlay, SURFACE, Skeleton, enter } from "./ui";
import type { Tone } from "./ui";

/**
 * The working parts of a management screen: the table people live in, the panel
 * that shows one record without losing the list, the confirmation that makes a
 * destructive act deliberate, and the form that does not ask for forty fields
 * at once.
 *
 * They are here rather than inside a module because every module needs the same
 * ones, and a table that sorts differently on the payroll screen than on the
 * personnel screen is a defect nobody files and everybody feels.
 */

const EASE = [0.22, 1, 0.36, 1] as const;

/* ----------------------------------------------------------------- layers */

const layers: number[] = [];
let layerSeq = 0;

/**
 * Whether this overlay is the one the keyboard belongs to.
 *
 * A form opened from a record sits on top of it, and both listen on window.
 * Without this, Escape in the form closed the record behind it as well, and an
 * arrow key pressed in a text field paged the record to the next one.
 */
function useLayer(open: boolean): () => boolean {
  const mine = useRef(0);
  useEffect(() => {
    if (!open) return;
    const id = ++layerSeq;
    mine.current = id;
    layers.push(id);
    return () => {
      const at = layers.indexOf(id);
      if (at >= 0) layers.splice(at, 1);
    };
  }, [open]);
  return () => layers[layers.length - 1] === mine.current;
}

/** The key went to a field — it is text being typed, not a command. */
const typing = (e: KeyboardEvent) =>
  e.target instanceof HTMLElement && e.target.closest("input, textarea, select, [contenteditable='true']") !== null;

export type Column<T> = {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  /** Supplying this makes the column sortable; leaving it off means it is not. */
  sort?: (a: T, b: T) => number;
  align?: "right";
  width?: string;
};

type Density = "comfortable" | "compact";

export function DataTable<T>({
  rows,
  columns,
  getId,
  onOpen,
  selectable,
  bulkActions,
  toolbar,
  empty = "ไม่มีข้อมูลที่ตรงกับเงื่อนไข",
  loading,
  trailing,
}: {
  rows: T[];
  columns: Column<T>[];
  getId: (row: T) => string | number;
  /** Opening a row shows it over the list, so the list stays where it was. */
  onOpen?: (row: T) => void;
  selectable?: boolean;
  bulkActions?: (selected: T[], clear: () => void) => ReactNode;
  toolbar?: ReactNode;
  empty?: string;
  loading?: boolean;
  /** Per-row controls at the far right — favourite, menu — that must not open the row. */
  trailing?: (row: T) => ReactNode;
}) {
  const [sortKey, setSortKey] = useState<string>();
  const [desc, setDesc] = useState(false);
  const [density, setDensity] = useState<Density>("comfortable");
  const [picked, setPicked] = useState<Set<string | number>>(new Set());

  const pad = density === "compact" ? "px-3 py-1.5" : "px-4 py-3";

  const sorted = useMemo(() => {
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sort) return rows;
    const out = [...rows].sort(col.sort);
    return desc ? out.reverse() : out;
  }, [rows, columns, sortKey, desc]);

  // A filter can drop rows that were ticked; keeping them selected would let a
  // bulk action hit records the person can no longer see.
  useEffect(() => {
    const visible = new Set(rows.map(getId));
    setPicked((prev) => {
      const next = new Set([...prev].filter((id) => visible.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [rows, getId]);

  const selected = sorted.filter((r) => picked.has(getId(r)));
  const allOn = sorted.length > 0 && selected.length === sorted.length;

  const toggle = (id: string | number) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  if (loading) return <Skeleton rows={6} cols={Math.min(5, columns.length)} />;

  return (
    <div className="space-y-3">
      {toolbar}

      {/* The contextual bar only exists while something is ticked, so the screen
          is not carrying a row of disabled buttons the rest of the time. */}
      <AnimatePresence initial={false}>
        {selectable && selected.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
            className="flex flex-wrap items-center gap-2 rounded-xl border border-violet-200 bg-violet-50 px-3.5 py-2 dark:border-violet-500/30 dark:bg-violet-500/10"
          >
            <span className="text-[12.5px] font-medium text-violet-800 dark:text-violet-200">
              เลือกไว้ {selected.length} รายการ
            </span>
            <span className="ml-auto flex flex-wrap items-center gap-1.5">
              {bulkActions?.(selected, () => setPicked(new Set()))}
              <button
                onClick={() => setPicked(new Set())}
                className="rounded-lg px-2 py-1 text-[12px] text-violet-700 transition hover:bg-violet-100 dark:text-violet-300 dark:hover:bg-violet-500/20"
              >
                ยกเลิกการเลือก
              </button>
            </span>
          </motion.div>
        )}
      </AnimatePresence>

      <div className={"overflow-hidden " + SURFACE}>
        <div className="max-h-[calc(100dvh-20rem)] overflow-auto">
          <table className="w-full text-[13px]">
            <thead className="sticky top-0 z-10 bg-slate-50/95 text-left text-[11.5px] text-slate-500 backdrop-blur dark:bg-slate-800/95 dark:text-slate-400">
              <tr>
                {selectable && (
                  <th className={pad + " w-10"}>
                    <input
                      type="checkbox"
                      checked={allOn}
                      aria-label="เลือกทั้งหมด"
                      onChange={() => setPicked(allOn ? new Set() : new Set(sorted.map(getId)))}
                      className="size-3.5 rounded accent-violet-600"
                    />
                  </th>
                )}
                {columns.map((c) => (
                  <th
                    key={c.key}
                    style={c.width ? { width: c.width } : undefined}
                    className={pad + " font-medium" + (c.align === "right" ? " text-right" : "")}
                  >
                    {c.sort ? (
                      <button
                        onClick={() => {
                          if (sortKey === c.key) setDesc((d) => !d);
                          else {
                            setSortKey(c.key);
                            setDesc(false);
                          }
                        }}
                        className={
                          "inline-flex items-center gap-1 transition hover:text-slate-900 dark:hover:text-slate-100 " +
                          (sortKey === c.key ? "text-slate-900 dark:text-slate-100" : "")
                        }
                      >
                        {c.header}
                        {sortKey === c.key ? (
                          desc ? <ChevronDown size={13} /> : <ChevronUp size={13} />
                        ) : (
                          <ChevronsUpDown size={13} className="opacity-50" />
                        )}
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                ))}
                {trailing && <th className={pad + " w-24"} />}
                {(toolbar || selectable) && !trailing && (
                  <th className={pad + " w-16 text-right"}>
                    <button
                      onClick={() => setDensity((d) => (d === "compact" ? "comfortable" : "compact"))}
                      title={density === "compact" ? "แถวห่าง อ่านสบาย" : "แถวถี่ เห็นข้อมูลเยอะ"}
                      className="text-[11px] font-normal text-slate-400 hover:text-slate-800 dark:hover:text-slate-100"
                    >
                      {density === "compact" ? "ห่าง" : "ถี่"}
                    </button>
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {sorted.map((r, i) => {
                const id = getId(r);
                const on = picked.has(id);
                return (
                  <motion.tr
                    key={id}
                    initial={enter({ opacity: 0, y: 4 })}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, ease: EASE, delay: Math.min(i, 12) * 0.025 }}
                    tabIndex={onOpen ? 0 : undefined}
                    onClick={onOpen ? () => onOpen(r) : undefined}
                    onKeyDown={
                      onOpen
                        ? (e) => {
                            if (e.key === "Enter") onOpen(r);
                          }
                        : undefined
                    }
                    className={
                      (onOpen ? "cursor-pointer " : "") +
                      "outline-none focus-visible:bg-violet-50 dark:focus-visible:bg-violet-500/10 " +
                      (on ? "bg-violet-50/60 dark:bg-violet-500/10" : "hover:bg-slate-50 dark:hover:bg-slate-800/50")
                    }
                  >
                    {selectable && (
                      <td className={pad} onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={on}
                          aria-label="เลือกแถวนี้"
                          onChange={() => toggle(id)}
                          className="size-3.5 rounded accent-violet-600"
                        />
                      </td>
                    )}
                    {columns.map((c) => (
                      <td
                        key={c.key}
                        className={pad + (c.align === "right" ? " text-right" : "") + " text-slate-600 dark:text-slate-300"}
                      >
                        {c.cell(r)}
                      </td>
                    ))}
                    {trailing && (
                      <td className={pad + " text-right"} onClick={(e) => e.stopPropagation()}>
                        {trailing(r)}
                      </td>
                    )}
                    {(toolbar || selectable) && !trailing && <td className={pad} />}
                  </motion.tr>
                );
              })}
              {sorted.length === 0 && (
                <tr>
                  <td
                    colSpan={columns.length + (selectable ? 1 : 0) + 1}
                    className="px-4 py-14 text-center text-[13px] text-slate-400 dark:text-slate-500"
                  >
                    {empty}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/**
 * One record, large, over the list — with a way to step to the next one.
 *
 * The list stays behind it dimmed, so the filters and scroll position survive.
 * The pager is what makes it a working tool rather than a preview: someone
 * reviewing twenty records reads them in sequence without closing anything.
 */
export function DetailModal({
  open,
  title,
  onClose,
  index,
  total,
  onStep,
  children,
}: {
  open: boolean;
  title: ReactNode;
  onClose: () => void;
  index?: number;
  total?: number;
  onStep?: (delta: 1 | -1) => void;
  children: ReactNode;
}) {
  const isTop = useLayer(open);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (!isTop()) return;
      if (e.key === "Escape") onClose();
      if (typing(e)) return;
      if (onStep && e.key === "ArrowRight") onStep(1);
      if (onStep && e.key === "ArrowLeft") onStep(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, onStep, isTop]);

  return (
    <Overlay>
      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-3 backdrop-blur-[2px] dark:bg-black/65 sm:p-6"
            onClick={onClose}
          >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, y: 16, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.99 }}
              transition={{ type: "spring", stiffness: 360, damping: 34 }}
              className="flex h-[88vh] w-full max-w-7xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900 dark:ring-1 dark:ring-slate-800"
            >
              <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-3 dark:border-slate-800">
                <h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold text-slate-900 dark:text-slate-50">
                  {title}
                </h2>
                {onStep && index !== undefined && total !== undefined && (
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => onStep(-1)}
                      disabled={index <= 0}
                      aria-label="รายการก่อนหน้า"
                      className="grid size-8 place-items-center rounded-full border border-slate-200 text-slate-500 transition hover:bg-slate-50 disabled:opacity-30 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      <ChevronLeft size={15} />
                    </button>
                    <button
                      onClick={() => onStep(1)}
                      disabled={index >= total - 1}
                      aria-label="รายการถัดไป"
                      className="grid size-8 place-items-center rounded-full border border-slate-200 text-slate-500 transition hover:bg-slate-50 disabled:opacity-30 dark:border-slate-700 dark:hover:bg-slate-800"
                    >
                      <ChevronRight size={15} />
                    </button>
                    <span className="ml-1 text-[12.5px] tabular-nums text-slate-500 dark:text-slate-400">
                      <span className="font-semibold text-slate-900 dark:text-slate-50">
                        {String(index + 1).padStart(2, "0")}
                      </span>{" "}
                      จาก {total}
                    </span>
                  </div>
                )}
                <button
                  onClick={onClose}
                  aria-label="ปิด"
                  className="ml-2 grid size-8 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="min-h-0 flex-1">{children}</div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </Overlay>
  );
}

/**
 * A short, self-contained task: create this, edit that.
 *
 * It is centred and only as tall as it needs to be. A drawer was wrong for this —
 * a drawer is full height because it exists to show one row of a list without
 * losing the list, so a six-field form left most of the screen empty with its
 * buttons stranded at the bottom of it.
 */
export function FormModal({
  open,
  title,
  subtitle,
  onClose,
  children,
  size = "md",
}: {
  open: boolean;
  title: ReactNode;
  subtitle?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  /** xl fits a document with a full line table (date, item, qty, unit, price, total) without scrolling. */
  size?: "sm" | "md" | "lg" | "xl";
}) {
  const isTop = useLayer(open);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (isTop() && e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, isTop]);

  const width = size === "xl" ? "max-w-5xl" : size === "lg" ? "max-w-3xl" : size === "sm" ? "max-w-md" : "max-w-xl";

  return (
    <Overlay>
      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-modal="true"
            onClick={onClose}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px] dark:bg-black/65"
          >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, y: 14, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.99 }}
              transition={{ type: "spring", stiffness: 380, damping: 34 }}
              className={
                "flex max-h-[85vh] w-full flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900 dark:ring-1 dark:ring-slate-800 " +
                width
              }
            >
              <div className="flex shrink-0 items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
                <div className="min-w-0">
                  <h2 className="text-[15px] font-semibold text-slate-900 dark:text-slate-50">{title}</h2>
                  {subtitle && (
                    <p className="mt-0.5 text-[12.5px] leading-snug text-slate-500 dark:text-slate-400">{subtitle}</p>
                  )}
                </div>
                <button
                  onClick={onClose}
                  aria-label="ปิด"
                  className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </Overlay>
  );
}

/**
 * Detail beside the list rather than instead of it.
 *
 * The panel slides over, the list stays behind, and Escape puts them back.
 */
export function Drawer({
  open,
  title,
  subtitle,
  onClose,
  children,
  footer,
  width = "max-w-xl",
}: {
  open: boolean;
  title: ReactNode;
  subtitle?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  width?: string;
}) {
  const isTop = useLayer(open);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (isTop() && e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose, isTop]);

  return (
    <Overlay>
      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-50" role="dialog" aria-modal="true">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={onClose}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-[2px] dark:bg-black/60"
            />
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", stiffness: 380, damping: 38 }}
              className={
                "absolute inset-y-0 right-0 flex w-full flex-col bg-white shadow-2xl dark:bg-slate-900 dark:ring-1 dark:ring-slate-800 " +
                width
              }
            >
              <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
                <div className="min-w-0">
                  <h2 className="truncate text-[15px] font-semibold text-slate-900 dark:text-slate-50">{title}</h2>
                  {subtitle && <p className="mt-0.5 truncate text-[12.5px] text-slate-500 dark:text-slate-400">{subtitle}</p>}
                </div>
                <button
                  onClick={onClose}
                  aria-label="ปิดแผงรายละเอียด"
                  className="grid size-8 shrink-0 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X size={16} />
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
              {footer && <div className="border-t border-slate-100 px-5 py-3 dark:border-slate-800">{footer}</div>}
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </Overlay>
  );
}

/**
 * Deliberate destruction.
 *
 * `subject` is the record about to be acted on, shown so nobody confirms the
 * wrong one. `fields` is whatever the act needs recorded — a reason, a message.
 * `confirmWord` makes the person type something first; it is for the acts that
 * cannot be taken back, not for every delete, or people learn to type it
 * without reading.
 */
export function ConfirmDialog({
  open,
  title,
  body,
  subject,
  fields,
  confirmWord,
  confirmLabel = "ยืนยัน",
  onConfirm,
  onCancel,
  disabled,
}: {
  open: boolean;
  title: string;
  body: ReactNode;
  subject?: ReactNode;
  fields?: ReactNode;
  confirmWord?: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
  disabled?: boolean;
}) {
  const [typed, setTyped] = useState("");
  useEffect(() => {
    if (open) setTyped("");
  }, [open]);

  const isTop = useLayer(open);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (isTop() && e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel, isTop]);

  const armed = (!confirmWord || typed.trim() === confirmWord) && !disabled;

  return (
    <Overlay>
      <AnimatePresence>
        {open && (
          <motion.div
            role="alertdialog"
            aria-modal="true"
            onClick={onCancel}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px] dark:bg-black/70"
          >
            <motion.div
              onClick={(e) => e.stopPropagation()}
              initial={{ opacity: 0, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.99 }}
              transition={{ type: "spring", stiffness: 380, damping: 32 }}
              className="w-full max-w-md overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900 dark:ring-1 dark:ring-slate-800"
            >
              {/* The dotted field behind the title is the reference's tell for
                  "stop and read" — texture, not colour, so it survives dark mode. */}
              <div
                className="px-6 pb-4 pt-6 text-center"
                style={{
                  backgroundImage: "radial-gradient(circle, rgb(148 163 184 / 0.25) 1px, transparent 1px)",
                  backgroundSize: "10px 10px",
                }}
              >
                <h2 className="text-[17px] font-semibold text-slate-900 dark:text-slate-50">{title}</h2>
                <div className="mt-1 text-[12.5px] leading-relaxed text-slate-500 dark:text-slate-400">{body}</div>
              </div>

              <div className="space-y-4 px-6 pb-6">
                {subject}
                {fields}

                {confirmWord && (
                  <label className="block">
                    <span className="text-[12px] text-slate-500 dark:text-slate-400">
                      พิมพ์{" "}
                      <span className="font-mono font-semibold text-slate-800 dark:text-slate-100">{confirmWord}</span>{" "}
                      เพื่อยืนยัน
                    </span>
                    <input autoFocus value={typed} onChange={(e) => setTyped(e.target.value)} className={FIELD + " mt-1 w-full"} />
                  </label>
                )}

                <div className="flex justify-between gap-2 pt-1">
                  <Button variant="secondary" onClick={onCancel}>
                    ยกเลิก
                  </Button>
                  <Button variant="primary" onClick={onConfirm} disabled={!armed}>
                    {confirmLabel}
                  </Button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </Overlay>
  );
}

export function Field({
  label,
  error,
  hint,
  children,
}: {
  label: string;
  error?: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="text-[12px] font-medium text-slate-600 dark:text-slate-300">{label}</span>
      <div className="mt-1">{children}</div>
      {/* The message replaces the hint rather than pushing it down, so the form
          does not reflow every time someone is mid-typing. */}
      {error ? (
        <span className="mt-1 block text-[11.5px] text-rose-600 dark:text-rose-400">{error}</span>
      ) : hint ? (
        <span className="mt-1 block text-[11.5px] text-slate-400 dark:text-slate-500">{hint}</span>
      ) : null}
    </label>
  );
}

export type Step = {
  title: string;
  /** Returns the fields that are wrong; an empty object means the step passes. */
  validate?: () => Record<string, string>;
  render: (errors: Record<string, string>) => ReactNode;
};

/**
 * A long form cut into steps.
 *
 * Validation runs when someone tries to leave a step, not when they submit at the
 * end — finding out on the last screen that the first one was wrong is the thing
 * that makes people abandon a form.
 */
export function Wizard({
  steps,
  onDone,
  onCancel,
  doneLabel = "บันทึก",
}: {
  steps: Step[];
  onDone: () => void;
  onCancel: () => void;
  doneLabel?: string;
}) {
  const [at, setAt] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const step = steps[at];
  const last = at === steps.length - 1;
  const topRef = useRef<HTMLDivElement>(null);

  const advance = () => {
    const found = step.validate?.() ?? {};
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    if (last) onDone();
    else {
      setAt((i) => i + 1);
      topRef.current?.scrollIntoView({ block: "nearest" });
    }
  };

  return (
    <div className="flex flex-col">
      <div ref={topRef}>
        <div className="flex items-center gap-1.5">
          {steps.map((s, i) => (
            <div key={s.title} className="flex min-w-0 flex-1 flex-col gap-1.5">
              <span className="h-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                <motion.span
                  initial={false}
                  animate={{ width: i <= at ? "100%" : "0%" }}
                  transition={{ duration: 0.35, ease: EASE }}
                  className="block h-full rounded-full bg-violet-500"
                />
              </span>
              <span
                className={
                  "truncate text-[11px] " +
                  (i === at ? "font-medium text-violet-700 dark:text-violet-300" : "text-slate-400 dark:text-slate-500")
                }
              >
                {i + 1}. {s.title}
              </span>
            </div>
          ))}
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={at}
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -12 }}
          transition={{ duration: 0.2, ease: EASE }}
          className="mt-5 space-y-4"
        >
          {step.render(errors)}
        </motion.div>
      </AnimatePresence>

      {/* Sticky, so a long step keeps its actions reachable without scrolling. */}
      <div className="sticky bottom-0 -mx-5 -mb-5 mt-5 flex items-center justify-between gap-3 border-t border-slate-100 bg-white px-5 py-3 dark:border-slate-800 dark:bg-slate-900">
        <Button variant="secondary" onClick={() => (at === 0 ? onCancel() : setAt((i) => i - 1))}>
          {at === 0 ? "ยกเลิก" : "ย้อนกลับ"}
        </Button>
        <span className="text-[11.5px] text-slate-400 dark:text-slate-500">
          ขั้นที่ {at + 1} จาก {steps.length}
        </span>
        <Button variant="primary" onClick={advance} className="min-w-[8rem]">
          {last ? doneLabel : "ถัดไป"}
        </Button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------- live data */

let dataVersion = 0;
const dataListeners = new Set<() => void>();
const subscribeData = (listener: () => void) => {
  dataListeners.add(listener);
  return () => {
    dataListeners.delete(listener);
  };
};

/**
 * Change the demo's records, then redraw every screen that reads them.
 *
 * The records are the arrays each module's data.ts exports, and every screen
 * and helper reads those arrays directly — the sales list, the billing queue,
 * the receivables another module works out from them. Changing the array in
 * place is what lets a sales order keyed in here turn up there with nothing in
 * between: `commit(() => SALES_ORDERS.push(order))`. Every write goes through
 * this one function, so the change and the redraw can never come apart.
 */
export function commit<T>(change: () => T): T {
  const result = change();
  dataVersion++;
  for (const listener of dataListeners) listener();
  return result;
}

/**
 * Redraw this component whenever a record changes anywhere in the demo.
 *
 * Returns a counter that moves on every commit. A `useMemo` over the records has
 * to list it among its dependencies: the arrays are the same objects before and
 * after a change, so without it the memo keeps the old answer.
 */
export function useData(): number {
  return useSyncExternalStore(subscribeData, () => dataVersion, () => dataVersion);
}

/* --------------------------------------------------------------- feedback */

type Toast = { id: number; message: string; tone: Tone };

let toasts: Toast[] = [];
let toastSeq = 0;
const NO_TOASTS: Toast[] = [];
const toastListeners = new Set<() => void>();
const subscribeToasts = (listener: () => void) => {
  toastListeners.add(listener);
  return () => {
    toastListeners.delete(listener);
  };
};
const emitToasts = () => {
  for (const listener of toastListeners) listener();
};

/** Say that an action happened: "บันทึกใบสั่งขาย SO-2569-0417 แล้ว". Gone after three seconds. */
export function notify(message: string, tone: Tone = "ok") {
  const toast = { id: ++toastSeq, message, tone };
  toasts = [...toasts, toast];
  emitToasts();
  setTimeout(() => {
    toasts = toasts.filter((t) => t.id !== toast.id);
    emitToasts();
  }, 3200);
}

const TOAST_ICON: Record<Tone, ReactNode> = {
  ok: <CircleCheck size={16} className="shrink-0 text-emerald-500" />,
  warn: <TriangleAlert size={16} className="shrink-0 text-amber-500" />,
  bad: <CircleAlert size={16} className="shrink-0 text-rose-500" />,
  idle: <Info size={16} className="shrink-0 text-slate-400" />,
  info: <Info size={16} className="shrink-0 text-sky-500" />,
  accent: <Info size={16} className="shrink-0 text-violet-500" />,
};

/** Where notify() appears. The app frame renders exactly one; screens never do. */
export function Toaster() {
  const list = useSyncExternalStore(subscribeToasts, () => toasts, () => NO_TOASTS);
  return (
    <Overlay>
      <div className="pointer-events-none fixed bottom-5 right-5 z-[70] flex flex-col items-end gap-2">
        <AnimatePresence initial={false}>
          {list.map((t) => (
            <motion.div
              key={t.id}
              layout
              role="status"
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.22, ease: EASE }}
              className="pointer-events-auto flex max-w-sm items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3 text-[13px] text-slate-800 shadow-xl dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {TOAST_ICON[t.tone]}
              {t.message}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Overlay>
  );
}

/* ----------------------------------------------------------------- money */

const round2 = (n: number) => Math.round(n * 100) / 100;

/** "12,345.50" — two places, always, the way an invoice prints money. */
export const money = (n: number) =>
  n.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Subtotal, VAT and grand total, each rounded to the satang the way a tax invoice states them. */
export function totalsOf(lines: { qty: number; price: number }[], vatRate = 0.07) {
  const subtotal = round2(lines.reduce((n, l) => n + l.qty * l.price, 0));
  const vat = round2(subtotal * vatRate);
  return { subtotal, vat, total: round2(subtotal + vat) };
}

const DIGITS = ["", "หนึ่ง", "สอง", "สาม", "สี่", "ห้า", "หก", "เจ็ด", "แปด", "เก้า"];
const PLACES = ["", "สิบ", "ร้อย", "พัน", "หมื่น", "แสน"];

/** Read a whole number the Thai way; `tail` means a higher part was read before it (…ล้านเอ็ด). */
function readThai(n: number, tail = false): string {
  if (n === 0) return "";
  if (n >= 1_000_000) {
    return readThai(Math.floor(n / 1_000_000)) + "ล้าน" + readThai(n % 1_000_000, true);
  }
  const digits = String(n).split("").map(Number);
  let out = "";
  digits.forEach((d, i) => {
    const place = digits.length - i - 1;
    if (d === 0) return;
    if (place === 1 && d === 1) out += "สิบ";
    else if (place === 1 && d === 2) out += "ยี่สิบ";
    else if (place === 0 && d === 1 && (digits.length > 1 || tail)) out += "เอ็ด";
    else out += DIGITS[d] + PLACES[place];
  });
  return out;
}

/**
 * An amount in words, as it is written on a Thai tax invoice or cheque:
 * 469,334 → "สี่แสนหกหมื่นเก้าพันสามร้อยสามสิบสี่บาทถ้วน". Matches Excel's BAHTTEXT.
 */
export function bahtText(amount: number): string {
  const satangTotal = Math.round(Math.abs(amount) * 100);
  const baht = Math.floor(satangTotal / 100);
  const satang = satangTotal % 100;
  if (baht === 0 && satang === 0) return "ศูนย์บาทถ้วน";
  const bahtPart = baht > 0 ? readThai(baht) + "บาท" : "";
  return (amount < 0 ? "ลบ" : "") + bahtPart + (satang > 0 ? readThai(satang) + "สตางค์" : "ถ้วน");
}

/* ------------------------------------------------------------ line items */

export type LineItem = { key: string; code: string; name: string; qty: number; unit: string; price: number };

/** What a line can be picked from. Picking fills the name, unit and list price. */
export type CatalogItem = { code: string; name: string; unit: string; price: number };

let lineSeq = 0;
/** A fresh line, ready to be picked. */
export const newLine = (): LineItem => ({ key: `line-${++lineSeq}`, code: "", name: "", qty: 1, unit: "", price: 0 });

/**
 * The body of every commercial document: what, how many, at what price.
 *
 * Totals and VAT are worked out as the rows change, so the person keying an
 * order sees the figure the customer will see before they save it.
 */
export function LineItems({
  lines,
  onChange,
  catalog,
  vatRate = 0.07,
  totals,
  error,
}: {
  lines: LineItem[];
  onChange: (lines: LineItem[]) => void;
  catalog: CatalogItem[];
  vatRate?: number;
  /**
   * The figures the document will be booked at, when the books round
   * differently from line-by-line satang maths — the same prop DocumentSheet
   * takes, so the form, the printout and the ledger show one number.
   */
  totals?: { subtotal: number; vat: number; total: number };
  /** Shown under the table — "ต้องมีอย่างน้อยหนึ่งรายการ". */
  error?: string;
}) {
  const { subtotal, vat, total } = totals ?? totalsOf(lines, vatRate);
  const update = (key: string, patch: Partial<LineItem>) =>
    onChange(lines.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const pick = (key: string, code: string) => {
    const item = catalog.find((c) => c.code === code);
    update(key, item ? { code, name: item.name, unit: item.unit, price: item.price } : { code: "", name: "" });
  };
  const cell = FIELD + " w-full py-2";

  return (
    <div className={"overflow-hidden " + SURFACE}>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-[13px]">
          <thead>
            <tr className="border-b border-slate-100 bg-slate-50/60 text-left text-[11.5px] font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
              <th className="w-10 px-3 py-2.5">#</th>
              <th className="px-3 py-2.5">รายการ</th>
              <th className="w-24 px-3 py-2.5 text-right">จำนวน</th>
              <th className="w-20 px-3 py-2.5">หน่วย</th>
              <th className="w-32 px-3 py-2.5 text-right">ราคาต่อหน่วย</th>
              <th className="w-32 px-3 py-2.5 text-right">จำนวนเงิน</th>
              <th className="w-10 px-2 py-2.5" />
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={l.key} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                <td className="px-3 py-2 tabular-nums text-slate-400">{i + 1}</td>
                <td className="px-3 py-2">
                  <select value={l.code} onChange={(e) => pick(l.key, e.target.value)} className={cell} aria-label={`รายการที่ ${i + 1}`}>
                    <option value="">เลือกรายการ…</option>
                    {catalog.map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} · {c.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td className="px-3 py-2">
                  <input
                    type="number"
                    min={0}
                    value={l.qty}
                    onChange={(e) => update(l.key, { qty: Math.max(0, Number(e.target.value)) })}
                    className={cell + " text-right tabular-nums"}
                    aria-label={`จำนวนรายการที่ ${i + 1}`}
                  />
                </td>
                <td className="px-3 py-2 text-slate-500 dark:text-slate-400">{l.unit || "—"}</td>
                <td className="px-3 py-2">
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={l.price}
                    onChange={(e) => update(l.key, { price: Math.max(0, Number(e.target.value)) })}
                    className={cell + " text-right tabular-nums"}
                    aria-label={`ราคาต่อหน่วยรายการที่ ${i + 1}`}
                  />
                </td>
                <td className="px-3 py-2 text-right font-medium tabular-nums text-slate-800 dark:text-slate-100">
                  {money(l.qty * l.price)}
                </td>
                <td className="px-2 py-2">
                  <button
                    type="button"
                    onClick={() => onChange(lines.filter((x) => x.key !== l.key))}
                    disabled={lines.length === 1}
                    aria-label={`ลบรายการที่ ${i + 1}`}
                    className="grid size-8 place-items-center rounded-lg text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 dark:hover:bg-rose-500/10"
                  >
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-start justify-between gap-4 border-t border-slate-100 px-3 py-3 dark:border-slate-800">
        <div>
          <Button variant="ghost" icon={<Plus size={14} />} onClick={() => onChange([...lines, newLine()])}>
            เพิ่มรายการ
          </Button>
          {error && <p className="mt-1 px-1 text-[11.5px] text-rose-600 dark:text-rose-400">{error}</p>}
        </div>
        <dl className="min-w-56 space-y-1 text-[13px]">
          <div className="flex justify-between gap-6 text-slate-500 dark:text-slate-400">
            <dt>รวมเป็นเงิน</dt>
            <dd className="tabular-nums">{money(subtotal)}</dd>
          </div>
          <div className="flex justify-between gap-6 text-slate-500 dark:text-slate-400">
            <dt>ภาษีมูลค่าเพิ่ม {Math.round(vatRate * 100)}%</dt>
            <dd className="tabular-nums">{money(vat)}</dd>
          </div>
          <div className="flex justify-between gap-6 border-t border-slate-100 pt-1.5 font-semibold text-slate-900 dark:border-slate-800 dark:text-slate-50">
            <dt>จำนวนเงินรวมทั้งสิ้น</dt>
            <dd className="tabular-nums">{money(total)}</dd>
          </div>
        </dl>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------- documents */

const PRINT_CSS = `.fitt-print-holder { display: none; }
@media print {
  body > *:not(#fitt-print-root) { display: none !important; }
  body > #fitt-print-root { display: block !important; }
  #fitt-print-root .fitt-print { max-width: none !important; margin: 0 !important; padding: 0 !important; box-shadow: none !important; border: 0 !important; break-after: page; }
  #fitt-print-root .fitt-print:last-child { break-after: auto; }
  @page { size: A4; margin: 12mm; }
}`;

/**
 * Print the document on screen — and only it, not the page around it.
 *
 * The sheets in the open window are copied into a holder directly under
 * <body>, and printing shows that holder alone. Printing them where they sit
 * does not work: the window scrolls and clips, so a sheet pinned in place
 * printed its first page and nothing after, and a batch of payslips came out
 * as one. As a body child the copy flows across as many pages as it needs,
 * one sheet per page. It prints light even when the app is dark — it is
 * paper — and the copy is removed once the print dialog closes.
 */
export function printDocument() {
  const windows = document.querySelectorAll('[role="dialog"], [role="alertdialog"]');
  const scope: ParentNode = windows.length > 0 ? windows[windows.length - 1] : document;
  const holder = document.createElement("div");
  // The id the studio's own print sheets use: its stylesheet hides every other
  // child of <body> with a rule that outranks any class, so the copy has to be
  // the element that rule already keeps.
  holder.id = "fitt-print-root";
  holder.className = "fitt-print-holder";
  for (const sheet of scope.querySelectorAll(".fitt-print")) holder.appendChild(sheet.cloneNode(true));
  document.body.appendChild(holder);

  const root = document.documentElement;
  const theme = { dark: root.classList.contains("dark"), light: root.classList.contains("light") };
  root.classList.remove("dark");
  root.classList.add("light");

  const done = () => {
    holder.remove();
    root.classList.toggle("dark", theme.dark);
    root.classList.toggle("light", theme.light);
    window.removeEventListener("afterprint", done);
  };
  window.addEventListener("afterprint", done);
  window.print();
}

/**
 * A sheet of paper: the frame every printable document sits on.
 *
 * DocumentSheet is the priced one — lines, VAT, the amount in words. A journal
 * voucher, a payslip, a count sheet or a letter has none of that, so it builds
 * its own layout inside Paper and prints the same way: printDocument() prints
 * what is inside Paper and nothing around it.
 */
export function Paper({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={
        "fitt-print mx-auto w-full max-w-[794px] rounded-sm bg-white p-8 text-[12.5px] text-slate-800 shadow-sm ring-1 ring-slate-200 sm:p-10 " +
        className
      }
    >
      <style>{PRINT_CSS}</style>
      {children}
    </div>
  );
}

/**
 * A business document as it is printed: a tax invoice, a purchase order, a
 * receipt. Always paper-white, in dark mode too, because it is a picture of the
 * paper the customer receives — and the thing an accountant moving off another
 * program checks first.
 */
export function DocumentSheet({
  title,
  number,
  date,
  dueDate,
  copy = "ต้นฉบับ",
  company,
  party,
  lines,
  vatRate = 0.07,
  totals,
  notes,
  signatures = ["ผู้รับเอกสาร", "ผู้มีอำนาจลงนาม"],
}: {
  /** "ใบกำกับภาษี / ใบแจ้งหนี้", "ใบสั่งซื้อ", "ใบเสร็จรับเงิน". */
  title: string;
  number: string;
  date: string;
  dueDate?: string;
  copy?: "ต้นฉบับ" | "สำเนา";
  company: { name: string; address: string; taxId: string; phone?: string };
  /** The other side: `label` is "ลูกค้า" on a sale and "ผู้ขาย" on a purchase. */
  party: { label: string; name: string; address?: string; taxId?: string };
  lines: { name: string; qty: number; unit?: string; price: number }[];
  /** The rate printed on the VAT line. */
  vatRate?: number;
  /**
   * The figures as they were booked. Pass them whenever the books round
   * differently from line-by-line satang maths, so the paper and the ledger say
   * the same number; left out, they are worked out from the lines.
   */
  totals?: { subtotal: number; vat: number; total: number };
  notes?: ReactNode;
  signatures?: string[];
}) {
  const { subtotal, vat, total } = totals ?? totalsOf(lines, vatRate);
  return (
    <Paper>
      <div className="flex flex-wrap items-start justify-between gap-6 border-b-2 border-slate-800 pb-4">
        <div className="min-w-0">
          <p className="text-[16px] font-bold text-slate-900">{company.name}</p>
          <p className="mt-1 max-w-sm leading-relaxed text-slate-600">{company.address}</p>
          <p className="text-slate-600">เลขประจำตัวผู้เสียภาษี {company.taxId}</p>
          {company.phone && <p className="text-slate-600">โทร {company.phone}</p>}
        </div>
        <div className="text-right">
          <p className="text-[18px] font-bold text-slate-900">{title}</p>
          <p className="mt-0.5 text-[11.5px] text-slate-500">{copy}</p>
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_auto]">
        <div className="rounded-md border border-slate-300 p-3">
          <p className="text-[11px] text-slate-500">{party.label}</p>
          <p className="font-semibold text-slate-900">{party.name}</p>
          {party.address && <p className="leading-relaxed text-slate-600">{party.address}</p>}
          {party.taxId && <p className="text-slate-600">เลขประจำตัวผู้เสียภาษี {party.taxId}</p>}
        </div>
        <dl className="grid min-w-52 grid-cols-[auto_1fr] content-start gap-x-4 gap-y-1 rounded-md border border-slate-300 p-3">
          <dt className="text-slate-500">เลขที่</dt>
          <dd className="text-right font-semibold tabular-nums text-slate-900">{number}</dd>
          <dt className="text-slate-500">วันที่</dt>
          <dd className="text-right tabular-nums">{date}</dd>
          {dueDate && (
            <>
              <dt className="text-slate-500">ครบกำหนด</dt>
              <dd className="text-right tabular-nums">{dueDate}</dd>
            </>
          )}
        </dl>
      </div>

      <table className="mt-4 w-full border-collapse">
        <thead>
          <tr className="bg-slate-100 text-[11.5px] text-slate-600">
            <th className="border border-slate-300 px-2 py-1.5 text-center font-medium">ลำดับ</th>
            <th className="border border-slate-300 px-2 py-1.5 text-left font-medium">รายการ</th>
            <th className="border border-slate-300 px-2 py-1.5 text-right font-medium">จำนวน</th>
            <th className="border border-slate-300 px-2 py-1.5 text-left font-medium">หน่วย</th>
            <th className="border border-slate-300 px-2 py-1.5 text-right font-medium">ราคาต่อหน่วย</th>
            <th className="border border-slate-300 px-2 py-1.5 text-right font-medium">จำนวนเงิน</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l, i) => (
            <tr key={i}>
              <td className="border border-slate-300 px-2 py-1.5 text-center tabular-nums">{i + 1}</td>
              <td className="border border-slate-300 px-2 py-1.5">{l.name}</td>
              <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{l.qty.toLocaleString("th-TH")}</td>
              <td className="border border-slate-300 px-2 py-1.5">{l.unit ?? ""}</td>
              <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{money(l.price)}</td>
              <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">{money(l.qty * l.price)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="rounded-md bg-slate-100 px-3 py-2 font-medium text-slate-800">({bahtText(total)})</p>
          {notes && <div className="mt-2 leading-relaxed text-slate-600">{notes}</div>}
        </div>
        <dl className="grid min-w-60 grid-cols-[1fr_auto] gap-x-6 gap-y-1">
          <dt className="text-slate-600">รวมเป็นเงิน</dt>
          <dd className="text-right tabular-nums">{money(subtotal)}</dd>
          {vatRate > 0 && (
            <>
              <dt className="text-slate-600">ภาษีมูลค่าเพิ่ม {Math.round(vatRate * 100)}%</dt>
              <dd className="text-right tabular-nums">{money(vat)}</dd>
            </>
          )}
          <dt className="border-t border-slate-800 pt-1 font-bold text-slate-900">จำนวนเงินรวมทั้งสิ้น</dt>
          <dd className="border-t border-slate-800 pt-1 text-right font-bold tabular-nums text-slate-900">{money(total)}</dd>
        </dl>
      </div>

      <div className="mt-12 grid gap-8" style={{ gridTemplateColumns: `repeat(${signatures.length}, minmax(0, 1fr))` }}>
        {signatures.map((s) => (
          <div key={s} className="text-center">
            <div className="mx-auto h-10 w-40 border-b border-dotted border-slate-500" />
            <p className="mt-1.5 text-slate-600">{s}</p>
            <p className="text-[11px] text-slate-400">วันที่ ____/____/______</p>
          </div>
        ))}
      </div>
    </Paper>
  );
}

/* ----------------------------------------------------------------- export */

/** Rows as CSV text with a byte-order mark, so Excel opens Thai as Thai and not as noise. */
export function toCsv(header: string[], rows: (string | number)[][]): string {
  const cell = (v: string | number) => {
    const s = String(v);
    return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return "﻿" + [header, ...rows].map((r) => r.map(cell).join(",")).join("\r\n");
}

/** "ส่งออก Excel": the rows on screen, as a file the accountant opens in Excel. */
export function downloadCsv(filename: string, header: string[], rows: (string | number)[][]) {
  const url = URL.createObjectURL(new Blob([toCsv(header, rows)], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
