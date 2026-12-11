import { useMemo, useState } from "react";
import { Download, FileSpreadsheet, Upload } from "lucide-react";
import { Badge, Button, Note } from "../ui";
import { FormModal, Wizard, downloadCsv, notify } from "../kit";
import { parseCsv, unmapped, guessMapping } from "./data";
import type { ImportField, ImportMapping, ImportProblem } from "./data";
import { Pick } from "./docs";

/**
 * นำเข้าจากไฟล์ Excel สามขั้นแบบที่ SME คุ้น: อัปโหลดไฟล์ → จับคู่หัวคอลัมน์ →
 * ตรวจสอบและนำเข้า อ่านได้ทั้ง .xlsx และ .csv โดยไม่ต้องลงโปรแกรมเพิ่ม
 * ใช้ร่วมกันระหว่างสมุดรายชื่อและสินค้า
 */

/* ------------------------------------------------------- reading the file */

const u16 = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8);
const u32 = (b: Uint8Array, i: number) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0;

/** ไฟล์ข้างในไฟล์ zip (xlsx คือ zip ของ XML) — แตกเฉพาะชื่อที่ขอ */
async function unzip(buf: Uint8Array, wanted: (name: string) => boolean): Promise<Map<string, string>> {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (u32(buf, i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("ไฟล์ .xlsx เสียหรือไม่ใช่ไฟล์ Excel");
  const count = u16(buf, eocd + 10);
  let p = u32(buf, eocd + 16);
  const out = new Map<string, string>();
  for (let n = 0; n < count; n++) {
    if (u32(buf, p) !== 0x02014b50) throw new Error("ไฟล์ .xlsx เสียหรือไม่ใช่ไฟล์ Excel");
    const method = u16(buf, p + 10);
    const size = u32(buf, p + 20);
    const nameLen = u16(buf, p + 28);
    const next = p + 46 + nameLen + u16(buf, p + 30) + u16(buf, p + 32);
    const name = new TextDecoder().decode(buf.subarray(p + 46, p + 46 + nameLen));
    const local = u32(buf, p + 42);
    p = next;
    if (!wanted(name)) continue;
    const start = local + 30 + u16(buf, local + 26) + u16(buf, local + 28);
    const raw = buf.slice(start, start + size);
    const bytes = method === 0 ? raw : new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer());
    out.set(name, new TextDecoder().decode(bytes));
  }
  return out;
}

/** "AB12" → 27 (ลำดับคอลัมน์เริ่ม 0) */
const columnOf = (ref: string) => [...ref.replace(/\d+/g, "")].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;

/** แผ่นงานแรกของไฟล์ .xlsx เป็นตาราง ข้อความตามที่เห็นใน Excel */
async function readXlsx(buf: Uint8Array): Promise<string[][]> {
  const files = await unzip(buf, (n) => n === "xl/workbook.xml" || n === "xl/_rels/workbook.xml.rels" || n === "xl/sharedStrings.xml" || n.startsWith("xl/worksheets/"));
  const xml = (name: string) => new DOMParser().parseFromString(files.get(name) ?? "<x/>", "application/xml");
  const book = xml("xl/workbook.xml");
  const first = book.getElementsByTagName("sheet")[0];
  if (!first) throw new Error("ไม่พบแผ่นงานในไฟล์");
  const rid = first.getAttribute("r:id");
  const rel = [...xml("xl/_rels/workbook.xml.rels").getElementsByTagName("Relationship")].find((r) => r.getAttribute("Id") === rid);
  const target = (rel?.getAttribute("Target") ?? "").replace(/^\/?(xl\/)?/, "");
  const sheet = xml(`xl/${target}`);
  const shared = [...xml("xl/sharedStrings.xml").getElementsByTagName("si")].map((si) => [...si.getElementsByTagName("t")].map((t) => t.textContent ?? "").join(""));
  const rows: string[][] = [];
  for (const r of sheet.getElementsByTagName("row")) {
    const row: string[] = [];
    for (const c of r.getElementsByTagName("c")) {
      const at = columnOf(c.getAttribute("r") ?? "A1");
      const t = c.getAttribute("t");
      const v = c.getElementsByTagName("v")[0]?.textContent ?? "";
      const text = t === "s" ? (shared[Number(v)] ?? "") : t === "inlineStr" ? [...c.getElementsByTagName("t")].map((x) => x.textContent ?? "").join("") : t === "b" ? (v === "1" ? "TRUE" : "FALSE") : v;
      while (row.length < at) row.push("");
      row[at] = text;
    }
    if (row.some((x) => x.trim() !== "")) rows.push(row.map((x) => x ?? ""));
  }
  return rows;
}

/** ตารางจากไฟล์ที่เลือก: .xlsx หรือ .csv */
export async function readSheet(file: File): Promise<string[][]> {
  const name = file.name.toLowerCase();
  if (name.endsWith(".csv")) return parseCsv(await file.text());
  if (name.endsWith(".xlsx")) return readXlsx(new Uint8Array(await file.arrayBuffer()));
  if (name.endsWith(".xls")) throw new Error("ไฟล์ .xls รุ่นเก่าอ่านไม่ได้ เปิดใน Excel แล้วบันทึกเป็น .xlsx หรือ .csv ก่อน");
  throw new Error("ใช้ไฟล์ Excel (.xlsx) หรือ .csv");
}

/* --------------------------------------------------------------- wizard */

export function ImportWizard<T>({
  title,
  fields,
  template,
  sample,
  preview,
  columns,
  onImport,
  onClose,
}: {
  title: string;
  fields: ImportField[];
  /** ชื่อไฟล์แบบฟอร์มที่ดาวน์โหลด */
  template: string;
  /** หัวตารางและแถวตัวอย่างของแบบฟอร์ม */
  sample: string[][];
  preview: (rows: string[][], map: ImportMapping) => { ready: T[]; problems: ImportProblem[] };
  columns: { label: string; cell: (t: T) => string }[];
  onImport: (ready: T[]) => number;
  onClose: () => void;
}) {
  const [rows, setRows] = useState<string[][]>([]);
  const [fileName, setFileName] = useState("");
  const [problem, setProblem] = useState("");
  const [map, setMap] = useState<ImportMapping>({});
  const header = rows[0] ?? [];
  const take = (name: string, table: string[][]) => {
    setFileName(name);
    setRows(table);
    setMap(guessMapping(table[0] ?? [], fields));
    setProblem("");
  };
  const result = useMemo(() => (rows.length ? preview(rows, map) : { ready: [], problems: [] }), [rows, map, preview]);
  const columnOptions = [{ value: "-1", label: "— ไม่นำเข้า —" }, ...header.map((h, i) => ({ value: String(i), label: `${String.fromCharCode(65 + (i % 26))}: ${h || "(ไม่มีหัวคอลัมน์)"}` }))];

  return (
    <FormModal open size="xl" title={title} subtitle="รองรับไฟล์ Excel (.xlsx) และ .csv" onClose={onClose}>
      <Wizard
        doneLabel={`นำเข้า ${result.ready.length} แถว`}
        onCancel={onClose}
        onDone={() => {
          const n = onImport(result.ready);
          notify(`นำเข้าแล้ว ${n} แถว`);
          onClose();
        }}
        steps={[
          {
            title: "อัปโหลดไฟล์",
            validate: (): Record<string, string> => (rows.length >= 2 ? {} : { file: "เลือกไฟล์ที่มีหัวตารางและข้อมูลอย่างน้อยหนึ่งแถว" }),
            render: (errors) => (
              <div className="space-y-4 text-[13px]">
                <ol className="grid gap-3 sm:grid-cols-2">
                  <li className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                    <p className="font-semibold">ขั้นตอนที่ 1 เลือกแบบฟอร์ม</p>
                    <p className="mb-2 text-slate-500">ใช้ไฟล์ของคุณเองได้ หรือดาวน์โหลดแบบฟอร์มที่มีหัวตารางและตัวอย่าง</p>
                    <Button variant="secondary" icon={<Download size={14} />} onClick={() => downloadCsv(template, sample[0], sample.slice(1))}>
                      ดาวน์โหลดแบบฟอร์ม
                    </Button>
                  </li>
                  <li className="rounded-xl border border-slate-200 p-3 dark:border-slate-700">
                    <p className="font-semibold">ขั้นตอนที่ 2 เลือกไฟล์นำเข้า</p>
                    <p className="mb-2 text-slate-500">.xlsx หรือ .csv ไม่เกิน 5 MB ระบบอ่านแผ่นงานแรก</p>
                    <div className="flex flex-wrap gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3.5 py-2 font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">
                        <Upload size={14} />
                        เลือกไฟล์
                        <input
                          type="file"
                          accept=".xlsx,.csv,.xls"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = "";
                            if (!file) return;
                            if (file.size > 5 * 1024 * 1024) return setProblem("ไฟล์ต้องไม่เกิน 5 MB");
                            try {
                              take(file.name, await readSheet(file));
                            } catch (err) {
                              setProblem((err as Error).message);
                            }
                          }}
                        />
                      </label>
                      <Button variant="ghost" onClick={() => take("ข้อมูลตัวอย่าง", sample)}>
                        ลองด้วยข้อมูลตัวอย่าง
                      </Button>
                    </div>
                  </li>
                </ol>
                {fileName && (
                  <p className="flex items-center gap-2 text-slate-600">
                    <FileSpreadsheet size={15} className="text-emerald-600" />
                    {fileName} · {Math.max(0, rows.length - 1)} แถวข้อมูล · {header.length} คอลัมน์
                  </p>
                )}
                {(problem || errors.file) && <Note tone="bad">{problem || errors.file}</Note>}
              </div>
            ),
          },
          {
            title: "จับคู่หัวคอลัมน์",
            validate: (): Record<string, string> => {
              const missing = unmapped(fields, map);
              return missing.length ? { map: missing[0].message } : {};
            },
            render: (errors) => (
              <div className="space-y-3 text-[13px]">
                <p className="text-slate-500">ระบบจับคู่จากชื่อหัวคอลัมน์ให้แล้ว ตรวจและแก้ได้ ช่องที่มี * ต้องจับคู่</p>
                <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
                  {fields.map((f) => (
                    <div key={f.key} className="grid grid-cols-[1fr_1.2fr] items-center gap-2">
                      <span>
                        {f.label}
                        {f.required && <span className="text-rose-600"> *</span>}
                      </span>
                      <Pick value={String(map[f.key] ?? -1)} onChange={(v) => setMap((m) => ({ ...m, [f.key]: Number(v) }))} options={columnOptions} />
                    </div>
                  ))}
                </div>
                {errors.map && <Note tone="bad">{errors.map}</Note>}
              </div>
            ),
          },
          {
            title: "ตรวจสอบและนำเข้า",
            validate: (): Record<string, string> => (result.ready.length ? {} : { ready: "ไม่มีแถวที่พร้อมนำเข้า แก้ไฟล์ตามเหตุผลด้านล่างแล้วเลือกใหม่" }),
            render: (errors) => (
              <div className="space-y-3 text-[13px]">
                <div className="flex flex-wrap gap-2">
                  <Badge tone="ok">พร้อมนำเข้า {result.ready.length} แถว</Badge>
                  {result.problems.length > 0 && <Badge tone="bad">ข้าม {result.problems.length} แถว</Badge>}
                </div>
                {result.problems.length > 0 && (
                  <div className="max-h-40 overflow-y-auto rounded-xl border border-rose-200 bg-rose-50/60 p-3 dark:border-rose-900 dark:bg-rose-950/20">
                    {result.problems.map((p) => (
                      <p key={`${p.row}-${p.message}`} className="text-rose-700 dark:text-rose-300">
                        แถว {p.row}: {p.message}
                      </p>
                    ))}
                  </div>
                )}
                {result.ready.length > 0 && (
                  <div className="max-h-72 overflow-auto rounded-xl border border-slate-200 dark:border-slate-700">
                    <table className="w-full min-w-[640px] text-[12.5px]">
                      <thead className="sticky top-0 bg-slate-50 text-slate-500 dark:bg-slate-800">
                        <tr>
                          {columns.map((c) => (
                            <th key={c.label} className="px-3 py-2 text-left font-medium">
                              {c.label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {result.ready.slice(0, 200).map((t, i) => (
                          <tr key={i}>
                            {columns.map((c) => (
                              <td key={c.label} className="px-3 py-1.5">
                                {c.cell(t)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {errors.ready && <Note tone="bad">{errors.ready}</Note>}
              </div>
            ),
          },
        ]}
      />
    </FormModal>
  );
}
