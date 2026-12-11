import { useState } from "react";
import {
  AlarmClock,
  ArrowRight,
  Banknote,
  ClipboardList,
  FileText,
  HandCoins,
  Plus,
  Receipt,
  ShoppingCart,
  Wallet,
} from "lucide-react";
import {
  Button,
  Card,
  ColumnChart,
  Donut,
  Note,
  PageHead,
  StatStrip,
  swatchFor,
} from "../ui";
import { Field, FormModal, money, notify, useData } from "../kit";
import {
  CONTACTS,
  DOCS,
  KIND_LABEL,
  TODAY,
  aging,
  available,
  collect,
  collections,
  contactOf,
  createReceipt,
  docTotals,
  docsOf,
  outstanding,
  payState,
  salesBy,
  salesDocs,
  signOf,
  thaiDate,
} from "./data";
import type { DocKind, Payment } from "./data";
import { DocList, NewButton, Pick, StatusBadge, useDesk } from "./docs";
import type { Open } from "./docs";
import { ContactsSection } from "./contacts";
import { PERIODS, SalesReports } from "./reports";
import { SettingsSection } from "./settings";
import { ACCOUNTS, PAY_METHODS } from "./data";

/**
 * งานขาย — ใบเสนอราคา → ใบวางบิล → ใบแจ้งหนี้/ใบกำกับภาษี → ใบเสร็จรับเงิน
 * พร้อมขายเงินสด ใบลดหนี้ ใบเพิ่มหนี้ สมุดรายชื่อ และรายงานขาย
 *
 * ทุกเมนูเปิดเอกสารผ่านโต๊ะเอกสารชุดเดียว (useDesk) ใบที่สร้างจากใบอื่นจึงเปิดต่อ
 * ได้ทันที และสถานะของทุกใบคิดจากเอกสารที่ออกจริง
 */

const TABS = [
  "ใบเสนอราคา",
  "ใบวางบิล",
  "ใบแจ้งหนี้/ใบกำกับภาษี",
  "ใบเสร็จรับเงิน",
  "ขายเงินสด",
  "ใบลดหนี้",
  "ใบเพิ่มหนี้",
  "สมุดรายชื่อ",
  "รายงานขาย",
  "ตั้งค่าเอกสาร",
];

const KIND_OF: Record<string, DocKind> = {
  ใบเสนอราคา: "QT",
  ใบวางบิล: "BL",
  "ใบแจ้งหนี้/ใบกำกับภาษี": "IV",
  ใบเสร็จรับเงิน: "RE",
  ขายเงินสด: "CA",
  ใบลดหนี้: "CN",
  ใบเพิ่มหนี้: "DN",
};

/** ใบเสร็จรวม: รับชำระหลายใบแจ้งหนี้ของลูกค้ารายเดียวในใบเดียว */
function ReceiptPick({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: (no: string) => void;
}) {
  const [contact, setContact] = useState("");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [now, setNow] = useState(true);
  const [payment, setPayment] = useState<Payment>({
    date: TODAY,
    method: "โอนเงิน",
    account: ACCOUNTS[1],
    fee: 0,
  });
  const [problem, setProblem] = useState("");
  const parties = CONTACTS.filter((c) =>
    docsOf("IV").some((d) => d.contact === c.code && available(d.no) > 0),
  );
  const open = docsOf("IV").filter(
    (d) => d.contact === contact && available(d.no) > 0,
  );
  const total = [...picked].reduce((n, no) => n + available(no), 0);
  return (
    <FormModal
      open
      title="รับชำระจากใบแจ้งหนี้"
      subtitle="เลือกใบแจ้งหนี้ของลูกค้ารายเดียว ออกเป็นใบเสร็จรับเงินใบเดียว"
      onClose={onClose}
    >
      <div className="space-y-3 text-[13px]">
        <Field label="ลูกค้า">
          <Pick
            value={contact}
            onChange={(v) => {
              setContact(v);
              setPicked(new Set());
            }}
            options={[
              { value: "", label: "— เลือกลูกค้า —" },
              ...parties.map((c) => ({ value: c.code, label: c.name })),
            ]}
          />
        </Field>
        {contact && (
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
            {open.map((d) => (
              <label key={d.no} className="flex items-center gap-3 px-3 py-2">
                <input
                  type="checkbox"
                  checked={picked.has(d.no)}
                  onChange={(e) => {
                    const n = new Set(picked);
                    if (e.target.checked) n.add(d.no);
                    else n.delete(d.no);
                    setPicked(n);
                  }}
                />
                <span className="font-medium tabular-nums">{d.no}</span>
                <span className="text-slate-500">
                  ครบกำหนด {thaiDate(d.dueDate)}
                </span>
                <span className="ml-auto tabular-nums">
                  {money(available(d.no))}
                </span>
              </label>
            ))}
          </div>
        )}
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={now}
            onChange={(e) => setNow(e.target.checked)}
          />{" "}
          ได้รับเงินแล้ว
        </label>
        <div className="grid grid-cols-2 gap-3">
          <Field label="วันที่">
            <input
              type="date"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              value={payment.date}
              onChange={(e) => setPayment({ ...payment, date: e.target.value })}
            />
          </Field>
          <Field label="ช่องทาง">
            <Pick
              value={payment.method}
              onChange={(v) =>
                setPayment({
                  ...payment,
                  method: v as Payment["method"],
                  account: v === "เงินสด" ? "เงินสด" : ACCOUNTS[1],
                })
              }
              options={PAY_METHODS.map((m) => ({ value: m, label: m }))}
            />
          </Field>
        </div>
        {problem && <Note tone="bad">{problem}</Note>}
        <div className="flex items-center justify-end gap-2">
          <span className="mr-auto text-slate-500">
            {picked.size} ใบ · {money(total)} บาท
          </span>
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button
            disabled={!picked.size}
            onClick={() => {
              try {
                const re = createReceipt({
                  contact,
                  date: payment.date,
                  allocations: [...picked].map((no) => ({
                    doc: no,
                    amount: available(no),
                  })),
                });
                if (now) collect(re.no, payment);
                notify(`ออกใบเสร็จ ${re.no} ${money(total)} บาทแล้ว`);
                onDone(re.no);
              } catch (e) {
                setProblem(e instanceof Error ? e.message : "บันทึกไม่สำเร็จ");
              }
            }}
          >
            ออกใบเสร็จรับเงิน
          </Button>
        </div>
      </div>
    </FormModal>
  );
}

/** เลือกใบแจ้งหนี้ที่จะออกใบลดหนี้หรือใบเพิ่มหนี้ */
function InvoicePick({
  noteKind,
  open,
  onClose,
}: {
  noteKind: "CN" | "DN";
  open: Open;
  onClose: () => void;
}) {
  const [no, setNo] = useState("");
  const invoices = docsOf("IV").filter((d) => d.status !== "ยกเลิก");
  return (
    <FormModal
      open
      title={`สร้าง${KIND_LABEL[noteKind]}`}
      subtitle="ใบลดหนี้และใบเพิ่มหนี้ต้องอ้างถึงใบกำกับภาษีเดิมเสมอ"
      onClose={onClose}
    >
      <div className="space-y-3">
        <Field label="ใบแจ้งหนี้/ใบกำกับภาษีเดิม">
          <Pick
            value={no}
            onChange={setNo}
            options={[
              { value: "", label: "— เลือกใบกำกับภาษี —" },
              ...invoices.map((d) => ({
                value: d.no,
                label: `${d.no} · ${contactOf(d.contact)?.name} · ${money(docTotals(d).total)}`,
              })),
            ]}
          />
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button
            disabled={!no}
            onClick={() => {
              onClose();
              open({ kind: "note", invoice: no, noteKind });
            }}
          >
            ถัดไป
          </Button>
        </div>
      </div>
    </FormModal>
  );
}

function Overview({
  open,
  onOpenSection,
}: {
  open: Open;
  onOpenSection?: (i: number) => void;
}) {
  useData();
  const month = PERIODS[0];
  const sales = salesDocs(month.from, month.to).reduce(
    (n, d) => n + signOf(d) * docTotals(d).vatBase,
    0,
  );
  const got = collections(month.from, month.to).reduce(
    (n, c) => n + c.amount,
    0,
  );
  const invoices = docsOf("IV").filter((d) => d.status !== "ยกเลิก");
  const receivable = invoices.reduce((n, d) => n + outstanding(d.no), 0);
  const overdue = invoices.filter((d) => payState(d.no) === "เกินกำหนด");
  const pendingQt = docsOf("QT").filter((d) => d.status === "รออนุมัติ");
  const waitingBills = docsOf("BL").filter((d) => d.status === "รอวางบิล");
  const toCollect = docsOf("RE").filter((d) => d.status === "รอดำเนินการ");
  const months = [-2, -1, 0].map((k) => {
    const [y, m] = TODAY.slice(0, 7).split("-").map(Number);
    const d = new Date(Date.UTC(y, m - 1 + k, 1));
    const from = d.toISOString().slice(0, 10);
    const to = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0))
      .toISOString()
      .slice(0, 10);
    return {
      label: d.toLocaleDateString("th-TH", {
        month: "short",
        year: "2-digit",
        timeZone: "UTC",
      }),
      value: Math.round(
        salesDocs(from, to).reduce(
          (n, x) => n + signOf(x) * docTotals(x).vatBase,
          0,
        ),
      ),
    };
  });
  const top = salesBy(PERIODS[2].from, PERIODS[2].to, (_, l) =>
    l.product ? l.name : "รายการที่ไม่ได้ผูกสินค้า",
  ).slice(0, 5);
  const ages = aging(["IV"]).slice(0, 5);
  const go = (tab: string) => onOpenSection?.(TABS.indexOf(tab));
  const todo = [
    { label: "ใบเสนอราคารออนุมัติ", count: pendingQt.length, tab: "ใบเสนอราคา" },
    { label: "ใบวางบิลรอวางบิล", count: waitingBills.length, tab: "ใบวางบิล" },
    { label: "ใบเสร็จรอเก็บเงิน", count: toCollect.length, tab: "ใบเสร็จรับเงิน" },
    {
      label: "ใบแจ้งหนี้เกินกำหนด",
      count: overdue.length,
      tab: "ใบแจ้งหนี้/ใบกำกับภาษี",
    },
  ];
  return (
    <div className="space-y-4">
      <PageHead
        title="งานขาย"
        meta={`ภาพรวม ณ ${thaiDate(TODAY)} · ${CONTACTS.filter((c) => c.kind !== "ผู้จำหน่าย").length} ลูกค้า · ${DOCS.filter((d) => ["QT", "IV", "CA"].includes(d.kind)).length} เอกสารขาย`}
        right={
          <div className="flex flex-wrap gap-2">
            <NewButton kind="QT" open={open} />
            <NewButton kind="IV" open={open} label="สร้างใบแจ้งหนี้" />
            <Button
              variant="secondary"
              icon={<ShoppingCart size={14} />}
              onClick={() => open({ kind: "form", docKind: "CA" })}
            >
              ขายเงินสด
            </Button>
          </div>
        }
      />
      <StatStrip
        title="ตัวเลขสำคัญ"
        icon={<Banknote size={15} />}
        cells={[
          {
            icon: <FileText size={15} />,
            label: "ยอดขายเดือนนี้",
            value: money(sales),
            sub: "ก่อนภาษี หักใบลดหนี้แล้ว",
          },
          {
            icon: <HandCoins size={15} />,
            label: "เก็บเงินเดือนนี้",
            value: money(got),
            sub: "ใบเสร็จและขายเงินสด",
          },
          {
            icon: <Wallet size={15} />,
            label: "ยอดค้างรับ",
            value: money(receivable),
            sub: `${invoices.filter((d) => outstanding(d.no) > 0).length} ใบแจ้งหนี้`,
          },
          {
            icon: <AlarmClock size={15} />,
            label: "เกินกำหนด",
            value: money(overdue.reduce((n, d) => n + outstanding(d.no), 0)),
            sub: `${overdue.length} ใบ`,
            tone: overdue.length ? "bad" : undefined,
          },
        ]}
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <Card
          title="ยอดขายรายเดือน"
          subtitle="ก่อนภาษี 3 เดือนล่าสุด"
          className="lg:col-span-2"
        >
          <ColumnChart data={months} format={(n) => money(n)} />
        </Card>
        <Card title="งานที่ต้องทำ" subtitle="กดเพื่อเปิดเมนูนั้น">
          <div className="space-y-2 p-4">
            {todo.map((t) => (
              <button
                key={t.label}
                type="button"
                onClick={() => go(t.tab)}
                className="flex w-full items-center gap-3 rounded-lg border border-slate-200 px-3 py-2 text-left text-[13px] hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/50"
              >
                <ClipboardList size={14} className="text-slate-400" />
                <span className="flex-1">{t.label}</span>
                <span className="font-semibold tabular-nums">{t.count}</span>
                <ArrowRight size={14} className="text-slate-400" />
              </button>
            ))}
          </div>
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="ยอดขายตามสินค้า" subtitle="3 เดือนล่าสุด 5 อันดับแรก">
          <div className="p-4">
            {top.length ? (
              <Donut
                segments={top.map((t) => ({
                  label: t.key,
                  value: Math.max(0, t.amount),
                  swatch: swatchFor(t.key),
                }))}
                format={(n) => money(n)}
                center={
                  <span className="text-[12px] text-slate-500">ก่อนภาษี</span>
                }
              />
            ) : (
              <Note tone="info">ยังไม่มียอดขาย</Note>
            )}
          </div>
        </Card>
        <Card
          title="ลูกหนี้ตามอายุหนี้"
          subtitle="ยอดค้างรับแยกตามวันที่เกินกำหนด"
          action={
            <Button variant="ghost" onClick={() => go("รายงานขาย")}>
              ดูรายงาน
            </Button>
          }
        >
          <div className="px-4 py-2">
            <table className="w-full text-[13px]">
              <thead className="text-[12px] text-slate-500">
                <tr>
                  <th className="py-1 text-left font-medium">ลูกค้า</th>
                  <th className="py-1 text-right font-medium">ยังไม่ครบ</th>
                  <th className="py-1 text-right font-medium">เกินกำหนด</th>
                  <th className="py-1 text-right font-medium">รวม</th>
                </tr>
              </thead>
              <tbody>
                {ages.map((a) => (
                  <tr
                    key={a.contact}
                    className="border-t border-slate-100 dark:border-slate-800"
                  >
                    <td className="py-1.5">{contactOf(a.contact)?.name}</td>
                    <td className="py-1.5 text-right tabular-nums">
                      {money(a.current)}
                    </td>
                    <td
                      className={
                        "py-1.5 text-right tabular-nums " +
                        (a.total - a.current > 0 ? "text-rose-600" : "")
                      }
                    >
                      {money(a.total - a.current)}
                    </td>
                    <td className="py-1.5 text-right font-medium tabular-nums">
                      {money(a.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
      <Card title="เอกสารล่าสุด">
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {DOCS.filter((d) =>
            ["QT", "BL", "IV", "RE", "CA", "CN", "DN"].includes(d.kind),
          )
            .sort((a, b) =>
              a.date === b.date
                ? b.no.localeCompare(a.no)
                : b.date.localeCompare(a.date),
            )
            .slice(0, 8)
            .map((d) => (
              <button
                key={d.no}
                type="button"
                onClick={() => open({ kind: "view", no: d.no })}
                className="flex w-full items-center gap-3 px-4 py-2 text-left text-[13px] hover:bg-slate-50 dark:hover:bg-slate-800/50"
              >
                <Receipt size={14} className="text-slate-400" />
                <span className="w-24 tabular-nums text-slate-500">
                  {thaiDate(d.date)}
                </span>
                <span className="w-40 font-medium tabular-nums">{d.no}</span>
                <span className="flex-1 truncate">
                  {contactOf(d.contact)?.name}
                </span>
                <span className="tabular-nums">
                  {money(docTotals(d).total)}
                </span>
                <StatusBadge d={d} />
              </button>
            ))}
        </div>
      </Card>
    </div>
  );
}

export default function SlScreen({
  section,
  onOpenSection,
}: {
  section?: string;
  onOpenSection?: (index: number) => void;
}) {
  useData();
  const tab = section && TABS.includes(section) ? section : undefined;
  const desk = useDesk();
  const [pick, setPick] = useState<"receipt" | "CN" | "DN" | null>(null);
  const open = desk.open;
  const kind = tab ? KIND_OF[tab] : undefined;
  const firstQt = docsOf("QT")[0];
  const firstIv = docsOf("IV")[0];

  const doors = (
    <div hidden data-fitt-index>
      <button data-fitt-screen="ภาพรวมงานขาย" />
      <button
        data-fitt-screen="สร้างใบเสนอราคา"
        data-fitt-modal
        onClick={() => open({ kind: "form", docKind: "QT" })}
      />
      {firstQt && (
        <button
          data-fitt-screen="ใบเสนอราคา (เอกสาร)"
          data-fitt-modal
          onClick={() => open({ kind: "view", no: firstQt.no })}
        />
      )}
      {firstQt && (
        <button
          data-fitt-screen="พิมพ์ใบเสนอราคา"
          data-fitt-modal
          onClick={() => open({ kind: "print", no: firstQt.no })}
        />
      )}
      {firstIv && (
        <button
          data-fitt-screen="ใบแจ้งหนี้/ใบกำกับภาษี (เอกสาร)"
          data-fitt-modal
          onClick={() => open({ kind: "view", no: firstIv.no })}
        />
      )}
      {firstIv && (
        <button
          data-fitt-screen="รับชำระเงิน"
          data-fitt-modal
          onClick={() => open({ kind: "receipt", invoice: firstIv.no })}
        />
      )}
      <button
        data-fitt-screen="สร้างใบวางบิลรวม"
        data-fitt-modal
        onClick={() => open({ kind: "billing" })}
      />
    </div>
  );

  const pickers = (
    <>
      {pick === "receipt" && (
        <ReceiptPick
          onClose={() => setPick(null)}
          onDone={(no) => {
            setPick(null);
            open({ kind: "view", no });
          }}
        />
      )}
      {(pick === "CN" || pick === "DN") && (
        <InvoicePick
          noteKind={pick}
          open={open}
          onClose={() => setPick(null)}
        />
      )}
    </>
  );

  if (!tab) {
    return (
      <>
        <Overview open={open} onOpenSection={onOpenSection} />
        {desk.panels}
        {doors}
      </>
    );
  }

  const create =
    kind === "BL" ? (
      <>
        <Button
          variant="secondary"
          icon={<Plus size={14} />}
          onClick={() => open({ kind: "billing" })}
        >
          สร้างใบวางบิลรวม
        </Button>
        <NewButton kind="BL" open={open} />
      </>
    ) : kind === "RE" ? (
      <Button icon={<Plus size={14} />} onClick={() => setPick("receipt")}>
        รับชำระจากใบแจ้งหนี้
      </Button>
    ) : kind === "CN" || kind === "DN" ? (
      <Button icon={<Plus size={14} />} onClick={() => setPick(kind)}>
        สร้าง{KIND_LABEL[kind]}
      </Button>
    ) : kind ? (
      <NewButton kind={kind} open={open} />
    ) : null;

  const docs = kind ? docsOf(kind).filter((d) => d.status !== "ยกเลิก") : [];
  return (
    <div>
      <PageHead
        title={tab}
        meta={
          kind
            ? `${docs.length} ใบที่ใช้งานอยู่ · ยอดรวม ${money(docs.reduce((n, d) => n + docTotals(d).total, 0))} บาท${kind === "IV" ? ` · ค้างรับ ${money(docs.reduce((n, d) => n + outstanding(d.no), 0))} บาท` : ""}`
            : tab === "สมุดรายชื่อ"
              ? `${CONTACTS.length} รายชื่อ ลูกค้าและผู้จำหน่าย`
              : tab === "ตั้งค่าเอกสาร"
                ? "ข้อมูลกิจการ เลขที่เอกสาร ชื่อและหน้าตาเอกสาร โลโก้ ช่องทางรับชำระ หมายเหตุ และตั้งค่าสินค้า"
                : "รายงานจากเอกสารที่ออกจริง เลือกช่วงเวลาได้"
        }
      />
      {kind && <DocList kind={kind} open={open} extra={create} />}
      {tab === "สมุดรายชื่อ" && <ContactsSection open={open} />}
      {tab === "รายงานขาย" && <SalesReports open={open} />}
      {tab === "ตั้งค่าเอกสาร" && <SettingsSection />}
      {desk.panels}
      {pickers}
      {doors}
    </div>
  );
}
