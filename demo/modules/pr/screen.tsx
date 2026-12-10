import { useState } from "react";
import { ArrowRight, Banknote, ClipboardList, Landmark, Plus, Receipt, ShieldCheck, Wallet } from "lucide-react";
import { Badge, Button, Card, ColumnChart, PageHead, StatStrip } from "../ui";
import { money, useData } from "../kit";
import { thaiDate, thaiMonth } from "../pe/data";
import { RUNS, TODAY, runName, runTotals } from "./data";
import { NewRunDialog, RunDesk, RunsSection, SlipSection, statusTone } from "./runs";
import { SsoSection, TaxSection } from "./forms";
import { ItemsSection, ReportsSection, SettingsSection } from "./setup";

/**
 * เงินเดือนและค่าจ้าง — รอบเงินเดือนรายเดือนและรายวัน สลิป ภ.ง.ด.1 50 ทวิ
 * ประกันสังคมและกองทุน รายงาน และตั้งค่า
 */

const TABS = ["รอบเงินเดือน/ค่าจ้าง", "ปรับเพิ่ม/ปรับลด", "สลิปเงินเดือน", "ภ.ง.ด.1 และ 50 ทวิ", "ประกันสังคมและกองทุน", "รายงานเงินเดือน", "ตั้งค่าเงินเดือน"];

const nextMonth = (ym: string, day: number) => {
  const [y, m] = ym.split("-").map(Number);
  return `${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
};

function Overview({ onOpenSection, open, onNew }: { onOpenSection?: (i: number) => void; open: (id: string) => void; onNew: () => void }) {
  useData();
  const months = [...new Set(RUNS.map((r) => r.month))].sort();
  const sumOf = (m: string, f: (t: ReturnType<typeof runTotals>) => number) => RUNS.filter((r) => r.month === m).reduce((n, r) => n + f(runTotals(r.id)), 0);
  const latest = months.at(-1) ?? TODAY.slice(0, 7);
  // แบบที่ต้องยื่นถัดไป: เดือนล่าสุดที่ยังไม่พ้นกำหนดยื่นประกันสังคม (วันที่ 15 ของเดือนถัดไป)
  const filing = [...months].reverse().find((m) => nextMonth(m, 15) >= TODAY);
  const drafts = RUNS.filter((r) => r.status === "ร่าง");
  const approved = RUNS.filter((r) => r.status === "อนุมัติแล้ว");
  const go = (tab: string) => onOpenSection?.(TABS.indexOf(tab));
  const todo = [
    ...drafts.map((r) => ({ label: `ตรวจและอนุมัติ ${runName(r)}`, hint: `${r.lines.length} คน · จ่าย ${thaiDate(r.payDate)}`, run: () => open(r.id) })),
    ...approved.map((r) => ({ label: `บันทึกจ่าย ${runName(r)}`, hint: `จ่ายสุทธิ ${money(runTotals(r.id).net)}`, run: () => open(r.id) })),
    ...(filing
      ? [
          ...(nextMonth(filing, 7) >= TODAY ? [{ label: `ยื่น ภ.ง.ด.1 เดือน${thaiMonth(filing)}`, hint: `ภายใน ${thaiDate(nextMonth(filing, 7))}`, run: () => go("ภ.ง.ด.1 และ 50 ทวิ") }] : []),
          { label: `นำส่งประกันสังคมเดือน${thaiMonth(filing)}`, hint: `ภายใน ${thaiDate(nextMonth(filing, 15))}`, run: () => go("ประกันสังคมและกองทุน") },
        ]
      : []),
  ];
  return (
    <div className="space-y-4">
      <PageHead
        title="เงินเดือนและค่าจ้าง"
        meta={`ภาพรวม ณ ${thaiDate(TODAY)} · ${RUNS.length} รอบ`}
        right={
          <Button icon={<Plus size={14} />} onClick={onNew}>
            สร้างรอบเงินเดือน
          </Button>
        }
      />
      <StatStrip
        title={`เดือน${thaiMonth(latest)}`}
        icon={<Banknote size={15} />}
        cells={[
          { icon: <Wallet size={15} />, label: "จ่ายสุทธิ", value: money(sumOf(latest, (t) => t.net)), sub: `${sumOf(latest, (t) => t.people)} คน` },
          { icon: <Landmark size={15} />, label: "ต้นทุนนายจ้าง", value: money(sumOf(latest, (t) => t.employerCost)), sub: "รวมเงินสมทบ" },
          { icon: <Receipt size={15} />, label: "ภาษีหัก ณ ที่จ่าย", value: money(sumOf(latest, (t) => t.tax)), sub: "ภ.ง.ด.1" },
          { icon: <ShieldCheck size={15} />, label: "ประกันสังคม", value: money(sumOf(latest, (t) => t.sso + t.ssoEmployer)), sub: "ลูกจ้าง + นายจ้าง" },
        ]}
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="ต้นทุนนายจ้างรายเดือน" subtitle="เงินได้รวม + เงินสมทบ ทุกรอบในเดือน" className="lg:col-span-2">
          <ColumnChart data={months.map((m) => ({ label: thaiMonth(m).replace(/ \d+$/, ""), value: sumOf(m, (t) => t.employerCost) }))} format={(n) => money(n)} />
        </Card>
        <Card title="งานที่ต้องทำ" subtitle="กดเพื่อเปิด">
          <div className="space-y-2 p-4">
            {todo.length === 0 && <p className="text-[13px] text-slate-500">ไม่มีงานค้าง</p>}
            {todo.map((t) => (
              <button key={t.label} type="button" onClick={t.run} className="flex w-full items-center gap-3 rounded-lg border border-slate-200 px-3 py-2 text-left text-[13px] hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/50">
                <ClipboardList size={14} className="text-slate-400" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{t.label}</span>
                  <span className="block text-[11.5px] text-slate-500">{t.hint}</span>
                </span>
                <ArrowRight size={14} className="text-slate-400" />
              </button>
            ))}
          </div>
        </Card>
      </div>
      <Card title="รอบล่าสุด" action={<Button variant="ghost" onClick={() => go("รอบเงินเดือน/ค่าจ้าง")}>ดูทั้งหมด</Button>}>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {[...RUNS]
            .sort((a, b) => b.month.localeCompare(a.month) || a.kind.localeCompare(b.kind))
            .slice(0, 6)
            .map((r) => (
              <button key={r.id} type="button" onClick={() => open(r.id)} className="flex w-full items-center gap-3 px-4 py-2 text-left text-[13px] hover:bg-slate-50 dark:hover:bg-slate-800/50">
                <span className="flex-1 font-medium">{runName(r)}</span>
                <span className="w-28 text-slate-500">จ่าย {thaiDate(r.payDate)}</span>
                <span className="w-16 text-right text-slate-500">{r.lines.length} คน</span>
                <span className="w-32 text-right tabular-nums">{money(runTotals(r.id).net)}</span>
                <Badge tone={statusTone(r.status)} dot>
                  {r.status}
                </Badge>
              </button>
            ))}
        </div>
      </Card>
    </div>
  );
}

export default function PrScreen({ section, onOpenSection }: { section?: string; onOpenSection?: (index: number) => void }) {
  useData();
  const tab = section && TABS.includes(section) ? section : undefined;
  const [desk, setDesk] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const draft = RUNS.find((r) => r.status === "ร่าง");
  const dialogs = (
    <>
      {desk && <RunDesk id={desk} onClose={() => setDesk(null)} />}
      {creating && (
        <NewRunDialog
          onClose={() => setCreating(false)}
          onDone={(id) => {
            setCreating(false);
            setDesk(id);
          }}
        />
      )}
      <div hidden data-fitt-index>
        <button data-fitt-screen="ภาพรวมเงินเดือนและค่าจ้าง" />
        <button data-fitt-screen="สร้างรอบเงินเดือน" data-fitt-modal onClick={() => setCreating(true)} />
        {draft && <button data-fitt-screen="รอบเงินเดือน (รายละเอียด)" data-fitt-modal onClick={() => setDesk(draft.id)} />}
      </div>
    </>
  );
  if (!tab) {
    return (
      <>
        <Overview onOpenSection={onOpenSection} open={setDesk} onNew={() => setCreating(true)} />
        {dialogs}
      </>
    );
  }
  const meta: Record<string, string> = {
    "รอบเงินเดือน/ค่าจ้าง": "สร้างรอบ ใส่เงินได้และรายการหักรายคน อนุมัติ บันทึกจ่าย และไฟล์โอนเงิน",
    "ปรับเพิ่ม/ปรับลด": "ผังเงินได้ 26 รายการและรายการหัก 13 รายการ พร้อมการคิดภาษีและประกันสังคม",
    สลิปเงินเดือน: "ใบแจ้งเงินเดือนรายคน พิมพ์หรือบันทึกเป็น PDF",
    "ภ.ง.ด.1 และ 50 ทวิ": "ภาษีหัก ณ ที่จ่ายรายเดือนและหนังสือรับรองรายปีของพนักงาน",
    ประกันสังคมและกองทุน: "เงินสมทบรายเดือน (สปส.1-10) กองทุนสงเคราะห์ลูกจ้าง และค่าจ้างประจำปี (กท.20ก)",
    รายงานเงินเดือน: "สรุปรายเดือน แยกแผนก ทะเบียนเงินเดือน และเงินได้สะสมทั้งปี",
    ตั้งค่าเงินเดือน: "วันจ่าย บัญชีจ่ายเงิน ประกันสังคม และกองทุนสงเคราะห์ลูกจ้าง",
  };
  return (
    <div>
      <PageHead title={tab} meta={meta[tab]} />
      {tab === "รอบเงินเดือน/ค่าจ้าง" && <RunsSection open={setDesk} />}
      {tab === "ปรับเพิ่ม/ปรับลด" && <ItemsSection />}
      {tab === "สลิปเงินเดือน" && <SlipSection />}
      {tab === "ภ.ง.ด.1 และ 50 ทวิ" && <TaxSection />}
      {tab === "ประกันสังคมและกองทุน" && <SsoSection />}
      {tab === "รายงานเงินเดือน" && <ReportsSection />}
      {tab === "ตั้งค่าเงินเดือน" && <SettingsSection />}
      {dialogs}
    </div>
  );
}
