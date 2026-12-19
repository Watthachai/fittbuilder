"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Boxes, ExternalLink, Link2, Loader2, Lock, LockOpen, Pencil, Plus, Rocket, ShieldCheck, Sparkles, Unlink } from "lucide-react";
import { useIsAdmin } from "@/lib/useIsAdmin";
import { confirm, promptText } from "@/lib/confirm";
import { toast } from "@/lib/toast";
import { phaseLabel, type PhaseId } from "@/lib/phases";
import { canUnlink, sendMode, type ModuleKind } from "@/lib/systems";
import { addNewModule, getSystem, linkExisting, markCrnOwned, renameSystem, shownDate, unlinkModule } from "@/lib/systems-client";
import type { SystemModuleView, SystemView } from "@/lib/systems-client";
import LinkProjectDialog from "./LinkProjectDialog";

/**
 * One customer's system: the module menu the Code Runner will build, in order.
 * A-01 and A-02 are standard parts every system gets; B-xx are the projects
 * joined to it. The team adds and links modules here; everyone in the workspace
 * can see where each one stands.
 */

const STANDARD = [
  { code: "A-01", name: "เมนูเลือกโมดูล", note: "หน้าแรกของระบบ แสดงโมดูลทั้งหมดตามลำดับรหัส" },
  { code: "A-02", name: "ผู้ใช้และสิทธิ์", note: "กำหนดสิทธิ์ดู เพิ่ม แก้ไข ลบ แยกตามโมดูล" },
];

const ROW = "grid grid-cols-[64px_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3 sm:grid-cols-[72px_minmax(0,1fr)_minmax(0,220px)_auto]";

function SendState({ system, m }: { system: SystemView; m: SystemModuleView }) {
  if (m.crnOwned) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[0.75rem] text-amber-300" title="โค้ดจริงอยู่ที่ Code Runner แล้ว แก้ผ่านคำขอแก้ไขของ FITTCORE">
        <Lock size={12} /> ดูแลที่ Code Runner · ไม่ส่งจาก FITT Builder
      </span>
    );
  }
  if (m.sent) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[0.75rem] text-emerald-300">
        <Rocket size={12} /> ส่งแล้ว{m.sentAt ? ` · ${shownDate(m.sentAt)}` : ""}
      </span>
    );
  }
  const mode = sendMode({ ...system, modules: system.modules }, m.projectId);
  return (
    <span className="text-[0.75rem] text-chalk-dim">
      {mode.kind === "blocked" ? `ยังไม่ส่ง · ${mode.reason}` : mode.kind === "system-base" ? "ยังไม่ส่ง · ส่งเป็นโมดูลแรกของระบบ" : "ยังไม่ส่ง · ส่งเพิ่มเข้าระบบได้"}
    </span>
  );
}

export default function SystemPage({ id }: { id: string }) {
  const isTeam = useIsAdmin();
  const [system, setSystem] = useState<SystemView | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [linking, setLinking] = useState(false);

  const load = useCallback(async () => {
    try {
      setSystem(await getSystem(id));
      setError(null);
    } catch (e) {
      setSystem(null);
      setError(e instanceof Error ? e.message : "เปิดระบบไม่ได้");
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Runs one change and says what it did — the message comes from the change, so it can name the code it got. */
  const run = async (work: () => Promise<string>) => {
    setBusy(true);
    try {
      toast.success(await work());
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "ทำรายการไม่สำเร็จ");
    } finally {
      setBusy(false);
    }
  };

  if (system === undefined) {
    return (
      <div className="mx-auto flex max-w-4xl items-center gap-2 px-4 py-16 text-sm text-chalk-dim sm:px-6">
        <Loader2 size={16} className="animate-spin" /> กำลังเปิดระบบ…
      </div>
    );
  }
  if (!system) {
    return (
      <div className="mx-auto max-w-4xl px-4 pt-6 sm:px-6">
        <p className="rounded-xl border border-night-edge bg-night-panel p-4 text-sm text-chalk-dim">{error ?? "ไม่พบระบบ"}</p>
      </div>
    );
  }

  const { nextCode, nextConsultCode } = system;
  const ofKind = (kind: ModuleKind) => system.modules.filter((m) => m.kind === kind);

  const newModule = async (kind: ModuleKind) => {
    const name = await promptText(
      kind === "C"
        ? { title: `เพิ่มโมดูล Consult (${nextConsultCode})`, label: "ชื่อโมดูล", placeholder: "เช่น คู่มืองานขาย", confirmLabel: "สร้างโมดูล" }
        : { title: `เพิ่มโมดูลใหม่ (${nextCode})`, label: "ชื่อโมดูล", placeholder: "เช่น การเงิน", confirmLabel: "สร้างโมดูล" }
    );
    if (!name) return;
    await run(async () => {
      const made = await addNewModule(system.id, name, kind);
      return `เพิ่ม ${made.code} ${name} เข้าระบบแล้ว — กด "เปิด" เพื่อเริ่มทำใน studio`;
    });
  };

  const toggleCrnOwned = async (m: SystemModuleView) => {
    const owned = !m.crnOwned;
    const ok = await confirm(
      owned
        ? {
            title: `${m.code} ${m.name}: ดูแลที่ Code Runner?`,
            message: "ใช้กับโมดูลที่โค้ดจริงก้าวหน้าไปที่ Code Runner แล้ว (คำขอแก้ไขของ FITTCORE หรือรวมโค้ดเอง) ปุ่มส่งของโมดูลนี้จะกดไม่ได้ เพราะการส่งจากต้นแบบใน FITT Builder อาจย้อนงานที่ทำไว้",
            confirmLabel: "ล็อกการส่ง",
          }
        : {
            title: `ปลดล็อกการส่ง ${m.code} ${m.name}?`,
            message: "ส่งจาก FITT Builder ได้อีกครั้ง Code Runner จะแก้โมดูลให้ตรงกับต้นแบบนี้ ทำเมื่อแน่ใจว่าต้นแบบใน FITT Builder ใหม่กว่าโค้ดที่ Code Runner",
            confirmLabel: "ปลดล็อก",
            danger: true,
          }
    );
    if (!ok) return;
    await run(async () => {
      await markCrnOwned(system.id, m.projectId, owned);
      return owned ? `${m.code} ล็อกการส่งแล้ว` : `${m.code} ปลดล็อกการส่งแล้ว`;
    });
  };

  const moduleRow = (m: SystemModuleView) => {
    const why = canUnlink(system, m.projectId);
    return (
      <div key={m.projectId} className={`${ROW} border-b border-night-edge/60`}>
        <span className="font-mono text-sm font-semibold text-shine">{m.code}</span>
        <div className="min-w-0">
          <div className="truncate text-sm text-chalk">{m.name}</div>
          <div className="text-[0.75rem] text-chalk-dim">
            {phaseLabel(m.phase as PhaseId)}
            {m.projectId === system.baseProjectId ? " · โมดูลแรก กำหนดหน้าตาของระบบ" : ""}
          </div>
          <div className="sm:hidden">
            <SendState system={system} m={m} />
          </div>
        </div>
        <div className="hidden sm:block">
          <SendState system={system} m={m} />
        </div>
        <div className="flex items-center gap-1.5">
          <Link
            href={`/project/${m.projectId}`}
            className="inline-flex items-center gap-1 rounded-md border border-night-edge px-2 py-1 text-[0.75rem] text-chalk transition hover:border-shine"
          >
            <ExternalLink size={12} /> เปิด
          </Link>
          {isTeam && (
            <button
              onClick={() => void toggleCrnOwned(m)}
              disabled={busy}
              title={m.crnOwned ? "ปลดล็อกการส่ง (ส่งจาก FITT Builder ได้อีก)" : "ล็อกการส่ง: โค้ดจริงดูแลที่ Code Runner"}
              className={`inline-flex items-center rounded-md border px-2 py-1 transition disabled:opacity-30 ${m.crnOwned ? "border-amber-300/50 text-amber-300 hover:border-amber-200" : "border-night-edge text-chalk-dim hover:border-shine hover:text-chalk"}`}
            >
              {m.crnOwned ? <Lock size={12} /> : <LockOpen size={12} />}
            </button>
          )}
          {isTeam && (
            <button
              onClick={() => void unlink(m)}
              disabled={busy || why !== null}
              title={why ?? "เอาออกจากระบบ"}
              className="inline-flex items-center rounded-md border border-night-edge px-2 py-1 text-chalk-dim transition hover:border-rose-400 hover:text-rose-300 disabled:opacity-30"
            >
              <Unlink size={12} />
            </button>
          )}
        </div>
      </div>
    );
  };

  const emptySlot = (code: string, text: string) => (
    <div className={`${ROW} border-b border-night-edge/60 bg-chalk/[0.02]`}>
      <span className="font-mono text-sm text-chalk-dim/60">{code}</span>
      <div className="flex items-center gap-2 text-sm text-chalk-dim">
        <Sparkles size={13} /> {text}
      </div>
      <span className="hidden sm:block" />
      <span />
    </div>
  );

  const rename = async () => {
    const name = await promptText({ title: "เปลี่ยนชื่อระบบ", label: "ชื่อระบบ", defaultValue: system.name, confirmLabel: "บันทึก" });
    if (!name || name === system.name) return;
    await run(async () => {
      await renameSystem(system.id, name);
      return "เปลี่ยนชื่อระบบแล้ว";
    });
  };

  const unlink = async (m: SystemModuleView) => {
    const ok = await confirm({
      title: `เอา ${m.code} ${m.name} ออกจากระบบ?`,
      message: `โปรเจกต์ยังอยู่เหมือนเดิม แค่ไม่เป็นโมดูลของ ${system.name} แล้ว รหัส ${m.code} จะไม่ถูกนำไปใช้ซ้ำ`,
      confirmLabel: "เอาออก",
      danger: true,
    });
    if (!ok) return;
    await run(async () => {
      await unlinkModule(system.id, m.projectId);
      return `เอา ${m.code} ออกจากระบบแล้ว`;
    });
  };

  return (
    <div className="mx-auto max-w-4xl px-4 pb-16 pt-6 sm:px-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link
            href={`/org/${system.orgId}`}
            className="inline-flex items-center gap-1.5 text-[0.75rem] text-chalk-dim transition hover:text-shine"
          >
            <ArrowLeft size={12} /> workspace ของระบบนี้
          </Link>
          <p className="mt-2 flex items-center gap-1.5 font-mono text-[0.6875rem] uppercase tracking-widest text-chalk-dim">
            <Boxes size={12} /> ระบบของลูกค้า
          </p>
          <h1 className="mt-1 flex items-center gap-2 truncate font-display text-xl font-semibold text-chalk">
            {system.name}
            {isTeam && (
              <button onClick={() => void rename()} title="เปลี่ยนชื่อระบบ" className="text-chalk-dim transition hover:text-shine">
                <Pencil size={14} />
              </button>
            )}
          </h1>
          <p className="mt-1 text-sm text-chalk-dim">
            แต่ละโปรเจกต์คือโมดูลหนึ่งตัว Code Runner รวมทุกโมดูลเป็นระบบเดียว repo เดียว ลูกค้าเห็นเมนูตามลำดับรหัสด้านล่าง
          </p>
        </div>
        {isTeam && (
          <div className="flex flex-wrap gap-2">
            <button
              onClick={() => setLinking(true)}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-night-edge px-3 py-2 font-display text-xs text-chalk transition hover:border-shine disabled:opacity-40"
            >
              <Link2 size={14} /> เชื่อมโปรเจกต์ที่มีอยู่
            </button>
            <button
              onClick={() => void newModule("C")}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-night-edge px-3 py-2 font-display text-xs text-chalk transition hover:border-shine disabled:opacity-40"
            >
              <Plus size={14} /> เพิ่มโมดูล Consult
            </button>
            <button
              onClick={() => void newModule("B")}
              disabled={busy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-shine px-3 py-2 font-display text-xs font-semibold text-night transition hover:brightness-110 disabled:opacity-40"
            >
              <Plus size={14} /> เพิ่มโมดูลใหม่
            </button>
          </div>
        )}
      </div>

      <section className="mt-6 overflow-hidden rounded-xl border border-night-edge bg-night-panel">
        <div className={`${ROW} border-b border-night-edge py-2 font-mono text-[0.625rem] uppercase tracking-widest text-chalk-dim`}>
          <span>รหัส</span>
          <span>โมดูล</span>
          <span className="hidden sm:block">ที่ Code Runner</span>
          <span />
        </div>
        {STANDARD.map((s) => (
          <div key={s.code} className={`${ROW} border-b border-night-edge/60`}>
            <span className="font-mono text-sm text-chalk-dim">{s.code}</span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm text-chalk">
                <ShieldCheck size={13} className="text-chalk-dim" /> {s.name}
              </div>
              <div className="truncate text-[0.75rem] text-chalk-dim">{s.note}</div>
            </div>
            <span className="hidden text-[0.75rem] text-chalk-dim sm:block">มาตรฐาน · สร้างให้ทุกระบบ</span>
            <span />
          </div>
        ))}
        {ofKind("B").map(moduleRow)}
        {emptySlot(nextCode, "ช่องว่าง — เพิ่มโมดูลใหม่ให้ลูกค้าได้")}
        <div className="border-b border-night-edge/60 px-4 pb-1.5 pt-4 font-mono text-[0.625rem] uppercase tracking-widest text-chalk-dim">
          Consult — โมดูลจากทีมที่ปรึกษา ทำงานเหมือนโมดูล B แสดงต่อท้ายในเมนูของลูกค้า
        </div>
        {ofKind("C").map(moduleRow)}
        {emptySlot(nextConsultCode, "ช่องว่าง — เพิ่มโมดูล Consult ได้")}
      </section>

      <p className="mt-4 text-[0.75rem] leading-relaxed text-chalk-dim">
        ส่งไป Code Runner จาก studio ของแต่ละโมดูล: {system.modules[0]?.code ?? "B-01"} ส่งก่อนเป็นโมดูลแรก Code Runner สร้างระบบพร้อมเมนู A-01 และสิทธิ์ A-02 จากนั้นโมดูลถัดไป ทั้ง B และ C ส่งเป็น "เพิ่มเข้าระบบ" เข้า repo เดิม โมดูลที่ส่งไปแล้วไม่ถูกเขียนใหม่
      </p>

      {linking && (
        <LinkProjectDialog
          system={system}
          onClose={() => setLinking(false)}
          onPick={(projectId, kind) => {
            setLinking(false);
            void run(async () => `เชื่อมเข้าระบบเป็น ${await linkExisting(system.id, projectId, kind)} แล้ว`);
          }}
        />
      )}
    </div>
  );
}
