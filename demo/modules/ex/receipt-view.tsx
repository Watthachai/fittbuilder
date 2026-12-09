import { useState } from "react";
import { FileText, ReceiptText, RotateCw, TriangleAlert, ZoomIn, ZoomOut } from "lucide-react";
import { REVIEW_LABEL, bahtOf } from "./data";
import type { Receipt, Reading } from "./data";

/**
 * The receipt itself, beside whatever is being checked against it.
 *
 * A file the person brought is shown as it is — the photo, or the PDF in the
 * browser's own viewer — because the whole point of checking a reading is
 * looking at the paper. Seeded and sample receipts have no file, so they are
 * drawn from their reading, faded where the reader could not make them out.
 */

export const fileSizeText = (bytes: number) =>
  bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

const isPdf = (r: Receipt) => r.file.type === "application/pdf";

/** A paper receipt drawn from its reading. */
export function DrawnReceipt({ reading, faded = false }: { reading?: Reading; faded?: boolean }) {
  const blank = (v: string, w: string) =>
    v ? <span>{v}</span> : <span className={"inline-block h-3 rounded bg-slate-300/70 align-middle " + w} aria-label="อ่านไม่ออก" />;
  return (
    <div
      className={
        "mx-auto w-[300px] rounded-sm bg-[#fffdf7] px-6 py-5 font-mono text-[12px] leading-relaxed text-slate-700 shadow-md ring-1 ring-slate-200 " +
        (faded ? "opacity-60 blur-[0.4px] contrast-75" : "")
      }
    >
      <div className="text-center">
        <div className="text-[13px] font-bold text-slate-900">{blank(reading?.merchant ?? "", "w-40")}</div>
        <div className="mt-1 text-[11px] text-slate-500">ใบเสร็จรับเงิน</div>
      </div>
      <div className="mt-3 flex justify-between text-[11px]">
        <span>เลขที่ {blank(reading?.receiptNo ?? "", "w-16")}</span>
        <span>วันที่ {blank(reading?.date ?? "", "w-20")}</span>
      </div>
      <div className="my-2 border-t border-dashed border-slate-300" />
      {(reading?.items ?? []).map((it, i) => (
        <div key={i} className="flex justify-between gap-3">
          <span className="min-w-0 truncate">
            {it.name}
            {it.qty > 1 ? ` ×${it.qty}` : ""}
          </span>
          <span className="tabular-nums">{bahtOf(it.amountSatang)}</span>
        </div>
      ))}
      <div className="my-2 border-t border-dashed border-slate-300" />
      <div className="flex justify-between font-bold text-slate-900">
        <span>รวมทั้งสิ้น</span>
        <span className="tabular-nums">{bahtOf(reading?.totalSatang ?? 0)}</span>
      </div>
      {(reading?.extra ?? []).map((f, i) => (
        <div key={i} className="mt-1 flex justify-between gap-3 text-[11px] text-slate-500">
          <span>{f.label}</span>
          <span className="truncate">{f.value}</span>
        </div>
      ))}
      <div className="mt-3 text-center text-[10px] text-slate-400">*** ขอบคุณที่ใช้บริการ ***</div>
    </div>
  );
}

/** The receipt with zoom and rotate, and what the reading asks the person to check. */
export function ReceiptView({ receipt, highlight = [] }: { receipt: Receipt; highlight?: string[] }) {
  const [zoom, setZoom] = useState(100);
  const [turn, setTurn] = useState(0);
  const pdf = isPdf(receipt) && receipt.file.url !== null;
  const tool = "grid size-8 place-items-center rounded-lg text-slate-500 transition hover:bg-slate-100 disabled:opacity-40 dark:hover:bg-slate-800";

  return (
    <div className="flex h-full min-h-[420px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/60">
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
        <div className="min-w-0 text-[12.5px]">
          <div className="truncate font-medium text-slate-800 dark:text-slate-100">{receipt.file.name}</div>
          <div className="text-[11.5px] text-slate-500 dark:text-slate-400">
            {receipt.channel} · {fileSizeText(receipt.file.size)} · {receipt.file.url ? "ไฟล์จริง" : "ภาพจำลองจากผลอ่าน"}
          </div>
        </div>
        {!pdf && (
          <div className="flex shrink-0 items-center gap-1">
            <button className={tool} title="ซูมออก" onClick={() => setZoom((z) => Math.max(50, z - 25))} disabled={zoom <= 50}>
              <ZoomOut size={15} />
            </button>
            <span className="w-10 text-center text-[11.5px] tabular-nums text-slate-500">{zoom}%</span>
            <button className={tool} title="ซูมเข้า" onClick={() => setZoom((z) => Math.min(250, z + 25))} disabled={zoom >= 250}>
              <ZoomIn size={15} />
            </button>
            <button className={tool} title="หมุน 90 องศา" onClick={() => setTurn((t) => (t + 90) % 360)}>
              <RotateCw size={15} />
            </button>
          </div>
        )}
      </div>

      <div className="relative min-h-0 flex-1 overflow-auto p-4">
        {pdf ? (
          <object data={receipt.file.url ?? undefined} type="application/pdf" className="h-full min-h-[480px] w-full rounded-lg bg-white">
            <a href={receipt.file.url ?? undefined} target="_blank" rel="noreferrer" className="text-sm text-violet-600 underline">
              เปิดไฟล์ PDF
            </a>
          </object>
        ) : (
          <div
            className="origin-top transition-transform duration-200"
            style={{ transform: `scale(${zoom / 100}) rotate(${turn}deg)` }}
          >
            {receipt.file.url ? (
              <img src={receipt.file.url} alt={`ใบเสร็จ ${receipt.file.name}`} className="mx-auto max-w-full rounded-lg shadow-md" />
            ) : (
              <DrawnReceipt reading={receipt.reading} faded={(receipt.reading?.needsReview ?? []).includes("merchant")} />
            )}
          </div>
        )}
      </div>

      {highlight.length > 0 && (
        <div className="flex items-center gap-2 border-t border-amber-200 bg-amber-50 px-3 py-2 text-[12.5px] text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
          <TriangleAlert size={14} className="shrink-0" />
          ผลอ่านมี {highlight.length} จุดที่ควรตรวจทาน: {highlight.map((h) => REVIEW_LABEL[h] ?? h).join(", ")}
        </div>
      )}
    </div>
  );
}

/** A small picture of the receipt for lists. */
export function ReceiptThumb({ receipt }: { receipt: Receipt }) {
  const box = "grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800";
  if (receipt.file.url && receipt.file.type.startsWith("image/")) {
    return (
      <span className={box}>
        <img src={receipt.file.url} alt="" className="size-full object-cover" />
      </span>
    );
  }
  return (
    <span className={box + " text-slate-400"}>
      {receipt.file.type === "application/pdf" ? <FileText size={20} /> : <ReceiptText size={20} />}
    </span>
  );
}
