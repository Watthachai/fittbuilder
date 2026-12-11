import { useState } from "react";
import { Plus, Printer } from "lucide-react";
import { Badge, Button, Card, Note, Select } from "../ui";
import {
  ConfirmDialog,
  DataTable,
  Field,
  FormModal,
  Paper,
  bahtText,
  money,
  notify,
  printDocument,
  useData,
} from "../kit";
import type { Column } from "../kit";
import {
  COMPANY,
  KIND_LABEL,
  TODAY,
  contactOf,
  docTotals,
  thaiDate,
  whtRateOf,
} from "../sl/data";
import { ActionMenu, Pick, Txt } from "../sl/docs";
import type { Open } from "../sl/docs";
import {
  INCOME_TYPES,
  WHT_CERTS,
  issueWhtCert,
  pendingWht,
  voidWhtCert,
  whtSummary,
} from "./data";
import type { WhtCert } from "./data";

/**
 * หัก ณ ที่จ่าย — หนังสือรับรองการหักภาษี ณ ที่จ่าย (50 ทวิ) ที่ออกให้ผู้จำหน่าย
 * จากใบรับสินค้าหรือค่าใช้จ่ายที่หักภาษีไว้ และยอดรวมรายเดือนของ ภ.ง.ด.3 / ภ.ง.ด.53
 */

function IssueDialog({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: (no: string) => void;
}) {
  const docs = pendingWht();
  const [source, setSource] = useState(docs[0]?.no ?? "");
  const [income, setIncome] = useState(INCOME_TYPES[1]);
  const [date, setDate] = useState(TODAY);
  const [problem, setProblem] = useState("");
  const d = docs.find((x) => x.no === source);
  return (
    <FormModal
      open
      title="ออกหนังสือรับรองการหักภาษี ณ ที่จ่าย"
      subtitle="เลือกเอกสารซื้อที่หักภาษีไว้ แบบภาษีเลือกจากประเภทผู้ถูกหัก"
      onClose={onClose}
    >
      <div className="space-y-3">
        {docs.length === 0 ? (
          <Note tone="info">ไม่มีเอกสารที่หัก ณ ที่จ่ายแล้วยังไม่ได้ออกหนังสือรับรอง</Note>
        ) : (
          <>
            <Field label="เอกสาร">
              <Pick
                value={source}
                onChange={setSource}
                options={docs.map((x) => ({
                  value: x.no,
                  label: `${x.no} · ${contactOf(x.contact)?.name} · หัก ${whtRateOf(x) ? `${whtRateOf(x)}%` : "ตามรายการ"} = ${money(docTotals(x).wht)}`,
                }))}
              />
            </Field>
            {d && (
              <Note tone="info">
                {KIND_LABEL[d.kind]} {d.no} · ฐานภาษี{" "}
                {money(docTotals(d).vatBase)} บาท · ภาษีที่หัก{" "}
                {money(docTotals(d).wht)} บาท · ยื่น{" "}
                {contactOf(d.contact)?.entity === "นิติบุคคล"
                  ? "ภ.ง.ด.53"
                  : "ภ.ง.ด.3"}
              </Note>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Field label="ประเภทเงินได้">
                <Pick
                  value={income}
                  onChange={setIncome}
                  options={INCOME_TYPES.map((t) => ({ value: t, label: t }))}
                />
              </Field>
              <Field label="วันที่จ่าย">
                <Txt type="date" value={date} onChange={setDate} />
              </Field>
            </div>
          </>
        )}
        {problem && <Note tone="bad">{problem}</Note>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            ยกเลิก
          </Button>
          <Button
            disabled={!d}
            onClick={() => {
              try {
                const c = issueWhtCert({ source, income, date });
                notify(`ออกหนังสือรับรอง ${c.no} แล้ว`);
                onDone(c.no);
              } catch (e) {
                setProblem(e instanceof Error ? e.message : "ออกไม่สำเร็จ");
              }
            }}
          >
            ออกหนังสือรับรอง
          </Button>
        </div>
      </div>
    </FormModal>
  );
}

/** หนังสือรับรองการหักภาษี ณ ที่จ่าย ตามมาตรา 50 ทวิ แห่งประมวลรัษฎากร */
export function CertPaper({ c }: { c: WhtCert }) {
  const payee = contactOf(c.contact);
  return (
    <Paper>
      <p className="text-center text-[16px] font-bold">
        หนังสือรับรองการหักภาษี ณ ที่จ่าย
      </p>
      <p className="text-center text-slate-600">
        ตามมาตรา 50 ทวิ แห่งประมวลรัษฎากร
      </p>
      <p className="mt-1 text-right text-slate-500">เลขที่ {c.no}</p>
      <div className="mt-4 space-y-3">
        <div className="rounded-md border border-slate-300 p-3">
          <p className="text-[11px] text-slate-500">ผู้มีหน้าที่หักภาษี ณ ที่จ่าย</p>
          <p className="font-semibold">{COMPANY.name}</p>
          <p className="text-slate-600">{COMPANY.address}</p>
          <p className="text-slate-600">
            เลขประจำตัวผู้เสียภาษีอากร {COMPANY.taxId}
          </p>
        </div>
        <div className="rounded-md border border-slate-300 p-3">
          <p className="text-[11px] text-slate-500">ผู้ถูกหักภาษี ณ ที่จ่าย</p>
          <p className="font-semibold">{payee?.name}</p>
          <p className="text-slate-600">{payee?.address}</p>
          <p className="text-slate-600">
            เลขประจำตัวผู้เสียภาษีอากร {payee?.taxId || "—"}
          </p>
        </div>
        <p>
          ลำดับที่ในแบบ: <span className="font-semibold">{c.form}</span>
        </p>
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-slate-100 text-[11.5px] text-slate-600">
              <th className="border border-slate-300 px-2 py-1.5 text-left font-medium">
                ประเภทเงินได้พึงประเมินที่จ่าย
              </th>
              <th className="border border-slate-300 px-2 py-1.5 font-medium">
                วันเดือนปีที่จ่าย
              </th>
              <th className="border border-slate-300 px-2 py-1.5 text-right font-medium">
                จำนวนเงินที่จ่าย
              </th>
              <th className="border border-slate-300 px-2 py-1.5 text-right font-medium">
                ภาษีที่หักและนำส่งไว้
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border border-slate-300 px-2 py-1.5">
                {c.income} (อัตรา {c.rate ? `${c.rate}%` : "ตามรายการ"}) · อ้างอิง {c.source}
              </td>
              <td className="border border-slate-300 px-2 py-1.5 text-center tabular-nums">
                {thaiDate(c.date)}
              </td>
              <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">
                {money(c.base)}
              </td>
              <td className="border border-slate-300 px-2 py-1.5 text-right tabular-nums">
                {money(c.tax)}
              </td>
            </tr>
          </tbody>
        </table>
        <p className="rounded-md bg-slate-100 px-3 py-2">
          ภาษีที่หักนำส่ง (ตัวอักษร) ({bahtText(c.tax)})
        </p>
        <p className="text-slate-600">ผู้จ่ายเงิน: (✓) หัก ณ ที่จ่าย</p>
      </div>
      <div className="mt-12 text-center">
        <div className="mx-auto h-10 w-56 border-b border-dotted border-slate-500" />
        <p className="mt-1.5 text-slate-600">ผู้มีหน้าที่หักภาษี ณ ที่จ่าย</p>
        <p className="text-[11px] text-slate-400">วันที่ {thaiDate(c.date)}</p>
      </div>
    </Paper>
  );
}

export function WhtSection({ open }: { open: Open }) {
  useData();
  const [issuing, setIssuing] = useState(false);
  const [printing, setPrinting] = useState<WhtCert | null>(null);
  const [voiding, setVoiding] = useState<WhtCert | null>(null);
  const months = [
    ...new Set([
      TODAY.slice(0, 7),
      ...WHT_CERTS.map((c) => c.date.slice(0, 7)),
    ]),
  ]
    .sort()
    .reverse();
  const [month, setMonth] = useState(months[0]);
  const rows = [...WHT_CERTS].sort((a, b) => b.no.localeCompare(a.no));
  const columns: Column<WhtCert>[] = [
    {
      key: "date",
      header: "วันที่",
      cell: (c) => thaiDate(c.date),
      sort: (a, b) => a.date.localeCompare(b.date),
    },
    {
      key: "no",
      header: "เลขที่เอกสาร",
      cell: (c) => <span className="font-medium tabular-nums">{c.no}</span>,
    },
    {
      key: "who",
      header: "ผู้ถูกหักภาษี ณ ที่จ่าย",
      cell: (c) => contactOf(c.contact)?.name,
    },
    { key: "form", header: "แบบภาษี", cell: (c) => `${c.form} · ${c.rate ? `${c.rate}%` : "ตามรายการ"}` },
    {
      key: "base",
      header: "ยอดที่จ่าย",
      align: "right",
      cell: (c) => <span className="tabular-nums">{money(c.base)}</span>,
    },
    {
      key: "tax",
      header: "ภาษีที่หัก",
      align: "right",
      cell: (c) => <span className="tabular-nums">{money(c.tax)}</span>,
    },
    {
      key: "status",
      header: "สถานะ",
      cell: (c) => (
        <Badge tone={c.status === "ยกเลิก" ? "idle" : "ok"} dot>
          {c.status === "ยกเลิก" ? "ยกเลิก" : "ดำเนินการแล้ว"}
        </Badge>
      ),
    },
  ];
  const sum = whtSummary(month);
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[13px] text-slate-500">
              {rows.length} หนังสือรับรอง · รอออก {pendingWht().length} ใบ
            </p>
            <Button
              className="ml-auto"
              icon={<Plus size={14} />}
              onClick={() => setIssuing(true)}
            >
              ออกหนังสือรับรอง
            </Button>
          </div>
          <DataTable
            rows={rows}
            columns={columns}
            getId={(c) => c.no}
            onOpen={(c) => setPrinting(c)}
            trailing={(c) => (
              <ActionMenu
                steps={[
                  { label: "พิมพ์ 50 ทวิ", run: () => setPrinting(c) },
                  {
                    label: "เปิดเอกสารต้นทาง",
                    run: () => open({ kind: "view", no: c.source }),
                  },
                  ...(c.status !== "ยกเลิก"
                    ? [
                        {
                          label: "ยกเลิก",
                          run: () => setVoiding(c),
                          danger: true,
                        },
                      ]
                    : []),
                ]}
              />
            )}
            empty="ยังไม่มีหนังสือรับรอง"
          />
        </div>
        <Card
          title="ยอดยื่นรายเดือน"
          subtitle="รวมจากหนังสือรับรองที่ออกในเดือน"
          action={
            <Select
              className="w-32"
              value={month}
              onChange={setMonth}
              options={months}
            />
          }
        >
          <div className="space-y-3 p-4 text-[13px]">
            {sum.map((s) => (
              <div
                key={s.form}
                className="rounded-lg border border-slate-200 p-3 dark:border-slate-700"
              >
                <p className="font-semibold">{s.form}</p>
                <p className="text-slate-500">{s.count} ราย</p>
                <div className="mt-1 flex justify-between">
                  <span>เงินได้ที่จ่าย</span>
                  <span className="tabular-nums">{money(s.base)}</span>
                </div>
                <div className="flex justify-between font-medium">
                  <span>ภาษีที่นำส่ง</span>
                  <span className="tabular-nums">{money(s.tax)}</span>
                </div>
              </div>
            ))}
            <Note tone="info">
              ยื่นภายในวันที่ 7 ของเดือนถัดไป (ยื่นออนไลน์ได้ถึงวันที่ 15)
            </Note>
          </div>
        </Card>
      </div>
      {issuing && (
        <IssueDialog
          onClose={() => setIssuing(false)}
          onDone={(no) => {
            setIssuing(false);
            setPrinting(WHT_CERTS.find((c) => c.no === no) ?? null);
          }}
        />
      )}
      <FormModal
        open={printing !== null}
        size="lg"
        title={printing ? `หนังสือรับรอง ${printing.no}` : ""}
        onClose={() => setPrinting(null)}
      >
        <div className="mb-3 flex justify-end">
          <Button icon={<Printer size={14} />} onClick={printDocument}>
            พิมพ์ / บันทึกเป็น PDF
          </Button>
        </div>
        {printing && <CertPaper c={printing} />}
      </FormModal>
      {voiding && (
        <ConfirmDialog
          open
          title={`ยกเลิก ${voiding.no}`}
          body="หนังสือรับรองที่ยกเลิกไม่นับในยอดยื่นรายเดือน ออกใบใหม่จากเอกสารเดิมได้"
          confirmLabel="ยกเลิกหนังสือรับรอง"
          onConfirm={() => {
            voidWhtCert(voiding.no);
            notify(`ยกเลิก ${voiding.no} แล้ว`, "warn");
            setVoiding(null);
          }}
          onCancel={() => setVoiding(null)}
        />
      )}
    </div>
  );
}
