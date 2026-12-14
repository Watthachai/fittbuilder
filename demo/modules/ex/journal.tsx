import { BookOpen } from "lucide-react";
import { bahtOf, journalOf } from "./data";
import type { Claim, JournalEntry, JournalLine } from "./data";

const debitOf = (lines: JournalLine[]) => lines.reduce((sum, l) => sum + l.debitSatang, 0);

function Head() {
  return (
    <thead className="bg-slate-50 text-left text-[11.5px] text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
      <tr>
        <th className="px-3 py-2">บัญชี</th>
        <th className="w-28 px-3 py-2 text-right">เดบิต</th>
        <th className="w-28 px-3 py-2 text-right">เครดิต</th>
      </tr>
    </thead>
  );
}

/** One line of an entry; a credit line sits indented under the debit, as an accountant writes it. */
function Line({ line: l }: { line: JournalLine }) {
  return (
    <tr className="border-t border-slate-100 dark:border-slate-800">
      <td className={"py-2 pr-3 " + (l.creditSatang > 0 ? "pl-9" : "pl-3")}>
        <span className="tabular-nums text-slate-500 dark:text-slate-400">{l.code}</span> {l.name}
        {l.party && <span className="text-slate-500 dark:text-slate-400"> · {l.party}</span>}
      </td>
      <td className="px-3 py-2 text-right tabular-nums">{l.debitSatang > 0 ? bahtOf(l.debitSatang) : ""}</td>
      <td className="px-3 py-2 text-right tabular-nums">{l.creditSatang > 0 ? bahtOf(l.creditSatang) : ""}</td>
    </tr>
  );
}

function Total({ satang }: { satang: number }) {
  return (
    <tfoot className="border-t border-slate-200 font-semibold dark:border-slate-700">
      <tr>
        <td className="px-3 py-2 text-right text-[12px] text-slate-500 dark:text-slate-400">รวม</td>
        <td className="px-3 py-2 text-right tabular-nums">{bahtOf(satang)}</td>
        <td className="px-3 py-2 text-right tabular-nums">{bahtOf(satang)}</td>
      </tr>
    </tfoot>
  );
}

/**
 * The entry an approved claim books, laid out the way an accountant reads one:
 * account, debit, credit, the credit line indented, both columns totalled.
 */
export function JournalCard({ claim }: { claim: Claim }) {
  const entry = journalOf(claim);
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
        <table className="w-full min-w-[30rem] text-[13px] text-slate-900 dark:text-slate-100">
          <Head />
          <tbody>
            {entry.lines.map((l) => (
              <Line key={l.code} line={l} />
            ))}
          </tbody>
          <Total satang={debitOf(entry.lines)} />
        </table>
      </div>
      <p className="mt-1.5 text-[11.5px] text-slate-500 dark:text-slate-400">{entry.memo}</p>
    </div>
  );
}

/**
 * Many entries in one table, as accounting reads its books: each voucher's
 * number, date and memo above its lines, and the debit and credit of them all
 * totalled at the foot.
 */
export function JournalBook({ entries }: { entries: JournalEntry[] }) {
  if (entries.length === 0) {
    return <p className="py-6 text-center text-[13px] text-slate-400">ยังไม่มีใบเบิกที่อนุมัติ</p>;
  }
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
      <table className="w-full min-w-[30rem] text-[13px] text-slate-900 dark:text-slate-100">
        <Head />
        {entries.map((e) => (
          <tbody key={e.voucherNo} className="border-t border-slate-200 dark:border-slate-700">
            <tr>
              <td colSpan={3} className="px-3 pb-1 pt-2.5 text-[12px] text-slate-500 dark:text-slate-400">
                <span className="font-semibold tabular-nums text-slate-800 dark:text-slate-100">{e.voucherNo}</span>
                <span className="tabular-nums"> · {e.date}</span>
                <span className="mt-0.5 block">{e.memo}</span>
              </td>
            </tr>
            {e.lines.map((l) => (
              <Line key={l.code} line={l} />
            ))}
          </tbody>
        ))}
        <Total satang={entries.reduce((sum, e) => sum + debitOf(e.lines), 0)} />
      </table>
    </div>
  );
}
