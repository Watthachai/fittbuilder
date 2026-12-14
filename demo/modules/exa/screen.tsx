import { useState } from "react";
import { ArrowRight, BadgeCheck, CircleCheck, Clock, FileSpreadsheet, Hourglass, Inbox, Mail, UserCheck, Wallet } from "lucide-react";
import { Badge, Button, Card, ColumnChart, Donut, FIELD, Note, PageHead, Reveal, Search, Segmented, StatStrip, swatchFor } from "../ui";
import { ConfirmDialog, DataTable, FormModal, downloadCsv, notify, useData } from "../kit";
import type { Column } from "../kit";
import { TODAY } from "../company";
import { EMPLOYEES, employeeOf } from "../pa/data";
import { APPROVER_ID, CATEGORIES, CLAIMS, approveClaim, assignReceipt, bahtOf, journalOf } from "../ex/data";
import type { AuditAction, AuditEntry, Claim, ClaimDraft, Receipt } from "../ex/data";
import { ClaimForm } from "../ex/claim-form";
import { JournalBook } from "../ex/journal";
import { ReceiptThumb, ReceiptView } from "../ex/receipt-view";
import { approvedBy, auditRows, journalBook, queue, unassigned, waitingDays } from "./data";

/**
 * ตรวจและอนุมัติค่าใช้จ่าย — accounting's side of expense claims.
 *
 * One step: a sent claim is read against its receipt, read-only, and approved.
 * Accounting also gives an owner to receipts e-mailed by senders nobody knows,
 * keeps the trail, and sees where the money went.
 */

const TABS = ["คิวรออนุมัติ", "ใบเสร็จรอมอบหมาย", "ประวัติการทำรายการ", "สรุปค่าใช้จ่าย"];

const ACTION_TONE: Record<AuditAction, "idle" | "info" | "accent" | "ok"> = { สร้าง: "idle", แก้ไข: "info", ส่ง: "accent", อนุมัติ: "ok" };
const ACTIONS = ["ทั้งหมด", "สร้าง", "แก้ไข", "ส่ง", "อนุมัติ"];

const toDraft = (c: Claim): ClaimDraft => ({
  no: c.no,
  employeeId: c.employeeId,
  date: c.date,
  merchant: c.merchant,
  category: c.category,
  purpose: c.purpose,
  receiptNo: c.receiptNo,
  items: c.items.map((i) => ({ ...i })),
});

const thisMonth = TODAY.slice(0, 7);

export default function ExaScreen({ section, onOpenSection }: { section?: string; onOpenSection?: (index: number) => void }) {
  const tab = section && TABS.includes(section) ? section : undefined;
  useData();
  const [reviewing, setReviewing] = useState<{ key: number; claim: Claim } | null>(null);
  const [confirming, setConfirming] = useState<Claim | null>(null);
  const [assigning, setAssigning] = useState<Receipt | null>(null);
  const approver = employeeOf(APPROVER_ID);

  const approve = (c: Claim) => {
    try {
      approveClaim(c.no);
      // The review stays open: an approved claim shows the entry it booked.
      notify(`อนุมัติใบเบิก ${c.no} แล้ว — ลงบัญชี ${journalOf(c).voucherNo}`);
      setConfirming(null);
    } catch (e) {
      notify((e as Error).message, "bad");
    }
  };

  const panels = (
    <>
      {reviewing && (
        <ClaimForm
          key={reviewing.key}
          open
          readOnly
          draft={toDraft(reviewing.claim)}
          claim={reviewing.claim}
          onClose={() => setReviewing(null)}
          actions={
            reviewing.claim.status === "รออนุมัติ" && (
              <Button variant="primary" icon={<BadgeCheck size={15} />} onClick={() => setConfirming(reviewing.claim)}>
                อนุมัติใบเบิก
              </Button>
            )
          }
        />
      )}
      <ConfirmDialog
        open={confirming !== null}
        title="ยืนยันการอนุมัติใบเบิก"
        subject={confirming ? `${confirming.no} · ${employeeOf(confirming.employeeId).name} · ${bahtOf(confirming.totalSatang)} บาท` : undefined}
        body={`เมื่ออนุมัติแล้ว ใบเบิกจะออกจากคิวทันทีและแก้ไขไม่ได้ ระบบบันทึกผู้อนุมัติ (${approver.name}) และเวลาไว้ในประวัติ`}
        confirmLabel="อนุมัติ"
        onConfirm={() => confirming && approve(confirming)}
        onCancel={() => setConfirming(null)}
      />
      {assigning && <AssignForm receipt={assigning} approverName={approver.name} onClose={() => setAssigning(null)} />}
    </>
  );

  const review = (c: Claim) => setReviewing({ key: Date.now(), claim: c });

  const doors = (
    <div hidden data-fitt-index>
      <button data-fitt-screen="ภาพรวมการอนุมัติค่าใช้จ่าย" />
      <button
        data-fitt-screen="ตรวจใบเบิกคู่ใบเสร็จ"
        data-fitt-modal
        onClick={() => {
          const c = queue()[0];
          if (c) review(c);
        }}
      />
      <button data-fitt-screen="ยืนยันอนุมัติ" data-fitt-modal onClick={() => setConfirming(queue()[0] ?? null)} />
      <button data-fitt-screen="มอบหมายใบเสร็จ" data-fitt-modal onClick={() => setAssigning(unassigned()[0] ?? null)} />
    </div>
  );

  if (!tab) {
    return (
      <>
        <Overview onOpenSection={onOpenSection} onReview={review} onAssign={setAssigning} />
        {panels}
        {doors}
      </>
    );
  }

  return (
    <div>
      <PageHead
        title="ตรวจและอนุมัติค่าใช้จ่าย"
        meta={`${tab} · รออนุมัติ ${queue().length} ใบ · ใบเสร็จรอมอบหมาย ${unassigned().length} ใบ · ผู้อนุมัติ ${approver.name}`}
        right={
          tab === "สรุปค่าใช้จ่าย" ? (
            <Button variant="secondary" icon={<FileSpreadsheet size={15} />} onClick={exportApproved}>
              ส่งออก CSV
            </Button>
          ) : undefined
        }
      />
      {tab === "คิวรออนุมัติ" && <QueueSection onReview={review} />}
      {tab === "ใบเสร็จรอมอบหมาย" && <UnassignedSection onAssign={setAssigning} />}
      {tab === "ประวัติการทำรายการ" && <AuditSection />}
      {tab === "สรุปค่าใช้จ่าย" && <SummarySection />}
      {panels}
      {doors}
    </div>
  );
}

function exportApproved() {
  const rows = CLAIMS.filter((c) => c.status === "อนุมัติแล้ว").map((c) => [
    c.no,
    employeeOf(c.employeeId).name,
    employeeOf(c.employeeId).department,
    c.date,
    c.merchant,
    c.category,
    c.purpose,
    (c.totalSatang / 100).toFixed(2),
    c.approvedAt ?? "",
  ]);
  downloadCsv(`ค่าใช้จ่ายที่อนุมัติ-${TODAY}.csv`, ["เลขที่", "ผู้ขอเบิก", "แผนก", "วันที่ตามใบเสร็จ", "ร้านค้า", "หมวด", "วัตถุประสงค์", "ยอดเงิน (บาท)", "อนุมัติเมื่อ"], rows);
  notify(`ส่งออกใบเบิกที่อนุมัติแล้ว ${rows.length} ใบ`);
}

/* ---------------------------------------------------------------- overview */

function Overview({
  onOpenSection,
  onReview,
  onAssign,
}: {
  onOpenSection?: (index: number) => void;
  onReview: (c: Claim) => void;
  onAssign: (r: Receipt) => void;
}) {
  const q = queue();
  const parked = unassigned();
  const approvedThisMonth = CLAIMS.filter((c) => c.status === "อนุมัติแล้ว" && (c.approvedAt ?? "").startsWith(thisMonth));
  const oldest = q[0];
  const byCategory = approvedBy("category");

  return (
    <div>
      <PageHead
        title="ภาพรวมการอนุมัติค่าใช้จ่าย"
        meta={`ฝ่ายบัญชี · ข้อมูล ณ ${TODAY}`}
        right={
          onOpenSection && (
            <Button variant="primary" icon={<BadgeCheck size={15} />} onClick={() => onOpenSection(0)}>
              เปิดคิวรออนุมัติ
            </Button>
          )
        }
      />
      <Reveal>
        <StatStrip
          title="งานของฝ่ายบัญชี"
          icon={<Wallet size={15} />}
          cells={[
            { icon: <Clock size={15} />, label: "รออนุมัติ", value: q.length, sub: `${bahtOf(q.reduce((n, c) => n + c.totalSatang, 0))} บาท`, tone: "info" },
            {
              icon: <Hourglass size={15} />,
              label: "รอนานที่สุด",
              value: oldest ? `${waitingDays(oldest)} วัน` : "—",
              sub: oldest ? oldest.no : "ไม่มีใบค้าง",
              tone: oldest && waitingDays(oldest) > 3 ? "warn" : undefined,
            },
            { icon: <Mail size={15} />, label: "ใบเสร็จรอมอบหมาย", value: parked.length, sub: "จากอีเมลที่ไม่รู้จักผู้ส่ง", tone: parked.length ? "warn" : undefined },
            {
              icon: <CircleCheck size={15} />,
              label: "อนุมัติแล้วเดือนนี้",
              value: approvedThisMonth.length,
              sub: `${bahtOf(approvedThisMonth.reduce((n, c) => n + c.totalSatang, 0))} บาท`,
              tone: "ok",
            },
          ]}
        />
      </Reveal>

      <div className="mt-3 grid gap-3 xl:grid-cols-3">
        <Card
          className="xl:col-span-2"
          title="ใบเบิกที่รออนุมัติ"
          action={
            onOpenSection && (
              <Button variant="ghost" icon={<ArrowRight size={14} />} onClick={() => onOpenSection(0)}>
                ดูทั้งหมด
              </Button>
            )
          }
        >
          <div className="px-4 py-3">
            {q.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-slate-400">ไม่มีใบเบิกรออนุมัติ</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {q.slice(0, 5).map((c) => (
                  <li key={c.no}>
                    <button
                      onClick={() => onReview(c)}
                      className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13.5px] font-medium text-slate-800 dark:text-slate-100">
                          {c.no} · {employeeOf(c.employeeId).name}
                        </div>
                        <div className="truncate text-[12px] text-slate-500">
                          {c.category} · {c.merchant} · รอ {waitingDays(c)} วัน
                        </div>
                      </div>
                      <span className="text-[13px] font-semibold tabular-nums">{bahtOf(c.totalSatang)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
        <div className="space-y-3">
          <Card title="อนุมัติแล้วตามหมวด">
            <div className="px-4 py-3">
              {byCategory.length === 0 ? (
                <p className="py-4 text-center text-[13px] text-slate-400">ยังไม่มีใบที่อนุมัติ</p>
              ) : (
                <Donut
                  segments={byCategory.map((s) => ({ label: s.key, value: s.totalSatang / 100, swatch: swatchFor(s.key, CATEGORIES) }))}
                  center={<span className="text-[12px] text-slate-500">บาท</span>}
                  format={(n) => n.toLocaleString("th-TH", { maximumFractionDigits: 0 })}
                />
              )}
            </div>
          </Card>
          <Card title="ใบเสร็จรอมอบหมาย">
            <div className="px-4 py-3">
              {parked.length === 0 ? (
                <p className="py-4 text-center text-[13px] text-slate-400">ไม่มีใบเสร็จรอมอบหมาย</p>
              ) : (
                <ul className="space-y-2">
                  {parked.slice(0, 3).map((r) => (
                    <li key={r.no} className="flex items-center gap-3">
                      <ReceiptThumb receipt={r} />
                      <div className="min-w-0 flex-1 text-[12.5px]">
                        <div className="truncate text-slate-800 dark:text-slate-100">{r.senderEmail}</div>
                        <div className="text-slate-500">{r.reading ? `${bahtOf(r.reading.totalSatang)} บาท` : r.file.name}</div>
                      </div>
                      <Button variant="secondary" onClick={() => onAssign(r)}>
                        มอบหมาย
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- queue */

function QueueSection({ onReview }: { onReview: (c: Claim) => void }) {
  const rows = queue();
  const columns: Column<Claim>[] = [
    { key: "no", header: "เลขที่", width: "13%", cell: (c) => <span className="font-medium tabular-nums">{c.no}</span> },
    {
      key: "who",
      header: "ผู้ขอเบิก",
      width: "17%",
      cell: (c) => (
        <div>
          <div className="text-[13px]">{employeeOf(c.employeeId).name}</div>
          <div className="text-[11.5px] text-slate-500">{employeeOf(c.employeeId).department}</div>
        </div>
      ),
    },
    {
      key: "sent",
      header: "ส่งเมื่อ",
      width: "14%",
      sort: (a, b) => (a.submittedAt ?? "").localeCompare(b.submittedAt ?? ""),
      cell: (c) => <span className="tabular-nums">{c.submittedAt}</span>,
    },
    {
      key: "what",
      header: "ร้านค้า / วัตถุประสงค์",
      cell: (c) => (
        <div className="min-w-0">
          <div className="truncate text-[13px]">{c.merchant}</div>
          <div className="truncate text-[11.5px] text-slate-500">{c.purpose}</div>
        </div>
      ),
    },
    { key: "cat", header: "หมวด", width: "14%", cell: (c) => <span className="text-[12.5px]">{c.category}</span> },
    { key: "items", header: "รายการ", align: "right", width: "7%", cell: (c) => <span className="tabular-nums">{c.items.length}</span> },
    {
      key: "total",
      header: "ยอดรวม (บาท)",
      align: "right",
      width: "12%",
      sort: (a, b) => a.totalSatang - b.totalSatang,
      cell: (c) => <span className="font-medium tabular-nums">{bahtOf(c.totalSatang)}</span>,
    },
    {
      key: "wait",
      header: "รอมาแล้ว",
      width: "9%",
      sort: (a, b) => waitingDays(a) - waitingDays(b),
      cell: (c) => <Badge tone={waitingDays(c) > 3 ? "warn" : "idle"}>{waitingDays(c)} วัน</Badge>,
    },
  ];
  return (
    <DataTable
      rows={rows}
      columns={columns}
      getId={(c) => c.no}
      onOpen={onReview}
      empty="ไม่มีใบเบิกรออนุมัติ"
      trailing={(c) => (
        <Button variant="secondary" icon={<BadgeCheck size={14} />} onClick={() => onReview(c)}>
          ตรวจและอนุมัติ
        </Button>
      )}
    />
  );
}

/* ---------------------------------------------------------------- unassigned */

function UnassignedSection({ onAssign }: { onAssign: (r: Receipt) => void }) {
  const rows = unassigned();
  return (
    <Card title="ใบเสร็จจากอีเมลที่ระบบไม่รู้จักผู้ส่ง" subtitle="ระบุพนักงานเจ้าของ แล้วใบเสร็จจะไปอยู่ในกล่องรับใบเสร็จของคนนั้นทันที">
      <div className="px-4 py-3">
        {rows.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-slate-400">ไม่มีใบเสร็จรอมอบหมาย</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((r) => (
              <li key={r.no} className="flex flex-wrap items-center gap-3 py-3">
                <ReceiptThumb receipt={r} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[13.5px] font-medium text-slate-800 dark:text-slate-100">{r.senderEmail}</span>
                    <Badge tone="warn" dot>
                      รอมอบหมาย
                    </Badge>
                  </div>
                  <div className="mt-0.5 text-[12px] text-slate-500 dark:text-slate-400">
                    {r.no} · {r.file.name} · รับเมื่อ {r.receivedAt}
                    {r.reading ? ` · ${r.reading.merchant || "อ่านชื่อร้านไม่ได้"} · ${bahtOf(r.reading.totalSatang)} บาท` : ""}
                  </div>
                </div>
                <Button variant="primary" icon={<UserCheck size={14} />} onClick={() => onAssign(r)}>
                  มอบหมายให้พนักงาน
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Card>
  );
}

function AssignForm({ receipt, approverName, onClose }: { receipt: Receipt; approverName: string; onClose: () => void }) {
  const people = EMPLOYEES.filter((e) => e.status !== "ลาออก");
  const [to, setTo] = useState(people[0]?.id ?? 1);
  const save = () => {
    try {
      assignReceipt(receipt.no, to, approverName);
      notify(`มอบหมายใบเสร็จ ${receipt.no} ให้ ${employeeOf(to).name} แล้ว`);
      onClose();
    } catch (e) {
      notify((e as Error).message, "bad");
    }
  };
  return (
    <FormModal open title="มอบหมายใบเสร็จให้พนักงาน" subtitle={`${receipt.no} · ส่งมาจาก ${receipt.senderEmail}`} onClose={onClose} size="lg">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="h-[420px]">
          <ReceiptView receipt={receipt} />
        </div>
        <div className="space-y-3">
          <label className="block text-[13px] font-medium text-slate-700 dark:text-slate-200">
            พนักงานเจ้าของใบเสร็จ
            <select className={FIELD + " mt-1.5 w-full"} value={to} onChange={(e) => setTo(Number(e.target.value))}>
              {people.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name} · {e.department}
                </option>
              ))}
            </select>
          </label>
          <Note tone="info">
            ใบเสร็จจะไปอยู่ในกล่องรับใบเสร็จของ{employeeOf(to).name} พร้อมบันทึกว่า{approverName}เป็นผู้มอบหมาย
          </Note>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>
              ยกเลิก
            </Button>
            <Button variant="primary" icon={<UserCheck size={15} />} onClick={save}>
              ยืนยันการมอบหมาย
            </Button>
          </div>
        </div>
      </div>
    </FormModal>
  );
}

/* ---------------------------------------------------------------- audit */

function AuditSection() {
  const [action, setAction] = useState("ทั้งหมด");
  const [q, setQ] = useState("");
  const rows = auditRows({ action: action === "ทั้งหมด" ? undefined : (action as AuditAction) }).filter(
    (a) => !q.trim() || a.claimNo.toLowerCase().includes(q.trim().toLowerCase()) || a.actor.includes(q.trim()),
  );
  const columns: Column<AuditEntry>[] = [
    { key: "at", header: "เวลา", width: "16%", cell: (a) => <span className="tabular-nums">{a.at}</span> },
    { key: "no", header: "ใบเบิก", width: "14%", cell: (a) => <span className="font-medium tabular-nums">{a.claimNo}</span> },
    { key: "action", header: "การกระทำ", width: "11%", cell: (a) => <Badge tone={ACTION_TONE[a.action]}>{a.action}</Badge> },
    { key: "actor", header: "ผู้ทำรายการ", width: "18%", cell: (a) => a.actor },
    { key: "note", header: "หมายเหตุ", cell: (a) => <span className="text-[12.5px] text-slate-600 dark:text-slate-300">{a.note}</span> },
  ];
  return (
    <DataTable
      rows={rows}
      columns={columns}
      getId={(a) => `${a.claimNo}-${a.action}-${a.at}`}
      empty="ไม่มีรายการตามเงื่อนไข"
      toolbar={
        <div className="flex flex-wrap items-center gap-2">
          <Search value={q} onChange={setQ} placeholder="ค้นเลขใบเบิกหรือชื่อ" />
          <Segmented options={ACTIONS} value={action} onChange={setAction} />
        </div>
      }
    />
  );
}

/* ---------------------------------------------------------------- summary */

const MONTH_TH = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
const monthLabel = (ym: string) => `${MONTH_TH[Number(ym.slice(5, 7)) - 1]} ${Number(ym.slice(0, 4)) + 543 - 2500}`;

function SummarySection() {
  const byCategory = approvedBy("category");
  const byDepartment = approvedBy("department");
  const byMonth = approvedBy("month");
  const max = Math.max(1, ...byDepartment.map((d) => d.totalSatang));
  return (
    <div className="space-y-3">
      <div className="grid gap-3 xl:grid-cols-3">
        <Card title="ตามหมวดค่าใช้จ่าย" subtitle="เฉพาะใบที่อนุมัติแล้ว">
          <div className="px-4 py-3">
            <Donut
              segments={byCategory.map((s) => ({ label: s.key, value: s.totalSatang / 100, swatch: swatchFor(s.key, CATEGORIES) }))}
              center={<span className="text-[12px] text-slate-500">บาท</span>}
              format={(n) => n.toLocaleString("th-TH", { maximumFractionDigits: 0 })}
            />
          </div>
        </Card>
        <Card title="ตามแผนกของผู้ขอเบิก" subtitle="แผนกจากทะเบียนพนักงาน">
          <div className="px-4 py-3">
            <ul className="space-y-2.5">
              {byDepartment.map((d) => (
                <li key={d.key}>
                  <div className="flex justify-between text-[12.5px]">
                    <span className="text-slate-700 dark:text-slate-200">
                      {d.key} <span className="text-slate-400">· {d.count} ใบ</span>
                    </span>
                    <span className="font-medium tabular-nums">{bahtOf(d.totalSatang)}</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800">
                    <div className="h-1.5 rounded-full bg-violet-500" style={{ width: `${(d.totalSatang / max) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </Card>
        <Card title="ตามเดือนบนใบเสร็จ">
          <div className="px-4 py-3">
            <ColumnChart
              data={byMonth.map((m) => ({ label: monthLabel(m.key), value: m.totalSatang / 100, tone: m.key === thisMonth ? "accent" : "idle" }))}
              format={(n) => n.toLocaleString("th-TH", { maximumFractionDigits: 0 })}
            />
            <div className="mt-2 flex items-center gap-1.5 text-[12px] text-slate-500">
              <Inbox size={13} />
              รวมที่อนุมัติแล้ว {bahtOf(byMonth.reduce((n, m) => n + m.totalSatang, 0))} บาท
            </div>
          </div>
        </Card>
      </div>
      <Card title="การลงบัญชี" subtitle="ใบเบิกที่อนุมัติแล้ว ล่าสุดก่อน · เดบิตค่าใช้จ่ายตามหมวด เครดิตค่าใช้จ่ายค้างจ่ายของผู้เบิก">
        <div className="px-4 py-3">
          <JournalBook entries={journalBook()} />
        </div>
      </Card>
    </div>
  );
}
