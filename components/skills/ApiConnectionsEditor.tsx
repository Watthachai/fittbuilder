"use client";

import { useState } from "react";
import { Eye, EyeOff, Loader2, Play, Plus, Trash2 } from "lucide-react";
import { API_METHODS, MAX_CONNECTIONS, type ApiConnection, type ApiEndpoint } from "@/lib/skills/api";
import { connectionsProblem, emptyConnection } from "@/lib/skills/api-editor";

/**
 * The real APIs of a Skill Template (admin form, workspace specialist): address,
 * headers (the key), endpoints — and ลองเรียก, which calls one endpoint through
 * /api/relay/try before anything is saved. See lib/skills/api.ts.
 */

const INPUT =
  "w-full rounded-lg border border-night-edge bg-night/30 px-3 py-2 text-sm text-chalk outline-none focus:border-shine";
const LABEL = "block text-xs font-medium text-chalk-dim";
const SMALL_BTN =
  "inline-flex items-center gap-1 rounded-md border border-night-edge px-2 py-1 text-xs text-chalk-dim hover:border-shine hover:text-chalk disabled:opacity-40";

type Tried = { busy: boolean; text?: string };

export default function ApiConnectionsEditor({
  value,
  onChange,
}: {
  value: ApiConnection[];
  onChange: (next: ApiConnection[]) => void;
}) {
  const problem = value.length ? connectionsProblem(value) : null;
  const set = (i: number, patch: Partial<ApiConnection>) => onChange(value.map((c, j) => (j === i ? { ...c, ...patch } : c)));
  return (
    <div className="space-y-4">
      {value.map((c, i) => (
        <Connection key={i} c={c} set={(patch) => set(i, patch)} remove={() => onChange(value.filter((_, j) => j !== i))} />
      ))}
      <button
        type="button"
        className={SMALL_BTN}
        disabled={value.length >= MAX_CONNECTIONS}
        onClick={() => onChange([...value, emptyConnection(value)])}
      >
        <Plus size={13} /> เพิ่ม API {value.length >= MAX_CONNECTIONS ? `(สูงสุด ${MAX_CONNECTIONS})` : ""}
      </button>
      {problem && <p className="text-xs text-halt">{problem}</p>}
    </div>
  );
}

function Connection({ c, set, remove }: { c: ApiConnection; set: (patch: Partial<ApiConnection>) => void; remove: () => void }) {
  const [shown, setShown] = useState<Record<number, boolean>>({});
  const [tried, setTried] = useState<Record<number, Tried>>({});
  const setHeader = (i: number, patch: Partial<ApiConnection["headers"][number]>) =>
    set({ headers: c.headers.map((h, j) => (j === i ? { ...h, ...patch } : h)) });
  const setEndpoint = (i: number, patch: Partial<ApiEndpoint>) =>
    set({ endpoints: c.endpoints.map((e, j) => (j === i ? { ...e, ...patch } : e)) });

  async function tryIt(i: number) {
    const e = c.endpoints[i];
    setTried((t) => ({ ...t, [i]: { busy: true } }));
    try {
      const res = await fetch("/api/relay/try", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ connection: c, method: e.method, path: e.path }),
      });
      const data = (await res.json().catch(() => null)) as { status?: number; text?: string; error?: string } | null;
      const text = data?.error ? `เรียกไม่สำเร็จ: ${data.error}` : `สถานะ ${data?.status}\n${data?.text ?? ""}`;
      setTried((t) => ({ ...t, [i]: { busy: false, text } }));
      if (!data?.error && data?.status && data.status < 300 && !e.sample && data.text) setEndpoint(i, { sample: data.text });
    } catch {
      setTried((t) => ({ ...t, [i]: { busy: false, text: "เรียกไม่สำเร็จ: เชื่อมต่อไม่ได้" } }));
    }
  }

  return (
    <div className="rounded-xl border border-night-edge bg-night/20 p-3">
      <div className="grid gap-2 sm:grid-cols-[1fr_9rem_auto]">
        <div>
          <label className={LABEL}>ชื่อ API</label>
          <input className={INPUT} value={c.name} placeholder="ระบบ ERP ของลูกค้า" onChange={(e) => set({ name: e.target.value })} />
        </div>
        <div>
          <label className={LABEL}>ชื่อเรียกในโค้ด</label>
          <input className={`${INPUT} font-mono`} value={c.id} onChange={(e) => set({ id: e.target.value.toLowerCase() })} />
        </div>
        <button type="button" className={`${SMALL_BTN} self-end`} onClick={remove} aria-label={`ลบ API ${c.name || c.id}`}>
          <Trash2 size={13} />
        </button>
      </div>
      <label className={`${LABEL} mt-2`}>ที่อยู่ API</label>
      <input className={`${INPUT} font-mono`} value={c.baseUrl} placeholder="https://api.example.com/v1" onChange={(e) => set({ baseUrl: e.target.value })} />

      <p className={`${LABEL} mt-3`}>Header (ใส่กุญแจของ API ที่นี่)</p>
      <p className="mt-0.5 text-[0.6875rem] text-amber-300/90">
        กุญแจจะอยู่ในโค้ดของเดโม ใครเห็นโค้ด ลิงก์แชร์ หรือไฟล์ zip ก็เห็นกุญแจ ใช้กุญแจสำหรับเดโมที่สิทธิ์จำกัด
      </p>
      <div className="mt-1 space-y-1">
        {c.headers.map((h, i) => (
          <div key={i} className="flex gap-1">
            <input className={`${INPUT} w-40 font-mono`} value={h.name} placeholder="x-api-key" onChange={(e) => setHeader(i, { name: e.target.value })} />
            <input
              className={`${INPUT} font-mono`}
              type={shown[i] ? "text" : "password"}
              value={shown[i] ? h.value : h.value ? "••••••••" : ""}
              readOnly={!shown[i]}
              onChange={(e) => setHeader(i, { value: e.target.value })}
            />
            <button type="button" className={SMALL_BTN} onClick={() => setShown((s) => ({ ...s, [i]: !s[i] }))} aria-label="แสดงหรือซ่อนค่า">
              {shown[i] ? <EyeOff size={13} /> : <Eye size={13} />}
            </button>
            <button type="button" className={SMALL_BTN} onClick={() => set({ headers: c.headers.filter((_, j) => j !== i) })} aria-label="ลบ header">
              <Trash2 size={13} />
            </button>
          </div>
        ))}
        <button type="button" className={SMALL_BTN} disabled={c.headers.length >= 10} onClick={() => set({ headers: [...c.headers, { name: "", value: "" }] })}>
          <Plus size={13} /> เพิ่ม header
        </button>
      </div>

      <p className={`${LABEL} mt-3`}>Endpoint</p>
      <div className="mt-1 space-y-2">
        {c.endpoints.map((e, i) => (
          <div key={i} className="rounded-lg border border-night-edge/70 p-2">
            <div className="flex gap-1">
              <select className={`${INPUT} w-28`} value={e.method} onChange={(ev) => setEndpoint(i, { method: ev.target.value as ApiEndpoint["method"] })}>
                {API_METHODS.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
              <input className={`${INPUT} font-mono`} value={e.path} placeholder="/orders" onChange={(ev) => setEndpoint(i, { path: ev.target.value })} />
              <button type="button" className={SMALL_BTN} disabled={tried[i]?.busy || !e.path} onClick={() => void tryIt(i)}>
                {tried[i]?.busy ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />} ลองเรียก
              </button>
              <button type="button" className={SMALL_BTN} onClick={() => set({ endpoints: c.endpoints.filter((_, j) => j !== i) })} aria-label="ลบ endpoint">
                <Trash2 size={13} />
              </button>
            </div>
            <input className={`${INPUT} mt-1`} value={e.description} placeholder="ใช้ทำอะไร ได้อะไรกลับมา" onChange={(ev) => setEndpoint(i, { description: ev.target.value })} />
            <textarea
              className={`${INPUT} mt-1 resize-y font-mono text-xs`}
              rows={2}
              value={e.sample ?? ""}
              placeholder="ตัวอย่างข้อมูลที่ได้กลับมา (JSON) — กดลองเรียกเพื่อเติมให้"
              onChange={(ev) => setEndpoint(i, { sample: ev.target.value || undefined })}
            />
            {tried[i]?.text && <pre className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap rounded bg-night/40 p-2 text-[0.6875rem] text-chalk-dim">{tried[i].text}</pre>}
          </div>
        ))}
        <button
          type="button"
          className={SMALL_BTN}
          disabled={c.endpoints.length >= 30}
          onClick={() => set({ endpoints: [...c.endpoints, { method: "GET", path: "", description: "" }] })}
        >
          <Plus size={13} /> เพิ่ม endpoint
        </button>
      </div>
    </div>
  );
}
