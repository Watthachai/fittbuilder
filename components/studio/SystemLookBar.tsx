"use client";

import { useEffect, useState } from "react";
import { Palette } from "lucide-react";
import { getProject } from "@/lib/storage";
import { frameDiffers, frameOf, usesKit } from "@/lib/systems";
import type { ProjectFiles, ProjectRecord } from "@/lib/types";
import type { SystemView } from "@/lib/systems-client";

/**
 * Offers a module the system's look: B-01's frame files, one click, a new
 * version that Undo takes back. Shown only when both use the shared kit and the
 * look differs — never applied without someone asking, because a module's
 * screens may already have passed UAT as they are.
 */
export default function SystemLookBar({
  system,
  project,
  readOnly,
  onApply,
}: {
  system: SystemView;
  project: ProjectRecord;
  readOnly: boolean;
  onApply: (frame: ProjectFiles) => void;
}) {
  const [frame, setFrame] = useState<ProjectFiles | null>(null);
  const isBase = project.id === system.baseProjectId;

  useEffect(() => {
    if (isBase || !usesKit(project.files)) return;
    let cancelled = false;
    void getProject(system.baseProjectId)
      .then((base) => {
        if (!cancelled && base?.files && usesKit(base.files)) setFrame(frameOf(base.files));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isBase, project.files, system.baseProjectId]);

  if (readOnly || isBase || !frame || !project.files || !frameDiffers(project.files, frame)) return null;
  const base = system.modules.find((m) => m.projectId === system.baseProjectId);

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-night-edge bg-shine/[0.05] px-4 py-1.5 text-[0.75rem] text-chalk">
      <Palette size={13} className="text-shine" />
      <span className="min-w-0 flex-1">
        หน้าตาของโมดูลนี้ยังไม่ตรงกับ {system.name} — ใช้กรอบ สี และฟอนต์ของ {base?.code ?? "B-01"} ได้ หน้าจอและข้อมูลของโมดูลไม่เปลี่ยน ย้อนกลับได้ด้วย Undo
      </span>
      <button
        onClick={() => onApply(frame)}
        className="rounded-md bg-shine px-2.5 py-1 font-display text-[0.75rem] font-semibold text-night transition hover:brightness-110"
      >
        ใช้หน้าตาของระบบ
      </button>
    </div>
  );
}
