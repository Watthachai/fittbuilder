import { useEffect } from "react";
import { motion } from "motion/react";
import { CheckCheck, MessageCircle, X } from "lucide-react";
import { Overlay } from "../ui";
import { COMPANY } from "../company";
import { SAMPLES } from "./data";
import type { Receipt, SampleId } from "./data";
import { DrawnReceipt, fileSizeText } from "./receipt-view";

/**
 * What the employee sees in LINE when they send a receipt photo to the company
 * account: their photo, and the account's one-line answer. The chat is drawn,
 * not connected — no LINE server is involved — but the answer is the system's
 * real one, from `lineChat`.
 */
export function LineChat({
  sample,
  sent,
  senderName,
  onClose,
}: {
  sample: SampleId;
  sent: { receipt?: Receipt; reply: string };
  senderName: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const { file, reading } = SAMPLES[sample];
  const time = new Date().toTimeString().slice(0, 5);

  return (
    <Overlay>
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label="แชต LINE ของบริษัท"
        onClick={onClose}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px] dark:bg-black/60"
      >
        <motion.div
          onClick={(e) => e.stopPropagation()}
          initial={{ opacity: 0, y: 12, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 380, damping: 32 }}
          className="flex max-h-[85vh] w-full max-w-sm flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900 dark:ring-1 dark:ring-slate-800"
        >
          <div className="flex items-center gap-2.5 bg-[#06c755] px-4 py-3 text-white">
            <span className="grid size-8 place-items-center rounded-full bg-white/20">
              <MessageCircle size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[13.5px] font-semibold">{COMPANY.name}</div>
              <div className="text-[11px] text-white/85">บัญชีทางการ LINE · รับใบเสร็จ</div>
            </div>
            <button onClick={onClose} aria-label="ปิด" className="rounded-lg p-1 text-white/90 hover:bg-white/15">
              <X size={18} />
            </button>
          </div>

          <div className="flex-1 space-y-3 overflow-y-auto bg-[#a9bfdc] px-3 py-4 dark:bg-slate-800">
            <div className="flex items-end justify-end gap-1.5">
              <span className="pb-1 text-right text-[10.5px] leading-tight text-slate-700 dark:text-slate-300">
                อ่านแล้ว
                <br />
                {time}
              </span>
              <div className="max-w-[78%] rounded-2xl rounded-br-md bg-[#06c755] p-1.5 shadow-sm">
                <div className="overflow-hidden rounded-xl bg-white">
                  <div className="pointer-events-none bg-slate-100 p-2" style={{ zoom: 0.62 }}>
                    <DrawnReceipt reading={reading} faded={sample === "faded"} />
                  </div>
                  <div className="truncate px-2.5 py-1.5 text-[11px] text-slate-600">
                    {file.name} · {fileSizeText(file.size)}
                  </div>
                </div>
              </div>
            </div>
            <div className="text-right text-[10.5px] text-slate-700 dark:text-slate-300">{senderName}</div>

            <div className="flex items-end gap-1.5">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-[#06c755] text-white">
                <MessageCircle size={13} />
              </span>
              <div
                className={
                  "max-w-[78%] rounded-2xl rounded-bl-md px-3 py-2 text-[13px] shadow-sm " +
                  (sent.receipt ? "bg-white text-slate-900" : "bg-white text-rose-700")
                }
              >
                {sent.reply}
              </div>
              <span className="flex items-center gap-0.5 pb-1 text-[10.5px] text-slate-700 dark:text-slate-300">
                <CheckCheck size={11} />
                {time}
              </span>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </Overlay>
  );
}
