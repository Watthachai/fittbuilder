import { useState } from "react";
import { ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from "lucide-react";
import { Badge, Button, Note, PageHead } from "../ui";
import {
  ConfirmDialog,
  DataTable,
  Field,
  FormModal,
  notify,
  useData,
} from "../kit";
import type { Column } from "../kit";
import { thaiDate, thaiMonth } from "../pe/data";
import { ActionMenu, Check, Num, Pick, Txt } from "../pe/inputs";
import {
  HOLIDAYS,
  LEAVE_TYPES,
  REQUESTS,
  TODAY,
  WORK_CALENDAR,
  addHoliday,
  isWorkday,
  leaveYearOf,
  removeHoliday,
  saveLeaveType,
  typeOf,
  updateWorkCalendar,
} from "./data";
import type { LeaveType } from "./data";
import { BalancesSection, RequestForm, RequestsSection } from "./requests";

/**
 * การลาและวันหยุด — ใบลา วันลาคงเหลือ ประเภทการลา และปฏิทินวันหยุดของบริษัท
 */

const TABS = ["รายละเอียดการลา", "วันลาคงเหลือ", "ประเภทการลา", "ปฏิทินวันหยุด"];

function TypeForm({ code, onClose }: { code?: string; onClose: () => void }) {
  const was = code ? typeOf(code) : undefined;
  const [t, setT] = useState<Omit<LeaveType, "code">>(
    was
      ? { ...was }
      : {
          name: "",
          daysPerYear: 0,
          paid: true,
          minServiceMonths: 0,
          halfDay: true,
          active: true,
          note: "",
        },
  );
  const [problem, setProblem] = useState("");
  return (
    <FormModal
      open
      title={was ? `แก้ไข${was.name}` : "เพิ่มประเภทการลา"}
      onClose={onClose}
    >
      <div className="space-y-3">
        <Field label="ชื่อประเภท">
          <Txt value={t.name} onChange={(v) => setT({ ...t, name: v })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="สิทธิ์ต่อปี (วัน)" hint="0 = ไม่จำกัด">
            <Num
              value={t.daysPerYear}
              onChange={(v) => setT({ ...t, daysPerYear: v })}
              min={0}
              step="0.5"
            />
          </Field>
          <Field label="ต้องทำงานครบ (เดือน)">
            <Num
              value={t.minServiceMonths}
              onChange={(v) => setT({ ...t, minServiceMonths: v })}
              min={0}
              step="1"
            />
          </Field>
        </div>
        <Check
          checked={t.paid}
          onChange={(v) => setT({ ...t, paid: v })}
          label="ได้รับค่าจ้างระหว่างลา"
        />
        <Check
          checked={t.halfDay}
          onChange={(v) => setT({ ...t, halfDay: v })}
          label="ลาครึ่งวันได้"
        />
        <Check
          checked={t.active}
          onChange={(v) => setT({ ...t, active: v })}
          label="ใช้งาน"
        />
        <Field label="หมายเหตุ">
          <Txt
            value={t.note}
            onChange={(v) => setT({ ...t, note: v })}
            placeholder="เช่น ต้องแนบใบรับรองแพทย์"
          />
        </Field>
        {problem && <Note tone="bad">{problem}</Note>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button
            onClick={() => {
              try {
                const saved = saveLeaveType({ ...t, code });
                notify(`บันทึก${saved.name}แล้ว`);
                onClose();
              } catch (e) {
                setProblem(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
              }
            }}
          >
            บันทึก
          </Button>
        </div>
      </div>
    </FormModal>
  );
}

function TypesSection() {
  useData();
  const [form, setForm] = useState<{ code?: string } | null>(null);
  const year = TODAY.slice(0, 4);
  const columns: Column<LeaveType>[] = [
    {
      key: "code",
      header: "รหัส",
      cell: (t) => (
        <span className="tabular-nums text-slate-500">{t.code}</span>
      ),
    },
    {
      key: "name",
      header: "ประเภทการลา",
      cell: (t) => (
        <div>
          <p className="font-medium">{t.name}</p>
          {t.note && <p className="text-[12px] text-slate-500">{t.note}</p>}
        </div>
      ),
    },
    {
      key: "days",
      header: "สิทธิ์ต่อปี",
      align: "right",
      cell: (t) => (t.daysPerYear ? `${t.daysPerYear} วัน` : "ไม่จำกัด"),
    },
    {
      key: "paid",
      header: "ค่าจ้าง",
      cell: (t) => (
        <Badge tone={t.paid ? "ok" : "warn"}>
          {t.paid ? "ได้รับค่าจ้าง" : "ไม่รับค่าจ้าง"}
        </Badge>
      ),
    },
    {
      key: "service",
      header: "อายุงานขั้นต่ำ",
      cell: (t) => (t.minServiceMonths ? `${t.minServiceMonths} เดือน` : "—"),
    },
    { key: "half", header: "ครึ่งวัน", cell: (t) => (t.halfDay ? "ได้" : "ไม่ได้") },
    {
      key: "used",
      header: `ใช้ปี ${Number(year) + 543}`,
      align: "right",
      cell: (t) => (
        <span className="tabular-nums">
          {REQUESTS.filter(
            (r) =>
              r.type === t.code &&
              r.status === "อนุมัติ" &&
              r.from.startsWith(year),
          ).reduce((n, r) => n + r.days, 0)}{" "}
          วัน
        </span>
      ),
    },
    {
      key: "active",
      header: "สถานะ",
      cell: (t) => (
        <Badge tone={t.active ? "ok" : "idle"} dot>
          {t.active ? "ใช้งาน" : "ปิดใช้งาน"}
        </Badge>
      ),
    },
  ];
  return (
    <div className="space-y-3">
      <div className="flex">
        <Button
          className="ml-auto"
          icon={<Plus size={14} />}
          onClick={() => setForm({})}
        >
          เพิ่มประเภทการลา
        </Button>
      </div>
      <DataTable
        rows={[...LEAVE_TYPES]}
        columns={columns}
        getId={(t) => t.code}
        onOpen={(t) => setForm({ code: t.code })}
        trailing={(t) => (
          <ActionMenu
            steps={[{ label: "แก้ไข", run: () => setForm({ code: t.code }) }]}
          />
        )}
        empty="ยังไม่มีประเภทการลา"
      />
      <Note tone="info">
        สิทธิ์ตามกฎหมายคุ้มครองแรงงาน: ลาป่วยได้รับค่าจ้างไม่เกิน 30 วันทำงานต่อปี
        ลากิจธุระอันจำเป็นไม่น้อยกว่า 3 วัน ลาพักร้อนไม่น้อยกว่า 6 วันเมื่อทำงานครบ 1 ปี ลาคลอด
        98 วัน
      </Note>
      {form && <TypeForm code={form.code} onClose={() => setForm(null)} />}
    </div>
  );
}

const DAYS = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];

const MONTHS = [
  "มกราคม",
  "กุมภาพันธ์",
  "มีนาคม",
  "เมษายน",
  "พฤษภาคม",
  "มิถุนายน",
  "กรกฎาคม",
  "สิงหาคม",
  "กันยายน",
  "ตุลาคม",
  "พฤศจิกายน",
  "ธันวาคม",
];
const WEEK = [
  { day: 1, name: "จันทร์" },
  { day: 2, name: "อังคาร" },
  { day: 3, name: "พุธ" },
  { day: 4, name: "พฤหัสบดี" },
  { day: 5, name: "ศุกร์" },
  { day: 6, name: "เสาร์" },
  { day: 0, name: "อาทิตย์" },
];

/** ตั้งค่าปฏิทินการทำงาน: วันเริ่มรอบการลา และวันทำงานของบริษัท */
function WorkCalendarCard() {
  useData();
  const [f, setF] = useState({ ...WORK_CALENDAR });
  const [problem, setProblem] = useState("");
  const year = leaveYearOf(TODAY);
  return (
    <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
      <p className="text-[13.5px] font-semibold">ตั้งค่าปฏิทินการทำงาน</p>
      <div className="mt-3 grid gap-4 lg:grid-cols-[320px_1fr]">
        <div>
          <p className="text-[12.5px] font-medium text-slate-600">รอบการลา</p>
          <p className="mb-2 text-[12px] text-slate-500">
            วันลาคงเหลือนับใหม่ทุกรอบ รอบปัจจุบัน {thaiDate(year.from)} –{" "}
            {thaiDate(year.to)}
          </p>
          <div className="grid grid-cols-[90px_1fr] gap-2">
            <Pick
              value={String(f.yearStartDay)}
              onChange={(v) => setF({ ...f, yearStartDay: Number(v) })}
              options={Array.from({ length: 31 }, (_, i) => ({
                value: String(i + 1),
                label: `วันที่ ${i + 1}`,
              }))}
            />
            <Pick
              value={String(f.yearStartMonth)}
              onChange={(v) => setF({ ...f, yearStartMonth: Number(v) })}
              options={MONTHS.map((m, i) => ({
                value: String(i + 1),
                label: m,
              }))}
            />
          </div>
        </div>
        <div>
          <p className="text-[12.5px] font-medium text-slate-600">
            วันทำงานของบริษัท
          </p>
          <p className="mb-2 text-[12px] text-slate-500">
            วันที่ไม่ใช่วันทำงานไม่นับเป็นวันลา ยกเว้นประเภทการลาที่นับรวมวันหยุด
          </p>
          <div className="flex flex-wrap gap-2">
            {WEEK.map((w) => {
              const on = f.workdays.includes(w.day);
              return (
                <button
                  key={w.day}
                  type="button"
                  onClick={() =>
                    setF({
                      ...f,
                      workdays: on
                        ? f.workdays.filter((d) => d !== w.day)
                        : [...f.workdays, w.day],
                    })
                  }
                  className={`w-20 rounded-xl border px-2 py-2 text-[12.5px] ${on ? "border-violet-400 bg-violet-50 font-medium text-violet-700 dark:bg-violet-950/40 dark:text-violet-200" : "border-slate-200 text-slate-500 dark:border-slate-700"}`}
                >
                  {on ? "✓ " : ""}
                  {w.name}
                </button>
              );
            })}
          </div>
        </div>
      </div>
      {problem && <Note tone="bad">{problem}</Note>}
      <div className="mt-3 flex justify-end">
        <Button
          onClick={() => {
            try {
              updateWorkCalendar(f);
              setProblem("");
              notify("บันทึกปฏิทินการทำงานแล้ว");
            } catch (e) {
              setProblem(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
            }
          }}
        >
          บันทึก
        </Button>
      </div>
    </div>
  );
}

function CalendarSection() {
  useData();
  const [month, setMonth] = useState(TODAY.slice(0, 7));
  const [adding, setAdding] = useState(false);
  const [date, setDate] = useState(TODAY);
  const [name, setName] = useState("");
  const [removing, setRemoving] = useState<string | null>(null);
  const [problem, setProblem] = useState("");
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const shift = (n: number) => {
    const d = new Date(Date.UTC(y, m - 1 + n, 1));
    setMonth(d.toISOString().slice(0, 7));
  };
  const cells = [
    ...Array(first).fill(null),
    ...Array.from(
      { length: last },
      (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`,
    ),
  ];
  const year = month.slice(0, 4);
  const yearHolidays = HOLIDAYS.filter((h) => h.date.startsWith(year));
  const onLeave = (d: string) =>
    REQUESTS.filter((r) => r.status === "อนุมัติ" && r.from <= d && d <= r.to)
      .length;
  const workdays = Array.from(
    { length: last },
    (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`,
  ).filter(isWorkday).length;
  return (
    <div className="space-y-4">
      <WorkCalendarCard />
      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-700">
          <div className="mb-3 flex items-center gap-2">
            <Button
              variant="ghost"
              icon={<ChevronLeft size={14} />}
              onClick={() => shift(-1)}
            >
              ก่อนหน้า
            </Button>
            <p className="flex-1 text-center text-[15px] font-semibold">
              {thaiMonth(month)}
            </p>
            <Button variant="ghost" onClick={() => shift(1)}>
              ถัดไป <ChevronRight size={14} className="ml-1 inline" />
            </Button>
          </div>
          <div className="grid grid-cols-7 gap-1 text-center text-[12px] text-slate-500">
            {DAYS.map((d) => (
              <div key={d} className="py-1">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {cells.map((d, i) => {
              if (!d) return <div key={i} />;
              const h = HOLIDAYS.find((x) => x.date === d);
              const weekend = !WORK_CALENDAR.workdays.includes(
                new Date(`${d}T00:00:00Z`).getUTCDay(),
              );
              const away = onLeave(d);
              return (
                <div
                  key={d}
                  title={h?.name}
                  className={
                    "min-h-16 rounded-lg border p-1.5 text-left text-[12px] " +
                    (h
                      ? "border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/10"
                      : weekend
                        ? "border-slate-100 bg-slate-50 text-slate-400 dark:border-slate-800 dark:bg-slate-800/40"
                        : "border-slate-200 dark:border-slate-700") +
                    (d === TODAY ? " ring-2 ring-violet-500" : "")
                  }
                >
                  <p className="font-semibold tabular-nums">
                    {Number(d.slice(8))}
                  </p>
                  {h && (
                    <p className="line-clamp-2 text-[10.5px] leading-tight text-rose-600 dark:text-rose-300">
                      {h.name}
                    </p>
                  )}
                  {away > 0 && !h && (
                    <p className="text-[10.5px] text-amber-600">ลา {away} คน</p>
                  )}
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-[12.5px] text-slate-500">
            วันทำงานเดือนนี้ {workdays} วัน (ตามวันทำงานของบริษัท ไม่รวมวันหยุด) · วันหยุดในเดือน{" "}
            {HOLIDAYS.filter((h) => h.date.startsWith(month)).length} วัน
          </p>
        </div>
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-[13px] font-semibold">
              วันหยุดปี {Number(year) + 543} ({yearHolidays.length} วัน)
            </p>
            <Button
              icon={<Plus size={14} />}
              onClick={() => (
                setProblem(""),
                setName(""),
                setDate(`${month}-01`),
                setAdding(true)
              )}
            >
              เพิ่มวันหยุด
            </Button>
          </div>
          <div className="max-h-[520px] divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 text-[13px] dark:divide-slate-800 dark:border-slate-700">
            {yearHolidays.map((h) => (
              <div key={h.date} className="flex items-center gap-3 px-3 py-2">
                <button
                  type="button"
                  className="w-24 text-left tabular-nums text-slate-500 hover:underline"
                  onClick={() => setMonth(h.date.slice(0, 7))}
                >
                  {thaiDate(h.date)}
                </button>
                <span className="flex-1">{h.name}</span>
                <button
                  type="button"
                  aria-label={`ลบ${h.name}`}
                  className="text-slate-400 hover:text-rose-500"
                  onClick={() => setRemoving(h.date)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
          <Note tone="info">
            กฎหมายกำหนดวันหยุดตามประเพณีไม่น้อยกว่า 13 วันต่อปี รวมวันแรงงานแห่งชาติ
          </Note>
        </div>
        {adding && (
          <FormModal open title="เพิ่มวันหยุด" onClose={() => setAdding(false)}>
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <Field label="วันที่">
                  <Txt type="date" value={date} onChange={setDate} />
                </Field>
                <Field label="ชื่อวันหยุด">
                  <Txt
                    value={name}
                    onChange={setName}
                    placeholder="เช่น วันหยุดพิเศษ"
                  />
                </Field>
              </div>
              {problem && <Note tone="bad">{problem}</Note>}
              <div className="flex justify-end gap-2">
                <Button variant="secondary" onClick={() => setAdding(false)}>
                  ยกเลิก
                </Button>
                <Button
                  onClick={() => {
                    try {
                      addHoliday({ date, name });
                      notify(`เพิ่ม${name.trim()} ${thaiDate(date)} แล้ว`);
                      setMonth(date.slice(0, 7));
                      setAdding(false);
                    } catch (e) {
                      setProblem(
                        e instanceof Error ? e.message : "บันทึกไม่สำเร็จ",
                      );
                    }
                  }}
                >
                  เพิ่มวันหยุด
                </Button>
              </div>
            </div>
          </FormModal>
        )}
        {removing && (
          <ConfirmDialog
            open
            title="ลบวันหยุด"
            subject={`${thaiDate(removing)} · ${HOLIDAYS.find((h) => h.date === removing)?.name}`}
            body="วันนี้จะกลับเป็นวันทำงาน ใบลาที่บันทึกแล้วไม่เปลี่ยนจำนวนวัน"
            confirmLabel="ลบวันหยุด"
            onConfirm={() => {
              removeHoliday(removing);
              notify("ลบวันหยุดแล้ว", "warn");
              setRemoving(null);
            }}
            onCancel={() => setRemoving(null)}
          />
        )}
      </div>
    </div>
  );
}

export default function LvScreen({
  section,
}: {
  section?: string;
  onOpenSection?: (index: number) => void;
}) {
  useData();
  const tab = section && TABS.includes(section) ? section : TABS[0];
  const [asking, setAsking] = useState(false);
  const meta: Record<string, string> = {
    รายละเอียดการลา: "ใบลาทั้งหมด อนุมัติ ไม่อนุมัติ หรือยกเลิก นับเฉพาะวันทำงาน",
    วันลาคงเหลือ: "สิทธิ์ ใช้ไป และคงเหลือของแต่ละคนในปีนี้",
    ประเภทการลา: "สิทธิ์ต่อปี ค่าจ้างระหว่างลา อายุงานขั้นต่ำ และการลาครึ่งวัน",
    ปฏิทินวันหยุด: "วันหยุดของบริษัท วันทำงาน และคนที่ลาในแต่ละวัน",
  };
  return (
    <div>
      <PageHead
        title={tab}
        meta={meta[tab]}
        right={
          tab !== "รายละเอียดการลา" ? (
            <Button
              variant="secondary"
              icon={<Pencil size={14} />}
              onClick={() => setAsking(true)}
            >
              บันทึกใบลา
            </Button>
          ) : undefined
        }
      />
      {tab === "รายละเอียดการลา" && <RequestsSection />}
      {tab === "วันลาคงเหลือ" && <BalancesSection />}
      {tab === "ประเภทการลา" && <TypesSection />}
      {tab === "ปฏิทินวันหยุด" && <CalendarSection />}
      {asking && <RequestForm onClose={() => setAsking(false)} />}
      <div hidden data-fitt-index>
        <button
          data-fitt-screen="บันทึกใบลา"
          data-fitt-modal
          onClick={() => setAsking(true)}
        />
      </div>
    </div>
  );
}
