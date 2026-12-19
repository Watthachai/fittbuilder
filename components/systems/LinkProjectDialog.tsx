"use client";

import { useEffect, useState } from "react";
import { Link2, Loader2, X } from "lucide-react";
import Overlay from "@/components/ui/Overlay";
import GlassSurface from "@/components/ui/GlassSurface";
import { listProjects } from "@/lib/storage";
import type { ProjectSummary } from "@/lib/types";
import { shownDate, type SystemView } from "@/lib/systems-client";
import type { ModuleKind } from "@/lib/systems";
import KindChoice from "./KindChoice";

/**
 * Pick a project to join the system: the workspace's projects that are in no
 * system yet. Its files are not touched by joining — if it uses the shared kit,
 * its studio offers the system's look afterwards.
 */
export default function LinkProjectDialog({
  system,
  onClose,
  onPick,
}: {
  system: SystemView;
  onClose: () => void;
  onPick: (projectId: string, kind: ModuleKind) => void;
}) {
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [kind, setKind] = useState<ModuleKind>("B");

  useEffect(() => {
    let cancelled = false;
    void listProjects()
      .then((all) => {
        if (!cancelled) setProjects(all.filter((p) => p.orgId === system.orgId && !p.systemId));
      })
      .catch(() => {
        if (!cancelled) setProjects([]);
      });
    return () => {
      cancelled = true;
    };
  }, [system.orgId]);

  return (
    <Overlay open onClose={onClose} placement="center">
      <GlassSurface strong className="flex max-h-[80vh] w-full max-w-lg flex-col overflow-hidden rounded-xl">
        <div className="flex items-center justify-between border-b border-night-edge px-5 py-4">
          <div>
            <h2 className="font-display text-sm font-semibold text-chalk">เชื่อมโปรเจกต์เข้า {system.name}</h2>
            <p className="mt-0.5 text-[0.75rem] text-chalk-dim">โปรเจกต์ใน workspace เดียวกันที่ยังไม่อยู่ในระบบไหน</p>
          </div>
          <button onClick={onClose} className="text-chalk-dim transition hover:text-chalk" aria-label="ปิด">
            <X size={16} />
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-b border-night-edge px-5 py-3 text-[0.75rem] text-chalk-dim">
          เชื่อมเป็น
          <KindChoice value={kind} onChange={setKind} nextCodes={{ B: system.nextCode, C: system.nextConsultCode }} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {projects === null ? (
            <div className="flex items-center gap-2 p-4 text-sm text-chalk-dim">
              <Loader2 size={14} className="animate-spin" /> กำลังโหลดโปรเจกต์…
            </div>
          ) : projects.length === 0 ? (
            <p className="p-4 text-sm text-chalk-dim">ไม่มีโปรเจกต์ที่เชื่อมได้ ทุกโปรเจกต์ใน workspace นี้อยู่ในระบบแล้ว หรือยังไม่มีโปรเจกต์อื่น</p>
          ) : (
            projects.map((p) => (
              <button
                key={p.id}
                onClick={() => onPick(p.id, kind)}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition hover:bg-chalk/5"
              >
                <Link2 size={14} className="shrink-0 text-shine" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-chalk">{p.name}</span>
                  <span className="block text-[0.75rem] text-chalk-dim">
                    {p.fileCount} ไฟล์ · แก้ไขล่าสุด {shownDate(p.updatedAt)}
                  </span>
                </span>
              </button>
            ))
          )}
        </div>
      </GlassSurface>
    </Overlay>
  );
}
