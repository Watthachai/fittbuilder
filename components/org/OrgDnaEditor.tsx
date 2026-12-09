"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, FileText, History, Loader2, Paperclip, Quote, Radar, RotateCcw, Save, Sparkles, Trash2, X } from "lucide-react";
import SettingsShell from "@/components/settings/SettingsShell";
import { listCompanyMembers } from "@/lib/company";
import { deleteOrg, getOrg, orgAccess, updateOrgMeta, updateOrgDna, dnaCompleteness } from "@/lib/orgs";
import { ARCHETYPES, DNA_BLOCKS, archetypeMeta } from "@/lib/org-dna";
import { DEFAULT_COLOR, DEFAULT_ICON, WorkspaceIcon } from "@/lib/workspace-style";
import { ATTACHMENT_ACCEPT, fileToAttachment, MAX_ATTACHMENT_BYTES } from "@/lib/attachments";
import { confirm } from "@/lib/confirm";
import { toast } from "@/lib/toast";
import type { ChatAttachmentInput, OrgDna, OrgDnaVersion } from "@/lib/types";
import { listAdvisorReports } from "@/lib/advisor-reports";
import type { AdvisorResult } from "@/lib/org-advisor";
import ColorIconPicker from "./ColorIconPicker";
import DomainSkillStudio from "./DomainSkillStudio";
import OrgModules from "./OrgModules";
import PainPointResult from "./PainPointResult";
import SourceViewer from "./SourceViewer";
import WorkspaceMembers from "./WorkspaceMembers";
import OrgSystems from "./OrgSystems";
import WorkspaceConnections from "./WorkspaceConnections";

const MAX_VERSIONS = 12;

/** DNA without its nested version history (what a snapshot stores). */
function snapshotOf(d: OrgDna): Omit<OrgDna, "versions"> {
  const copy = { ...d };
  delete copy.versions;
  return copy;
}

function makeVersion(snapshot: Omit<OrgDna, "versions">, source: "ai" | "manual"): OrgDnaVersion {
  const id =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `v-${Math.random().toString(36).slice(2)}`;
  return { id, createdAt: new Date().toISOString(), source, snapshot };
}

/** One-line preview of a version for the history list. */
function versionPreview(s: Omit<OrgDna, "versions">): string {
  const arch = archetypeMeta(s.archetype);
  if (arch) return arch.th;
  return (s.decisionRights || s.structure || s.information || s.motivators || "—").slice(0, 60);
}

export default function OrgDnaEditor({ orgId }: { orgId: string }) {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [found, setFound] = useState(true);
  const [name, setName] = useState("");
  const [color, setColor] = useState(DEFAULT_COLOR);
  const [icon, setIcon] = useState(DEFAULT_ICON);
  const [dna, setDna] = useState<OrgDna>({});
  const [paste, setPaste] = useState("");
  const [restored, setRestored] = useState(false);
  const [files, setFiles] = useState<ChatAttachmentInput[]>([]);
  const [drafting, setDrafting] = useState(false);
  const [painBusy, setPainBusy] = useState(false);
  const [painResult, setPainResult] = useState<AdvisorResult | null>(null);
  const [painSavedAt, setPainSavedAt] = useState<string | null>(null);
  const [painApproved, setPainApproved] = useState<Record<number, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [viewer, setViewer] = useState<{ sources: string; highlight?: string } | null>(null);
  const [versionsOpen, setVersionsOpen] = useState(false);
  // Someone else's workspace I read through my company role (migration 0065):
  // its owner's name, or null when it is mine to work in.
  const [readOnlyOwner, setReadOnlyOwner] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const remove = async () => {
    const ok = await confirm({
      title: "ลบ workspace นี้?",
      message: "โปรเจกต์ข้างในจะไม่ถูกลบ แต่จะหลุดออกจาก workspace",
      confirmLabel: "ลบ",
      danger: true,
    });
    if (!ok) return;
    setDeleting(true);
    try {
      await deleteOrg(orgId);
      toast.success("ลบ workspace แล้ว");
      router.push("/");
    } catch (e) {
      toast.error("ลบไม่สำเร็จ", { description: e instanceof Error ? e.message : undefined });
      setDeleting(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const org = await getOrg(orgId);
      if (cancelled) return;
      if (!org) {
        setFound(false);
        setLoading(false);
        return;
      }
      if ((await orgAccess(org)) === "company") {
        const owner = (await listCompanyMembers()).find((m) => m.userId === org.ownerId);
        if (cancelled) return;
        setReadOnlyOwner(owner ? owner.name || owner.email : "คนในบริษัท");
      }
      setName(org.name);
      setColor(org.color || DEFAULT_COLOR);
      setIcon(org.icon || DEFAULT_ICON);
      setDna(org.dna);
      // Bring back the data the DNA was last drafted from (paste + extracted file
      // text are stored together in `sources`) so the user can review/re-draft.
      if (org.dna.sources?.trim()) {
        setPaste(org.dna.sources);
        setRestored(true);
      }
      setLoading(false);
      // Show the workspace's latest shared Pain Point here too — source of
      // truth is the Advisor history table, so this quick lens always matches
      // what the /advisor system shows.
      try {
        const latest = (await listAdvisorReports(orgId)).find((r) => r.kind === "pain_point");
        if (!cancelled && latest && latest.kind === "pain_point") {
          setPainResult(latest.result);
          setPainSavedAt(latest.createdAt);
        }
      } catch {
        // Advisor history unavailable → the hub still works for DNA drafting.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [orgId]);

  const setField = (key: keyof OrgDna, value: string) =>
    setDna((prev) => ({ ...prev, [key]: value }));

  const pickFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    for (const f of Array.from(list)) {
      if (f.size > MAX_ATTACHMENT_BYTES) {
        toast.warning(`ไฟล์ใหญ่เกิน 4MB: ${f.name}`);
        continue;
      }
      try {
        const att = await fileToAttachment(f);
        setFiles((prev) => [...prev, att]);
      } catch (e) {
        // Conversion failures (e.g. legacy .xls) carry a user-facing message.
        toast.warning(e instanceof Error ? e.message : `แนบ "${f.name}" ไม่สำเร็จ`);
      }
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  const draft = async () => {
    if ((!paste.trim() && files.length === 0) || drafting) return;
    setDrafting(true);
    try {
      const res = await fetch("/api/org-dna", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: paste.trim() || undefined, attachments: files }),
      });
      const data = (await res.json()) as { dna?: OrgDna; error?: string };
      if (!res.ok || !data.dna) throw new Error(data.error ?? "ร่างไม่สำเร็จ");
      const ai = data.dna;
      // Fill only empty fields — never clobber what the user already wrote. Keep
      // a block's citation only when we actually used the AI's text for it.
      setDna((prev) => {
        const keep = {
          decisionRights: Boolean(prev.decisionRights?.trim()),
          information: Boolean(prev.information?.trim()),
          motivators: Boolean(prev.motivators?.trim()),
          structure: Boolean(prev.structure?.trim()),
        };
        const next: Omit<OrgDna, "versions"> = {
          decisionRights: keep.decisionRights ? prev.decisionRights : ai.decisionRights,
          information: keep.information ? prev.information : ai.information,
          motivators: keep.motivators ? prev.motivators : ai.motivators,
          structure: keep.structure ? prev.structure : ai.structure,
          archetype: prev.archetype ?? ai.archetype ?? null,
          notes: prev.notes?.trim() ? prev.notes : ai.notes,
          sources: ai.sources || prev.sources,
          cites: {
            decisionRights: keep.decisionRights ? prev.cites?.decisionRights : ai.cites?.decisionRights,
            information: keep.information ? prev.cites?.information : ai.cites?.information,
            motivators: keep.motivators ? prev.cites?.motivators : ai.cites?.motivators,
            structure: keep.structure ? prev.cites?.structure : ai.cites?.structure,
          },
        };
        // Keep this draft as a version the user can revisit/restore.
        const versions = [makeVersion(next, "ai"), ...(prev.versions ?? [])].slice(0, MAX_VERSIONS);
        return { ...next, versions };
      });
      toast.success("AI ร่าง Org DNA — เก็บเป็นเวอร์ชันให้แล้ว", {
        description: "ตรวจและแก้ได้ · กด “ประวัติเวอร์ชัน” เพื่อย้อนดู/กู้คืน · คลิก 📎 ดูที่มา",
      });
    } catch (e) {
      toast.error("ร่าง Org DNA ไม่สำเร็จ", {
        description: e instanceof Error ? e.message : undefined,
      });
    } finally {
      setDrafting(false);
    }
  };

  // Same data hub, quick lens: analyze the provided data for pain points. The
  // run is saved into the Advisor history (advisor_reports) by the API, so it
  // also appears in /advisor with the rest of the team's reports.
  const analyzePain = async () => {
    if ((!paste.trim() && files.length === 0) || painBusy) return;
    setPainBusy(true);
    setPainResult(null);
    setPainApproved({});
    try {
      const res = await fetch("/api/org-advisor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orgId,
          feedback: paste.trim() || undefined,
          attachments: files.length ? files : undefined,
        }),
      });
      const data = (await res.json().catch(() => null)) as
        | { result?: AdvisorResult; savedAt?: string; error?: string }
        | null;
      if (!res.ok || !data?.result) throw new Error(data?.error ?? "วิเคราะห์ไม่สำเร็จ");
      setPainResult(data.result);
      setPainSavedAt(data.savedAt ?? null);
    } catch (e) {
      toast.error("หา Pain Point ไม่สำเร็จ", { description: e instanceof Error ? e.message : undefined });
    } finally {
      setPainBusy(false);
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      await Promise.all([
        updateOrgDna(orgId, dna),
        updateOrgMeta(orgId, { name, color, icon }),
      ]);
      toast.success("บันทึก workspace แล้ว");
    } catch (e) {
      toast.error("บันทึกไม่สำเร็จ", { description: e instanceof Error ? e.message : undefined });
    } finally {
      setSaving(false);
    }
  };

  const restore = (v: OrgDnaVersion) => {
    setDna((prev) => {
      // Snapshot the current state first so a restore is itself undoable.
      const current = makeVersion(snapshotOf(prev), "manual");
      const versions = [current, ...(prev.versions ?? [])].slice(0, MAX_VERSIONS);
      return { ...v.snapshot, versions };
    });
    setVersionsOpen(false);
    toast.success("กู้คืนเวอร์ชันแล้ว", { description: "อย่าลืมกด “บันทึก Org DNA”" });
  };

  if (loading) {
    return (
      <SettingsShell>
        <div className="grid min-h-[60vh] place-items-center text-chalk-dim">
          <Loader2 className="animate-spin" />
        </div>
      </SettingsShell>
    );
  }
  if (!found) {
    return (
      <SettingsShell>
        <div className="grid min-h-[60vh] place-items-center px-6 text-center">
          <p className="font-display text-lg text-chalk">
            ไม่พบ workspace นี้ หรือคุณไม่มีสิทธิ์เข้าถึง
          </p>
        </div>
      </SettingsShell>
    );
  }

  const pct = Math.round(dnaCompleteness(dna) * 100);

  return (
    <SettingsShell>
      <div className="w-full px-8 py-10">

        <div className="mt-5 flex items-center gap-3">
          <span
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl"
            style={{ background: `${color}22`, color }}
          >
            <WorkspaceIcon icon={icon} size={22} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[0.6875rem] uppercase tracking-[0.2em] text-shine">
              ข้อมูล workspace · Org DNA
            </p>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-transparent font-display text-xl font-semibold text-chalk outline-none"
              aria-label="ชื่อ workspace"
            />
          </div>
          {readOnlyOwner === null && (
            <button
              onClick={() => void remove()}
              disabled={deleting}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-night-edge px-3 py-1.5 text-xs text-chalk-dim transition hover:border-halt hover:text-halt disabled:opacity-40"
              title="ลบ workspace นี้"
            >
              {deleting ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
              ลบ workspace
            </button>
          )}
        </div>

        {readOnlyOwner !== null && (
          <p className="mt-4 flex items-start gap-2 rounded-xl border border-shine/30 bg-shine/5 px-4 py-3 text-[0.8125rem] leading-relaxed text-chalk">
            <Eye size={15} className="mt-0.5 shrink-0 text-shine" />
            <span>
              ดูอย่างเดียว — workspace นี้เป็นของ <b>{readOnlyOwner}</b> คุณเปิดดูได้เพราะเป็นผู้ดูแล ผู้อนุมัติ
              หรือผู้ตรวจของบริษัท แต่บันทึกหรือลบไม่ได้
            </span>
          </p>
        )}

        {/* Identity: color + icon */}
        <div className="mt-5 rounded-xl border border-night-edge bg-night-panel p-4">
          <ColorIconPicker color={color} icon={icon} onColor={setColor} onIcon={setIcon} />
        </div>

        {/* What has been built for this workspace, module by module */}
        <OrgModules orgId={orgId} />

        {/* Customer systems: projects joined as modules (linked systems) */}
        <OrgSystems orgId={orgId} />

        {/* Team members + invites */}
        <WorkspaceMembers orgId={orgId} />

        {/* FITT Voice and other apps connected to this person's account */}
        <WorkspaceConnections orgId={orgId} />

        {/* Domain specialist for this workspace */}
        <DomainSkillStudio orgId={orgId} />

        <p className="mt-5 text-sm leading-relaxed text-chalk-dim">
          ใส่ DNA ขององค์กรเพื่อให้ AI ออกแบบ spec และระบบ ให้เข้ากับวิธีทำงานจริงของคุณ —
          ทุกช่องไม่บังคับ ใส่เท่าที่มี
        </p>

        {/* Completeness */}
        <div className="mt-5 flex items-center gap-3">
          <div className="h-2 flex-1 overflow-hidden rounded-full bg-chalk/10">
            <div className="h-full rounded-full bg-shine transition-all" style={{ width: `${pct}%` }} />
          </div>
          <span className="font-mono text-xs text-chalk-dim">{pct}% ครบ</span>
        </div>

        {/* AI draft + pain-point analysis from ONE data hub */}
        <section className="mt-7 rounded-xl border border-night-edge bg-night-panel p-4">
          <p className="font-mono text-[0.6875rem] uppercase tracking-[0.2em] text-shine">ข้อมูลตั้งต้น</p>
          <div className="mt-1 flex items-center gap-2">
            <Sparkles size={18} className="text-shine" />
            <h2 className="font-display text-lg font-semibold text-chalk">ให้ AI ร่างจากข้อมูลที่มี</h2>
          </div>
          <p className="mt-1 text-[0.8125rem] text-chalk-dim">
            วางข้อความ หรืออัปโหลดไฟล์ที่มี — คำอธิบายบริษัท เว็บไซต์ โครงสร้างทีม เอกสาร (PDF/รูป/ข้อความ)
            รวมถึงเสียงจริง (คำบ่นลูกค้า/ฟีดแบ็ก/รีวิว) — จากข้อมูลกองเดียวนี้ AI ช่วยได้ทั้ง{" "}
            <b className="text-chalk">ร่าง Org DNA</b> (4 ฐานราก เติมเฉพาะช่องที่ว่าง) และ{" "}
            <b className="text-chalk">หา Pain Point</b> ขององค์กร
          </p>
          <textarea
            value={paste}
            onChange={(e) => {
              setPaste(e.target.value);
              if (restored) setRestored(false);
            }}
            rows={restored ? 8 : 4}
            placeholder="เช่น: เราเป็นเอเจนซีดิจิทัล 30 คน ทีมเล็กตัดสินใจเองได้ ผู้บริหารดูภาพรวม…"
            className="mt-3 w-full resize-y rounded-lg border border-night-edge bg-night px-3 py-2.5 text-[0.875rem] outline-none focus:border-shine"
          />
          {restored && (
            <p className="mt-1.5 flex items-center gap-1.5 text-[0.75rem] text-chalk-dim">
              <RotateCcw size={12} className="text-shine" />
              โหลดข้อมูลที่เคยใช้ร่างกลับมาให้แล้ว — แก้แล้วกด “ให้ AI ร่าง Org DNA” เพื่อร่างใหม่ได้
            </p>
          )}
          {files.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {files.map((f, i) => (
                <span
                  key={`${f.name}-${i}`}
                  className="inline-flex items-center gap-1 rounded-md border border-night-edge bg-night px-2 py-1 font-mono text-[0.6875rem] text-chalk-dim"
                >
                  <Paperclip size={10} className="text-shine" />
                  <span className="max-w-[180px] truncate">{f.name}</span>
                  <button
                    onClick={() => setFiles((prev) => prev.filter((_, j) => j !== i))}
                    className="transition hover:text-halt"
                    title="เอาออก"
                  >
                    <X size={11} />
                  </button>
                </span>
              ))}
            </div>
          )}
          <input
            ref={fileRef}
            type="file"
            multiple
            accept={ATTACHMENT_ACCEPT}
            className="hidden"
            onChange={(e) => void pickFiles(e.target.files)}
          />
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <button
              onClick={() => fileRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-night-edge px-3 py-2 text-sm text-chalk-dim transition hover:border-shine hover:text-chalk"
            >
              <Paperclip size={14} /> แนบไฟล์
            </button>
            <button
              onClick={() => void draft()}
              disabled={(!paste.trim() && files.length === 0) || drafting || painBusy}
              className="inline-flex items-center gap-2 rounded-lg bg-shine px-4 py-2 font-display text-sm font-semibold text-night transition hover:brightness-110 disabled:opacity-40"
            >
              {drafting ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
              {drafting ? "กำลังร่าง…" : "ให้ AI ร่าง Org DNA"}
            </button>
            <button
              onClick={() => void analyzePain()}
              disabled={(!paste.trim() && files.length === 0) || painBusy || drafting}
              className="inline-flex items-center gap-2 rounded-lg border border-shine/40 px-4 py-2 font-display text-sm font-semibold text-shine transition hover:bg-shine/10 disabled:opacity-40"
            >
              {painBusy ? <Loader2 size={15} className="animate-spin" /> : <Radar size={15} />}
              {painBusy ? "กำลังวิเคราะห์…" : "หา Pain Point"}
            </button>
            <Link
              href={`/consult/app?org=${orgId}`}
              className="inline-flex items-center gap-1.5 text-[0.75rem] text-chalk-dim underline-offset-2 transition hover:text-shine hover:underline"
            >
              เปิด FITT Consult (ประวัติ + ตรวจสุขภาพธุรกิจ) →
            </Link>
          </div>

          {painBusy && (
            <p className="mt-3 flex items-center gap-1.5 text-sm text-chalk-dim">
              <Loader2 size={14} className="animate-spin text-shine" />
              กำลังอ่านอารมณ์ จัดกลุ่มปัญหา และขุดต้นตอ…
            </p>
          )}
          {painResult && !painBusy && (
            <div className="mt-4 border-t border-night-edge pt-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 font-display text-sm font-semibold text-chalk">
                    <Radar size={14} className="text-shine" /> Pain Point ขององค์กร
                  </p>
                  <p className="mt-0.5 text-[0.6875rem] text-chalk-dim">
                    ทุกคนใน workspace เห็นผลนี้
                    {painSavedAt ? ` · อัปเดต ${new Date(painSavedAt).toLocaleString("th-TH")}` : ""}
                  </p>
                </div>
                <Link
                  href={`/consult/app?org=${orgId}`}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-night-edge px-2.5 py-1.5 text-[0.75rem] text-chalk-dim transition hover:border-shine/60 hover:text-shine"
                >
                  ดูประวัติทั้งหมด →
                </Link>
              </div>
              <PainPointResult
                result={painResult}
                approved={painApproved}
                onToggleApprove={(i) => setPainApproved((p) => ({ ...p, [i]: !p[i] }))}
                onCite={(cite) => setViewer({ sources: painResult.sourceText, highlight: cite })}
              />
            </div>
          )}
        </section>

        <div className="mt-3 flex flex-wrap items-center gap-4">
          {dna.sources?.trim() && (
            <button
              onClick={() => setViewer({ sources: dna.sources ?? "" })}
              className="inline-flex items-center gap-1.5 text-[0.75rem] text-chalk-dim transition hover:text-shine"
            >
              <FileText size={13} /> ดูแหล่งข้อมูลทั้งหมดที่ AI ใช้
            </button>
          )}
          {dna.versions && dna.versions.length > 0 && (
            <button
              onClick={() => setVersionsOpen(true)}
              className="inline-flex items-center gap-1.5 text-[0.75rem] text-chalk-dim transition hover:text-shine"
            >
              <History size={13} /> ประวัติเวอร์ชัน ({dna.versions.length})
            </button>
          )}
        </div>

        {/* 4 building blocks */}
        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
          {DNA_BLOCKS.map((b) => {
            const cite = dna.cites?.[b.key]?.trim();
            return (
              <div key={b.key}>
                <label className="font-display text-sm font-semibold text-chalk">{b.th}</label>
                <p className="mb-1.5 text-[0.75rem] text-chalk-dim">{b.hint}</p>
                <textarea
                  value={dna[b.key] ?? ""}
                  onChange={(e) => setField(b.key, e.target.value)}
                  rows={2}
                  className="w-full resize-y rounded-lg border border-night-edge bg-night-panel px-3 py-2.5 text-[0.875rem] outline-none focus:border-shine"
                />
                {cite && (
                  <button
                    onClick={() => setViewer({ sources: dna.sources ?? "", highlight: cite })}
                    title="คลิกดูที่มาในข้อมูลของคุณ"
                    className="mt-1.5 flex w-full items-start gap-1.5 rounded-md border border-night-edge bg-night/50 px-2 py-1.5 text-left text-[0.6875rem] text-chalk-dim transition hover:border-shine/50 hover:text-chalk"
                  >
                    <Quote size={11} className="mt-0.5 shrink-0 text-shine" />
                    <span className="line-clamp-2 italic">“{cite}”</span>
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Archetype */}
        <div className="mt-6">
          <label className="font-display text-sm font-semibold text-chalk">รูปแบบองค์กร (Archetype)</label>
          <p className="mb-2 text-[0.75rem] text-chalk-dim">เลือก 1 ใน 7 ที่ใกล้เคียงที่สุด (หรือเว้นไว้)</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {ARCHETYPES.map((a) => {
              const active = dna.archetype === a.key;
              return (
                <button
                  key={a.key}
                  onClick={() => setDna((prev) => ({ ...prev, archetype: active ? null : a.key }))}
                  className={`rounded-lg border px-3 py-2 text-left transition ${
                    active
                      ? "border-shine bg-shine/10 light:border-selected-edge light:bg-selected"
                      : "border-night-edge bg-night-panel hover:border-shine/50"
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className={`h-1.5 w-1.5 rounded-full ${a.healthy ? "bg-go" : "bg-halt"}`} />
                    <span className="font-display text-[0.8125rem] font-semibold text-chalk">{a.th}</span>
                    <span className="font-mono text-[0.625rem] text-chalk-dim">{a.en}</span>
                  </div>
                  <p className="mt-0.5 text-[0.75rem] leading-snug text-chalk-dim">{a.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {readOnlyOwner === null && (
          <div className="sticky bottom-4 mt-8">
            <button
              onClick={() => void save()}
              disabled={saving}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-shine py-3 font-display text-sm font-semibold text-night shadow-lg transition hover:brightness-110 disabled:opacity-50"
            >
              {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
              {saving ? "กำลังบันทึก…" : "บันทึก Org DNA"}
            </button>
          </div>
        )}
      </div>

      {viewer && viewer.sources && (
        <SourceViewer
          sources={viewer.sources}
          highlight={viewer.highlight}
          onClose={() => setViewer(null)}
        />
      )}

      {versionsOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
            onClick={(e) => {
              if (e.target === e.currentTarget) setVersionsOpen(false);
            }}
          >
            <div className="glass-strong flex max-h-[85vh] w-[min(92vw,36rem)] flex-col rounded-2xl border border-night-edge p-5 shadow-2xl">
              <div className="flex items-center justify-between">
                <h2 className="inline-flex items-center gap-2 font-display text-base font-semibold text-chalk">
                  <History size={16} className="text-shine" /> ประวัติเวอร์ชัน Org DNA
                </h2>
                <button
                  onClick={() => setVersionsOpen(false)}
                  className="rounded-sm p-1 text-chalk-dim transition hover:text-chalk"
                >
                  <X size={18} />
                </button>
              </div>
              <p className="mt-1 text-[0.75rem] text-chalk-dim">
                ทุกครั้งที่ AI ร่างหรือคุณกู้คืน จะถูกเก็บเป็นเวอร์ชัน — กดกู้คืนเพื่อย้อนกลับ (เก็บล่าสุด {MAX_VERSIONS})
              </p>
              <div className="scroll-thin mt-3 min-h-0 flex-1 space-y-2 overflow-y-auto">
                {(dna.versions ?? []).map((v, i) => (
                  <div
                    key={v.id}
                    className="flex items-center gap-3 rounded-lg border border-night-edge bg-night px-3 py-2.5"
                  >
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[0.625rem] font-medium ${
                        v.source === "ai" ? "bg-shine/15 text-shine" : "bg-chalk/10 text-chalk-dim"
                      }`}
                    >
                      {v.source === "ai" ? "AI ร่าง" : "แก้เอง"}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[0.8125rem] text-chalk">{versionPreview(v.snapshot)}</p>
                      <p className="font-mono text-[0.625rem] text-chalk-dim">
                        {new Date(v.createdAt).toLocaleString("th-TH")}
                        {i === 0 ? " · ล่าสุด" : ""}
                      </p>
                    </div>
                    <button
                      onClick={() => restore(v)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-night-edge px-2.5 py-1.5 text-[0.75rem] text-chalk-dim transition hover:border-shine hover:text-chalk"
                    >
                      <RotateCcw size={12} /> กู้คืน
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>,
          document.body
        )}
    </SettingsShell>
  );
}
