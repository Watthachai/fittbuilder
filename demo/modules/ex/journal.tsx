import { BookOpen } from "lucide-react";
import { bahtOf, journalOf } from "./data";
import type { Claim } from "./data";

/**
 * The entry an approved claim books, laid out the way an accountant reads one:
 * account, debit, credit, the credit line indented, both columns totalled.
 */
export function JournalCard({ claim }: { claim: Claim }) {
  const entry = journalOf(claim);
  const total = entry.lines.reduce((sum, l) => sum + l.debitSatang, 0);
  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[13px] font-semibold text-slate-800 dark:text-slate-100">
          <BookOpen size={14} className="text-violet-500" />
          การลงบัญชี
        </span>
        <span className="text-[11.5px] tabular-nums text-slate-500 dark:text-slate-400">
          {entry.voucherNo} · {entry.date}
        </span>
      </div>
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-[13px] text-slate-900 dark:text-slate-100">
          <thead className="bg-slate-50 text-left text-[11.5px] text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
            <tr>
              <th className="px-3 py-2">บัญชี</th>
              <th className="w-28 px-3 py-2 text-right">เดบิต</th>
              <th className="w-28 px-3 py-2 text-right">เครดิต</th>
            </tr>
          </thead>
          <tbody>
            {entry.lines.map((l) => (
              <tr key={l.code} className="border-t border-slate-100 dark:border-slate-800">
                <td className={"py-2 pr-3 " + (l.creditSatang > 0 ? "pl-9" : "pl-3")}>
                  <span className="tabular-nums text-slate-500 dark:text-slate-400">{l.code}</span> {l.name}
                  {l.party && <span className="text-slate-500 dark:text-slate-400"> · {l.party}</span>}
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{l.debitSatang > 0 ? bahtOf(l.debitSatang) : ""}</td>
                <td className="px-3 py-2 text-right tabular-nums">{l.creditSatang > 0 ? bahtOf(l.creditSatang) : ""}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t border-slate-200 font-semibold dark:border-slate-700">
            <tr>
              <td className="px-3 py-2 text-right text-[12px] text-slate-500 dark:text-slate-400">รวม</td>
              <td className="px-3 py-2 text-right tabular-nums">{bahtOf(total)}</td>
              <td className="px-3 py-2 text-right tabular-nums">{bahtOf(total)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="mt-1.5 text-[11.5px] text-slate-500 dark:text-slate-400">{entry.memo}</p>
    </div>
  );
}
