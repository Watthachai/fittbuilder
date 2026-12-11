import { useRef, useState } from "react";
import type { ReactNode } from "react";
import {
  ArrowRight,
  Braces,
  Clock,
  FilePen,
  FilePlus2,
  FileUp,
  Inbox,
  Loader2,
  MessageCircle,
  PenLine,
  ReceiptText,
  RefreshCw,
  ScanText,
  Send,
  Sparkles,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import { Badge, Button, Card, FIELD, Note, PageHead, Reveal, Segmented, StatStrip } from "../ui";
import { DataTable, DetailModal, useData } from "../kit";
import type { Column } from "../kit";
import { EMPLOYEES, employeeOf } from "../pa/data";
import { TODAY } from "../company";
import {
  LINE_LINKED,
  REVIEW_LABEL,
  SAMPLES,
  bahtOf,
  claimsOf,
  claimsOnReceipt,
  draftFromReceipt,
  draftOnReceipt,
  fileProblem,
  fingerprintOf,
  receiptOf,
  receiptsOf,
  receiveSample,
  receiveUpload,
  sentClaimOnFingerprint,
  setReading,
  suggestCategory,
} from "./data";
import type { Claim, ClaimDraft, Reading, Receipt, SampleId } from "./data";
import { aiReader } from "./reader";
import type { ReaderFailure, ReceiptReader } from "./reader";
import { ClaimForm, STATUS_TONE } from "./claim-form";
import { ReceiptThumb, ReceiptView, fileSizeText } from "./receipt-view";
import { IntakeSection } from "./intake";

/**
 * เบิกค่าใช้จ่าย — the employee's side of expense claims.
 *
 * Receipts come in three ways (the person's own file, LINE, e-mail), are read by
 * AI where the product can reach the reading service, are checked against the
 * paper, and leave as a claim for accounting. Whose receipts and claims these
 * are is the "ทำรายการในนามของ" picker: the people come from the employee
 * register, the same people every other module knows.
 */

const TABS = ["ใบเบิกค่าใช้จ่าย", "กล่องรับใบเสร็จ", "อ่านใบเสร็จด้วย AI", "ช่องทาง LINE และอีเมล"];

type FormState = { key: number; draft: ClaimDraft; claim?: Claim };

const claimToDraft = (c: Claim): ClaimDraft => ({
  no: c.no,
  employeeId: c.employeeId,
  date: c.date,
  merchant: c.merchant,
  category: c.category,
  purpose: c.purpose,
  receiptNo: c.receiptNo,
  items: c.items.map((i) => ({ ...i })),
});

const RECEIPT_TONE: Record<Receipt["status"], "warn" | "info" | "ok"> = { รอมอบหมาย: "warn", รอสร้างใบเบิก: "info", ใช้แล้ว: "ok" };

export default function ExScreen({
  section,
  onOpenSection,
  readReceipt,
}: {
  section?: string;
  onOpenSection?: (index: number) => void;
  /** Handed in by the product (same-origin address). A project's preview uses the module's own reader. */
  readReceipt?: ReceiptReader;
}) {
  const tab = section && TABS.includes(section) ? section : undefined;
  useData();
  const [actingId, setActingId] = useState(1);
  const [form, setForm] = useState<FormState | null>(null);
  const [viewing, setViewing] = useState<Receipt | null>(null);
  const me = employeeOf(actingId);

  const openClaim = (c: Claim) => setForm({ key: Date.now(), draft: claimToDraft(c), claim: c });
  const claimFromReceipt = (r: Receipt) => {
    const draft = draftOnReceipt(r.no);
    if (draft) openClaim(draft);
    else setForm({ key: Date.now(), draft: draftFromReceipt(r, r.ownerId ?? actingId) });
  };

  const picker = (
    <label className="flex items-center gap-2 text-[12.5px] text-slate-500 dark:text-slate-400">
      ทำรายการในนามของ
      <select className={FIELD + " py-1.5"} value={actingId} onChange={(e) => setActingId(Number(e.target.value))}>
        {EMPLOYEES.filter((e) => e.status !== "ลาออก").map((e) => (
          <option key={e.id} value={e.id}>
            {e.name} · {e.department}
          </option>
        ))}
      </select>
    </label>
  );

  const panels = (
    <>
      {form && (
        <ClaimForm
          key={form.key}
          open
          draft={form.draft}
          claim={form.claim}
          readOnly={form.claim !== undefined && form.claim.status !== "ร่าง"}
          onClose={() => setForm(null)}
        />
      )}
      <DetailModal open={viewing !== null} title={viewing ? `ใบเสร็จ ${viewing.no}` : ""} onClose={() => setViewing(null)}>
        {viewing && <ReceiptView receipt={viewing} highlight={viewing.reading?.needsReview ?? []} />}
      </DetailModal>
    </>
  );

  const doors = (
    <div hidden data-fitt-index>
      <button data-fitt-screen="ภาพรวมการเบิกค่าใช้จ่าย" />
      <button data-fitt-screen="ใบเบิกค่าใช้จ่าย" />
      <button
        data-fitt-screen="ตรวจและส่งใบเบิก"
        data-fitt-modal
        onClick={() => {
          const r = receiptsOf(actingId).find((x) => x.status === "รอสร้างใบเบิก");
          if (r) claimFromReceipt(r);
        }}
      />
      <button data-fitt-screen="ดูใบเสร็จ" data-fitt-modal onClick={() => setViewing(receiptsOf(actingId)[0] ?? null)} />
    </div>
  );

  if (!tab) {
    return (
      <>
        <Overview me={actingId} picker={picker} onOpenSection={onOpenSection} onOpenClaim={openClaim} onClaimFromReceipt={claimFromReceipt} />
        {panels}
        {doors}
      </>
    );
  }

  const mine = claimsOf(actingId);
  return (
    <div>
      <PageHead
        title="เบิกค่าใช้จ่าย"
        meta={`${tab} · ${me.name} · ใบเบิก ${mine.length} ใบ · ข้อมูล ณ ${TODAY}`}
        right={<div className="flex flex-wrap items-center gap-2">{picker}</div>}
      />
      {tab === "ใบเบิกค่าใช้จ่าย" && <ClaimsSection actingId={actingId} onOpen={openClaim} onNew={() => onOpenSection?.(1)} />}
      {tab === "กล่องรับใบเสร็จ" && (
        <InboxSection actingId={actingId} onView={setViewing} onClaim={claimFromReceipt} onOpenClaim={openClaim} onUpload={() => onOpenSection?.(2)} />
      )}
      {tab === "อ่านใบเสร็จด้วย AI" && <ReadSection actingId={actingId} readReceipt={readReceipt ?? aiReader} onClaim={(draft) => setForm({ key: Date.now(), draft })} />}
      {tab === "ช่องทาง LINE และอีเมล" && <IntakeSection actingId={actingId} />}
      {panels}
      {doors}
    </div>
  );
}

/* ---------------------------------------------------------------- overview */

function Overview({
  me,
  picker,
  onOpenSection,
  onOpenClaim,
  onClaimFromReceipt,
}: {
  me: number;
  picker: ReactNode;
  onOpenSection?: (index: number) => void;
  onOpenClaim: (c: Claim) => void;
  onClaimFromReceipt: (r: Receipt) => void;
}) {
  const person = employeeOf(me);
  const mine = claimsOf(me);
  const sum = (cs: Claim[]) => bahtOf(cs.reduce((n, c) => n + c.totalSatang, 0));
  const by = (s: Claim["status"]) => mine.filter((c) => c.status === s);
  const waitingReceipts = receiptsOf(me).filter((r) => r.status === "รอสร้างใบเบิก");
  const linked = LINE_LINKED.includes(me);

  return (
    <div>
      <PageHead
        title="ภาพรวมการเบิกค่าใช้จ่าย"
        meta={`${person.name} · ${person.department} · ข้อมูล ณ ${TODAY}`}
        right={
          <div className="flex flex-wrap items-center gap-2">
            {picker}
            {onOpenSection && (
              <Button variant="primary" icon={<ScanText size={15} />} onClick={() => onOpenSection(2)}>
                อ่านใบเสร็จด้วย AI
              </Button>
            )}
          </div>
        }
      />
      <Reveal>
        <StatStrip
          title={`ใบเบิกของ${person.name}`}
          icon={<Wallet size={15} />}
          cells={[
            { icon: <FilePen size={15} />, label: "ฉบับร่าง", value: by("ร่าง").length, sub: `${sum(by("ร่าง"))} บาท`, tone: "warn" },
            { icon: <Clock size={15} />, label: "รอฝ่ายบัญชีอนุมัติ", value: by("รออนุมัติ").length, sub: `${sum(by("รออนุมัติ"))} บาท`, tone: "info" },
            { icon: <Sparkles size={15} />, label: "อนุมัติแล้ว", value: by("อนุมัติแล้ว").length, sub: `${sum(by("อนุมัติแล้ว"))} บาท`, tone: "ok" },
            { icon: <Inbox size={15} />, label: "ใบเสร็จยังไม่ได้เบิก", value: waitingReceipts.length, sub: "รอสร้างใบเบิก" },
          ]}
        />
      </Reveal>

      <div className="mt-3 grid gap-3 xl:grid-cols-3">
        <Card
          className="xl:col-span-2"
          title="ใบเบิกล่าสุด"
          action={
            onOpenSection && (
              <Button variant="ghost" icon={<ArrowRight size={14} />} onClick={() => onOpenSection(0)}>
                ดูทั้งหมด
              </Button>
            )
          }
        >
          <div className="px-4 py-3">
            {mine.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-slate-400">ยังไม่มีใบเบิก — เริ่มจากอ่านใบเสร็จด้วย AI</p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {mine.slice(0, 5).map((c) => (
                  <li key={c.no}>
                    <button
                      onClick={() => onOpenClaim(c)}
                      className="flex w-full items-center gap-3 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    >
                      <ReceiptText size={16} className="shrink-0 text-slate-400" />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13.5px] font-medium text-slate-800 dark:text-slate-100">
                          {c.no} · {c.merchant || "ยังไม่ระบุร้านค้า"}
                        </div>
                        <div className="truncate text-[12px] text-slate-500 dark:text-slate-400">
                          {c.category || "ยังไม่เลือกหมวด"} · {c.purpose || "ยังไม่ระบุวัตถุประสงค์"}
                        </div>
                      </div>
                      <span className="text-[13px] font-semibold tabular-nums text-slate-900 dark:text-slate-50">{bahtOf(c.totalSatang)}</span>
                      <Badge tone={STATUS_TONE[c.status]} dot>
                        {c.status}
                      </Badge>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>

        <div className="space-y-3">
          <Card title="ใบเสร็จที่ยังไม่ได้เบิก">
            <div className="px-4 py-3">
              {waitingReceipts.length === 0 ? (
                <p className="py-4 text-center text-[13px] text-slate-400">ไม่มีใบเสร็จค้าง</p>
              ) : (
                <ul className="space-y-2">
                  {waitingReceipts.slice(0, 4).map((r) => (
                    <li key={r.no} className="flex items-center gap-3">
                      <ReceiptThumb receipt={r} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] text-slate-800 dark:text-slate-100">{r.reading?.merchant || r.file.name}</div>
                        <div className="text-[11.5px] text-slate-500">
                          {r.channel} · {r.reading ? `${bahtOf(r.reading.totalSatang)} บาท` : "ยังไม่ได้อ่าน"}
                        </div>
                      </div>
                      <Button variant="secondary" onClick={() => onClaimFromReceipt(r)}>
                        เบิก
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Card>
          <Card
            title={
              <span className="flex items-center gap-2">
                <MessageCircle size={15} className="text-emerald-500" />
                LINE ของ{person.nickname || person.name}
              </span>
            }
          >
            <div className="px-4 py-3">
              <p className="text-[13px] text-slate-600 dark:text-slate-300">
                {linked ? "เชื่อมแล้ว ส่งรูปใบเสร็จเข้า LINE ของบริษัทได้เลย" : "ยังไม่ได้เชื่อมบัญชี LINE จึงส่งใบเสร็จทาง LINE ไม่ได้"}
              </p>
              {onOpenSection && (
                <Button variant="ghost" icon={<ArrowRight size={14} />} onClick={() => onOpenSection(3)} className="mt-2">
                  ช่องทาง LINE และอีเมล
                </Button>
              )}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- claims */

const STATUS_FILTER = ["ทั้งหมด", "ร่าง", "รออนุมัติ", "อนุมัติแล้ว"];
const WHO_FILTER = ["ของฉัน", "ทุกคน"];

function ClaimsSection({ actingId, onOpen, onNew }: { actingId: number; onOpen: (c: Claim) => void; onNew: () => void }) {
  const [status, setStatus] = useState("ทั้งหมด");
  const [who, setWho] = useState("ของฉัน");
  const pool = claimsOf(who === "ของฉัน" ? actingId : undefined);
  const rows = pool.filter((c) => status === "ทั้งหมด" || c.status === status);
  const counts = Object.fromEntries(STATUS_FILTER.map((s) => [s, s === "ทั้งหมด" ? pool.length : pool.filter((c) => c.status === s).length]));

  const columns: Column<Claim>[] = [
    {
      key: "no",
      header: "เลขที่",
      width: "13%",
      sort: (a, b) => a.no.localeCompare(b.no),
      cell: (c) => <span className="font-medium tabular-nums">{c.no}</span>,
    },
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
      key: "date",
      header: "วันที่ตามใบเสร็จ",
      width: "12%",
      sort: (a, b) => a.date.localeCompare(b.date),
      cell: (c) => <span className="tabular-nums">{c.date || "—"}</span>,
    },
    {
      key: "what",
      header: "ร้านค้า / วัตถุประสงค์",
      cell: (c) => (
        <div className="min-w-0">
          <div className="truncate text-[13px]">{c.merchant || "—"}</div>
          <div className="truncate text-[11.5px] text-slate-500">{c.purpose || "ยังไม่ระบุ"}</div>
        </div>
      ),
    },
    { key: "cat", header: "หมวด", width: "15%", cell: (c) => <span className="text-[12.5px]">{c.category || "—"}</span> },
    {
      key: "total",
      header: "ยอดรวม (บาท)",
      align: "right",
      width: "12%",
      sort: (a, b) => a.totalSatang - b.totalSatang,
      cell: (c) => <span className="font-medium tabular-nums">{bahtOf(c.totalSatang)}</span>,
    },
    {
      key: "status",
      header: "สถานะ",
      width: "11%",
      cell: (c) => (
        <Badge tone={STATUS_TONE[c.status]} dot>
          {c.status}
        </Badge>
      ),
    },
  ];

  return (
    <DataTable
      rows={rows}
      columns={columns}
      getId={(c) => c.no}
      onOpen={onOpen}
      empty="ไม่มีใบเบิกตามเงื่อนไข"
      toolbar={
        <div className="flex flex-wrap items-center gap-2">
          <Segmented options={WHO_FILTER} value={who} onChange={setWho} />
          <Segmented options={STATUS_FILTER} value={status} onChange={setStatus} counts={counts} />
          <Button variant="primary" icon={<FilePlus2 size={15} />} onClick={onNew}>
            สร้างใบเบิกจากใบเสร็จ
          </Button>
        </div>
      }
    />
  );
}

/* ---------------------------------------------------------------- inbox */

const CHANNEL_FILTER = ["ทั้งหมด", "อัปโหลด", "LINE", "อีเมล"];

function InboxSection({
  actingId,
  onView,
  onClaim,
  onOpenClaim,
  onUpload,
}: {
  actingId: number;
  onView: (r: Receipt) => void;
  onClaim: (r: Receipt) => void;
  onOpenClaim: (c: Claim) => void;
  onUpload: () => void;
}) {
  const [channel, setChannel] = useState("ทั้งหมด");
  const all = receiptsOf(actingId);
  const rows = all.filter((r) => channel === "ทั้งหมด" || r.channel === channel);
  const counts = Object.fromEntries(CHANNEL_FILTER.map((c) => [c, c === "ทั้งหมด" ? all.length : all.filter((r) => r.channel === c).length]));

  return (
    <Card
      title={`กล่องรับใบเสร็จของ${employeeOf(actingId).name}`}
      subtitle="ใบเสร็จจากไฟล์ในเครื่อง LINE และอีเมล รวมอยู่ที่เดียว"
      action={
        <div className="flex flex-wrap items-center gap-2">
          <Segmented options={CHANNEL_FILTER} value={channel} onChange={setChannel} counts={counts} />
          <Button variant="primary" icon={<FileUp size={15} />} onClick={onUpload}>
            อัปโหลดใบเสร็จ
          </Button>
        </div>
      }
    >
      <div className="px-4 py-3">
        {rows.length === 0 ? (
          <p className="py-8 text-center text-[13px] text-slate-400">ยังไม่มีใบเสร็จในช่องทางนี้</p>
        ) : (
          <ul className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((r) => {
              const used = claimsOnReceipt(r.no).find((c) => c.status !== "ร่าง");
              const draft = draftOnReceipt(r.no);
              return (
                <li key={r.no} className="flex flex-wrap items-center gap-3 py-3">
                  <button onClick={() => onView(r)} title="ดูใบเสร็จ">
                    <ReceiptThumb receipt={r} />
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-[13.5px] font-medium text-slate-800 dark:text-slate-100">{r.reading?.merchant || r.file.name}</span>
                      <Badge tone="idle">{r.channel}</Badge>
                      <Badge tone={RECEIPT_TONE[r.status]} dot>
                        {r.status}
                      </Badge>
                    </div>
                    <div className="mt-0.5 text-[12px] text-slate-500 dark:text-slate-400">
                      {r.no} · รับเมื่อ {r.receivedAt}
                      {r.reading ? ` · ยอดตามใบเสร็จ ${bahtOf(r.reading.totalSatang)} บาท` : " · ยังไม่ได้อ่าน"}
                      {r.assignedBy ? ` · มอบหมายโดย ${r.assignedBy}` : ""}
                    </div>
                    {(r.reading?.needsReview.length ?? 0) > 0 && (
                      <div className="mt-1 flex items-center gap-1 text-[11.5px] text-amber-700 dark:text-amber-300">
                        <TriangleAlert size={12} />
                        ตรวจทาน: {r.reading!.needsReview.map((f) => REVIEW_LABEL[f] ?? f).join(", ")}
                      </div>
                    )}
                  </div>
                  {used ? (
                    <Button variant="ghost" icon={<ReceiptText size={14} />} onClick={() => onOpenClaim(used)}>
                      ดูใบเบิก {used.no}
                    </Button>
                  ) : (
                    <Button variant={draft ? "secondary" : "primary"} icon={<PenLine size={14} />} onClick={() => onClaim(r)}>
                      {draft ? `เปิดฉบับร่าง ${draft.no}` : "สร้างใบเบิก"}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Card>
  );
}

/* ---------------------------------------------------------------- reading */

type Picked = { kind: "file"; file: File; url: string; fingerprint: string; preview: Receipt } | { kind: "sample"; id: SampleId; preview: Receipt };

type Failure = { reason: ReaderFailure; message: string; retryAfter?: number };

const waitText = (seconds?: number) =>
  seconds === undefined
    ? ""
    : seconds >= 3600
      ? ` (ลองใหม่ได้ในอีกประมาณ ${Math.ceil(seconds / 3600)} ชั่วโมง)`
      : ` (ลองใหม่ได้ในอีกประมาณ ${Math.max(1, Math.ceil(seconds / 60))} นาที)`;

const RETRYABLE: Failure["reason"][] = ["TIMEOUT", "FAILED", "RATE"];

function ReadSection({ actingId, readReceipt, onClaim }: { actingId: number; readReceipt: ReceiptReader; onClaim: (d: ClaimDraft) => void }) {
  const [picked, setPicked] = useState<Picked | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Reading | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [dragging, setDragging] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const reset = () => {
    setResult(null);
    setFailure(null);
    setProblem(null);
  };

  const pickFile = async (file: File | undefined) => {
    if (!file) return;
    reset();
    const why = fileProblem(file.type, file.size);
    if (why) {
      setProblem(why);
      setPicked(null);
      return;
    }
    const url = URL.createObjectURL(file);
    const fingerprint = await fingerprintOf(await file.arrayBuffer());
    const preview: Receipt = {
      no: "ใหม่",
      file: { name: file.name, type: file.type, size: file.size, url },
      fingerprint,
      channel: "อัปโหลด",
      ownerId: actingId,
      status: "รอสร้างใบเบิก",
      receivedAt: TODAY,
    };
    setPicked({ kind: "file", file, url, fingerprint, preview });
  };

  const pickSample = (id: SampleId) => {
    reset();
    const s = SAMPLES[id];
    setPicked({
      kind: "sample",
      id,
      preview: {
        no: "ตัวอย่าง",
        file: { ...s.file },
        fingerprint: s.fingerprint,
        channel: "อัปโหลด",
        ownerId: actingId,
        status: "รอสร้างใบเบิก",
        receivedAt: TODAY,
        reading: s.reading,
      },
    });
  };

  const read = async () => {
    if (!picked) return;
    setFailure(null);
    if (picked.kind === "sample") {
      setResult(SAMPLES[picked.id].reading);
      return;
    }
    setBusy(true);
    try {
      const answer = await readReceipt(picked.file);
      if (answer.ok) setResult(answer.reading);
      else setFailure({ reason: answer.reason, message: answer.message, retryAfter: answer.retryAfter });
    } finally {
      setBusy(false);
    }
  };

  /** Keep the receipt, with its reading if there is one, and open the claim on it. */
  const makeClaim = (withReading: boolean) => {
    if (!picked) return;
    const receipt =
      picked.kind === "sample"
        ? receiveSample(actingId, picked.id, "อัปโหลด")
        : receiveUpload(actingId, { name: picked.file.name, type: picked.file.type, size: picked.file.size, url: picked.url }, picked.fingerprint);
    if (picked.kind === "file" && withReading && result) setReading(receipt.no, result);
    onClaim(draftFromReceipt(receiptOf(receipt.no), actingId));
    setPicked(null);
    reset();
  };

  const twin = picked ? sentClaimOnFingerprint(picked.preview.fingerprint) : undefined;

  return (
    <div className="grid gap-3 xl:grid-cols-2">
      <Card title="เลือกใบเสร็จ" subtitle="ไฟล์ PDF, JPG หรือ PNG ไม่เกิน 10 MB หรือลองใบเสร็จตัวอย่าง">
        <div className="px-4 py-3">
          <div className="space-y-3">
            {/* Outside the drop box: a click on the input must not bubble back into the box and click it again. */}
            <input
              ref={input}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              className="hidden"
              onChange={(e) => {
                void pickFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <div
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  input.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                void pickFile(e.dataTransfer.files[0]);
              }}
              onClick={() => input.current?.click()}
              className={
                "flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed px-4 py-7 text-center transition " +
                (dragging
                  ? "border-violet-400 bg-violet-50 dark:bg-violet-500/10"
                  : "border-slate-200 hover:border-violet-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800/40")
              }
            >
              <FileUp size={22} className="text-violet-500" />
              <div className="text-[13.5px] font-medium text-slate-700 dark:text-slate-200">คลิกเลือกไฟล์จากเครื่อง หรือลากไฟล์มาวางที่นี่</div>
              <div className="text-[12px] text-slate-500">PDF, JPG, JPEG, PNG · ไม่เกิน 10 MB</div>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-slate-500">
              หรือใบเสร็จตัวอย่าง:
              {(Object.keys(SAMPLES) as SampleId[]).map((id) => (
                <Button key={id} variant="secondary" onClick={() => pickSample(id)}>
                  {SAMPLES[id].title}
                </Button>
              ))}
            </div>
            {problem && <Note tone="bad">{problem}</Note>}
            {picked && (
              <>
                <div className="h-[460px]">
                  <ReceiptView key={picked.preview.file.name + picked.preview.fingerprint} receipt={picked.preview} />
                </div>
                <div className="text-[12px] text-slate-500 dark:text-slate-400">
                  {picked.preview.file.name} · {fileSizeText(picked.preview.file.size)} · {picked.kind === "file" ? "ไฟล์จากในเครื่อง" : "ใบเสร็จตัวอย่าง"}
                </div>
                {twin && (
                  <Note tone="warn">
                    ใบเสร็จนี้เคยเบิกแล้วในใบเบิก <strong>{twin.no}</strong> ({twin.status}) — ส่งเบิกซ้ำไม่ได้
                  </Note>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="primary"
                    icon={busy ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
                    onClick={() => void read()}
                    disabled={busy}
                  >
                    {busy ? "กำลังอ่าน… อาจใช้เวลาถึง 2 นาที" : picked.kind === "sample" ? "อ่านใบเสร็จตัวอย่าง" : "อ่านด้วย AI"}
                  </Button>
                  {picked.kind === "file" && (
                    <Button variant="secondary" icon={<PenLine size={15} />} onClick={() => makeClaim(false)} disabled={busy}>
                      กรอกเอง
                    </Button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </Card>

      <Card title="ผลการอ่าน" subtitle="อ่านด้วยบริการ AI Document ผ่าน FITT Builder วันละไม่เกิน 20 ใบต่อเครื่อง">
        <div className="px-4 py-3">
          {failure && (
            <div className="space-y-2">
              <Note tone={"bad"}>
                {failure.message}
                {waitText(failure.retryAfter)}
              </Note>
              <div className="flex flex-wrap gap-2">
                {RETRYABLE.includes(failure.reason) && (
                  <Button variant="secondary" icon={<RefreshCw size={15} />} onClick={() => void read()} disabled={busy}>
                    ลองอีกครั้ง
                  </Button>
                )}
                {picked?.kind === "file" && (
                  <Button variant="secondary" icon={<PenLine size={15} />} onClick={() => makeClaim(false)}>
                    กรอกเอง
                  </Button>
                )}
              </div>
            </div>
          )}
          {!failure && !result && <p className="py-10 text-center text-[13px] text-slate-400">เลือกใบเสร็จแล้วกดอ่าน ผลจะแสดงที่นี่</p>}
          {result && <ReadingResult reading={result} onClaim={() => makeClaim(true)} />}
        </div>
      </Card>
    </div>
  );
}

function ReadingResult({ reading, onClaim }: { reading: Reading; onClaim: () => void }) {
  const [raw, setRaw] = useState(false);
  const cell = (label: string, value: string, flag?: string) => (
    <div className="rounded-xl bg-slate-50 px-3 py-2 dark:bg-slate-800/50">
      <div className="text-[11.5px] text-slate-500 dark:text-slate-400">{label}</div>
      <div className="flex items-center gap-1.5 text-[13.5px] font-medium text-slate-900 dark:text-slate-50">
        {value || <span className="text-slate-400">อ่านไม่ได้</span>}
        {flag && reading.needsReview.includes(flag) && <TriangleAlert size={13} className="text-amber-500" />}
      </div>
    </div>
  );
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {reading.origin === "AI" ? (
          <Badge tone="accent" icon={<Sparkles size={12} />}>
            อ่านด้วย AI
          </Badge>
        ) : (
          <Badge tone="idle">ผลอ่านตัวอย่าง</Badge>
        )}
        {reading.requestId && <span className="text-[11.5px] text-slate-500">รหัสคำขอ {reading.requestId}</span>}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {cell("ร้านค้า", reading.merchant, "merchant")}
        {cell("เลขที่ใบเสร็จ", reading.receiptNo)}
        {cell("วันที่", reading.date, "date")}
        {cell("ยอดชำระสุทธิ (บาท)", bahtOf(reading.totalSatang), "total")}
      </div>
      {suggestCategory(reading) && (
        <p className="flex items-center gap-1.5 text-[12.5px] text-slate-600 dark:text-slate-300">
          <Sparkles size={13} className="text-violet-500" />
          หมวดค่าใช้จ่ายจากรายการในใบเสร็จ:
          <span className="font-semibold text-slate-900 dark:text-slate-50">{suggestCategory(reading)}</span>
          — ใส่ให้ในใบเบิก เปลี่ยนได้
        </p>
      )}
      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
        <table className="w-full text-[13px]">
          <thead className="bg-slate-50 text-left text-[11.5px] text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
            <tr>
              <th className="px-3 py-2">รายการ</th>
              <th className="px-2 py-2 text-right">จำนวน</th>
              <th className="px-2 py-2 text-right">ราคาต่อหน่วย</th>
              <th className="px-3 py-2 text-right">รวม</th>
            </tr>
          </thead>
          <tbody>
            {reading.items.map((it, i) => (
              <tr key={i} className="border-t border-slate-100 dark:border-slate-800">
                <td className="px-3 py-1.5">{it.name || "—"}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{it.qty}</td>
                <td className="px-2 py-1.5 text-right tabular-nums">{bahtOf(it.unitSatang)}</td>
                <td className="px-3 py-1.5 text-right tabular-nums">{bahtOf(it.amountSatang)}</td>
              </tr>
            ))}
            {reading.items.length === 0 && (
              <tr>
                <td colSpan={4} className="px-3 py-3 text-center text-slate-400">
                  ไม่พบรายการในใบเสร็จ
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {reading.extra.length > 0 && (
        <div className="rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-800">
          <div className="mb-1 text-[12px] font-semibold text-slate-700 dark:text-slate-200">ข้อมูลเพิ่มเติมบนใบเสร็จ</div>
          {reading.extra.map((f, i) => (
            <div key={i} className="flex justify-between gap-3 text-[12.5px]">
              <span className="text-slate-500">
                {f.section ? `${f.section} · ` : ""}
                {f.label}
              </span>
              <span className="text-slate-800 dark:text-slate-100">{f.value}</span>
            </div>
          ))}
        </div>
      )}
      {reading.needsReview.length > 0 && (
        <Note tone="warn">ควรตรวจทาน: {reading.needsReview.map((f) => REVIEW_LABEL[f] ?? f).join(", ")} — ระบบจะไฮไลต์ช่องเหล่านี้ในฟอร์มใบเบิก</Note>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" icon={<Send size={15} />} onClick={onClaim}>
          สร้างใบเบิกจากผลอ่าน
        </Button>
        {reading.raw !== undefined && (
          <Button variant="ghost" icon={<Braces size={15} />} onClick={() => setRaw((x) => !x)}>
            {raw ? "ซ่อนข้อมูลดิบ" : "ดูข้อมูลดิบ"}
          </Button>
        )}
      </div>
      {raw && reading.raw !== undefined && (
        <pre className="max-h-72 overflow-auto rounded-xl bg-slate-900 p-3 text-[11.5px] leading-relaxed text-slate-100">
          {JSON.stringify(reading.raw, null, 2)}
        </pre>
      )}
    </div>
  );
}
