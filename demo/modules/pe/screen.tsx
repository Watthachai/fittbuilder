import { useState } from "react";
import { ArrowRight, Cake, CalendarClock, Plus, UserMinus, UserPlus, Users } from "lucide-react";
import { Button, Card, Donut, Note, PageHead, StatStrip, swatchFor } from "../ui";
import { useData } from "../kit";
import { DEPARTMENTS, EMPLOYEES, MOVEMENTS, TODAY, addDays, employeeOf, fullName, thaiDate } from "./data";
import { EmployeeForm, EmployeeRecord, MoveDialog } from "./people";
import type { MoveAct } from "./people";
import { ImportSection, MovementsSection, OrgSection } from "./org";
import { PeopleSection } from "./people";
import { FormModal } from "../kit";

/**
 * พนักงานและองค์กร — ทะเบียนพนักงานของระบบ Payroll โครงสร้างองค์กร ความเคลื่อนไหว
 * และนำเข้าข้อมูลพนักงาน รอบเงินเดือนและการลาอ่านพนักงานจากที่นี่
 */

const TABS = ["รายชื่อพนักงาน", "โครงสร้างองค์กร", "ความเคลื่อนไหวพนักงาน", "นำเข้าข้อมูลพนักงาน"];

function Overview({ onOpenSection, onNew, onView }: { onOpenSection?: (i: number) => void; onNew: () => void; onView: (code: string) => void }) {
  useData();
  const staff = EMPLOYEES.filter((e) => e.status === "ทำงานอยู่");
  const year = TODAY.slice(0, 4);
  const joined = EMPLOYEES.filter((e) => e.startDate.startsWith(year));
  const left = EMPLOYEES.filter((e) => e.endDate?.startsWith(year));
  const probation = staff.filter((e) => !e.probationPassed).sort((a, b) => a.probationEnd.localeCompare(b.probationEnd));
  const month = TODAY.slice(5, 7);
  const birthdays = staff.filter((e) => e.birthDate.slice(5, 7) === month).sort((a, b) => a.birthDate.slice(8).localeCompare(b.birthDate.slice(8)));
  const recent = [...MOVEMENTS].sort((a, b) => b.date.localeCompare(a.date)).filter((m) => m.date <= TODAY).slice(0, 7);
  const go = (tab: string) => onOpenSection?.(TABS.indexOf(tab));
  return (
    <div className="space-y-4">
      <PageHead
        title="พนักงานและองค์กร"
        meta={`ภาพรวม ณ ${thaiDate(TODAY)} · ${DEPARTMENTS.length} แผนก`}
        right={
          <Button icon={<Plus size={14} />} onClick={onNew}>
            เพิ่มพนักงาน
          </Button>
        }
      />
      <StatStrip
        title="ตัวเลขสำคัญ"
        icon={<Users size={15} />}
        cells={[
          { icon: <Users size={15} />, label: "พนักงานที่ทำงานอยู่", value: String(staff.length), sub: `รายเดือน ${staff.filter((e) => e.payType === "รายเดือน").length} · รายวัน ${staff.filter((e) => e.payType === "รายวัน").length}` },
          { icon: <UserPlus size={15} />, label: `รับเข้าปี ${Number(year) + 543}`, value: String(joined.length), sub: "คน" },
          { icon: <UserMinus size={15} />, label: `ลาออกปี ${Number(year) + 543}`, value: String(left.length), sub: "คน" },
          { icon: <CalendarClock size={15} />, label: "อยู่ระหว่างทดลองงาน", value: String(probation.length), sub: probation[0] ? `ครบคนแรก ${thaiDate(probation[0].probationEnd)}` : "ไม่มี" },
        ]}
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="พนักงานแยกแผนก" subtitle="เฉพาะที่ทำงานอยู่" className="lg:col-span-2">
          <div className="p-4">
            <Donut segments={DEPARTMENTS.map((d) => ({ label: d.name, value: staff.filter((e) => e.department === d.code).length, swatch: swatchFor(d.code) }))} format={(n) => `${n} คน`} center={<span className="text-[12px] text-slate-500">{staff.length} คน</span>} />
          </div>
        </Card>
        <Card title="ครบทดลองงาน" subtitle="บันทึกผ่านทดลองงานจากแฟ้มพนักงาน">
          <div className="space-y-2 p-4">
            {probation.length === 0 && <Note tone="ok">ไม่มีพนักงานทดลองงาน</Note>}
            {probation.map((e) => (
              <button key={e.code} type="button" onClick={() => onView(e.code)} className="flex w-full items-center gap-3 rounded-lg border border-slate-200 px-3 py-2 text-left text-[13px] hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/50">
                <span className="flex-1 truncate">{fullName(e)}</span>
                <span className={"tabular-nums " + (e.probationEnd <= addDays(TODAY, 30) ? "font-semibold text-amber-600" : "text-slate-500")}>{thaiDate(e.probationEnd)}</span>
                <ArrowRight size={14} className="text-slate-400" />
              </button>
            ))}
          </div>
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="ความเคลื่อนไหวล่าสุด" className="lg:col-span-2" action={<Button variant="ghost" onClick={() => go("ความเคลื่อนไหวพนักงาน")}>ดูทั้งหมด</Button>}>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {recent.map((m, i) => (
              <button key={i} type="button" onClick={() => onView(m.employee)} className="flex w-full items-center gap-3 px-4 py-2 text-left text-[13px] hover:bg-slate-50 dark:hover:bg-slate-800/50">
                <span className="w-24 tabular-nums text-slate-500">{thaiDate(m.date)}</span>
                <span className="w-28 font-medium">{m.kind}</span>
                <span className="flex-1 truncate">{fullName(employeeOf(m.employee)!)}</span>
                <span className="truncate text-slate-500">{m.to}</span>
              </button>
            ))}
          </div>
        </Card>
        <Card title="วันเกิดเดือนนี้" subtitle={`${birthdays.length} คน`}>
          <div className="space-y-2 p-4">
            {birthdays.length === 0 && <p className="text-[13px] text-slate-500">ไม่มีวันเกิดเดือนนี้</p>}
            {birthdays.map((e) => (
              <div key={e.code} className="flex items-center gap-3 text-[13px]">
                <Cake size={14} className="text-pink-500" />
                <span className="flex-1">{fullName(e)}</span>
                <span className="tabular-nums text-slate-500">{thaiDate(e.birthDate).slice(0, 5)}</span>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

export default function PeScreen({ section, onOpenSection }: { section?: string; onOpenSection?: (index: number) => void }) {
  useData();
  const tab = section && TABS.includes(section) ? section : undefined;
  const [form, setForm] = useState<{ code?: string } | null>(null);
  const [viewing, setViewing] = useState<string | null>(null);
  const [act, setAct] = useState<MoveAct | null>(null);
  const first = EMPLOYEES[0];
  const doors = (
    <div hidden data-fitt-index>
      <button data-fitt-screen="ภาพรวมพนักงานและองค์กร" />
      <button data-fitt-screen="เพิ่มพนักงาน" data-fitt-modal onClick={() => setForm({})} />
      {first && <button data-fitt-screen="แฟ้มพนักงาน" data-fitt-modal onClick={() => setViewing(first.code)} />}
    </div>
  );
  const dialogs = (
    <>
      {form && (
        <EmployeeForm
          code={form.code}
          onClose={() => setForm(null)}
          onSaved={(c) => {
            setForm(null);
            setViewing(c);
          }}
        />
      )}
      <FormModal open={viewing !== null} size="lg" title={viewing ? `${viewing} ${fullName(employeeOf(viewing)!)}` : ""} onClose={() => setViewing(null)}>
        {viewing && (
          <EmployeeRecord
            code={viewing}
            onEdit={() => {
              setForm({ code: viewing });
              setViewing(null);
            }}
            act={(a) => {
              setViewing(null);
              setAct(a);
            }}
          />
        )}
      </FormModal>
      {act && <MoveDialog act={act} onClose={() => setAct(null)} />}
      {doors}
    </>
  );
  if (!tab) {
    return (
      <>
        <Overview onOpenSection={onOpenSection} onNew={() => setForm({})} onView={setViewing} />
        {dialogs}
      </>
    );
  }
  const meta: Record<string, string> = {
    รายชื่อพนักงาน: "ข้อมูลพนักงาน การจ้างงาน ประกันสังคม ภาษี และบัญชีรับเงินเดือน",
    โครงสร้างองค์กร: "แผนก สายการบังคับบัญชา หัวหน้าแผนก และพนักงานในแต่ละแผนก",
    ความเคลื่อนไหวพนักงาน: "รับเข้า ผ่านทดลองงาน ปรับเงินเดือน เปลี่ยนตำแหน่ง และลาออก ตามวันที่มีผล",
    นำเข้าข้อมูลพนักงาน: "เพิ่มพนักงานหลายคนพร้อมกันจากไฟล์ CSV หรือวางจาก Excel",
  };
  return (
    <div>
      <PageHead title={tab} meta={meta[tab]} />
      {tab === "รายชื่อพนักงาน" && <PeopleSection />}
      {tab === "โครงสร้างองค์กร" && <OrgSection />}
      {tab === "ความเคลื่อนไหวพนักงาน" && <MovementsSection />}
      {tab === "นำเข้าข้อมูลพนักงาน" && <ImportSection />}
      {dialogs}
    </div>
  );
}
