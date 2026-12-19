"use client";

import { useEffect, useState } from "react";
import { Boxes, Loader2, X } from "lucide-react";
import Overlay from "@/components/ui/Overlay";
import GlassSurface from "@/components/ui/GlassSurface";
import { listSystems } from "@/lib/systems-client";
import type { ModuleKind } from "@/lib/systems";
import KindChoice from "./KindChoice";

/** Pick a system of the project's workspace to join as its next module. */
export default function JoinSystemDialog({
  orgId,
  projectName,
  onClose,
  onPick,
}: {
  orgId: string;
  projectName: string;
  onClose: () => void;
  onPick: (systemId: string, kind: ModuleKind) => void;
}) {
  const [systems, setSystems] = useState<{ id: string; name: string }[] | null>(null);
  const [kind, setKind] = useState<ModuleKind>("B");

  useEffect(() => {
    let cancelled = false;
    void listSystems(orgId)
      .then((s) => !cancelled && setSystems(s))
      .catch(() => !cancelled && setSystems([]));
    return () => {
      cancelled = true;
    };
  }, [orgId]);

  return (
    <Overlay open onClose={onClose} placement="center">
      <GlassSurface strong className="flex max-h-[70vh] w-full max-w-md flex-col overflow-hidden rounded-xl">
        <div className="flex items-center justify-between border-b border-night-edge px-5 py-4">
          <div>
            <h2 className="font-display text-sm font-semibold text-chalk">เพิ่ม {projectName} เข้าระบบ</h2>
            <p className="mt-0.5 text-[0.75rem] text-chalk-dim">โปรเจกต์จะได้รหัสโมดูลถัดไปของระบบที่เลือก</p>
          </div>
          <button onClick={onClose} className="text-chalk-dim transition hover:text-chalk" aria-label="ปิด">
            <X size={16} />
          </button>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-b border-night-edge px-5 py-3 text-[0.75rem] text-chalk-dim">
          เพิ่มเป็น
          <KindChoice value={kind} onChange={setKind} />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-2">
          {systems === null ? (
            <div className="flex items-center gap-2 p-4 text-sm text-chalk-dim">
              <Loader2 size={14} className="animate-spin" /> กำลังโหลด…
            </div>
          ) : systems.length === 0 ? (
            <p className="p-4 text-sm text-chalk-dim">workspace นี้ยังไม่มีระบบ เริ่มจาก "ทำเป็นระบบ" ที่โปรเจกต์แรกของลูกค้า</p>
          ) : (
            systems.map((s) => (
              <button key={s.id} onClick={() => onPick(s.id, kind)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition hover:bg-chalk/5">
                <Boxes size={14} className="shrink-0 text-shine" />
                <span className="truncate text-sm text-chalk">{s.name}</span>
              </button>
            ))
          )}
        </div>
      </GlassSurface>
    </Overlay>
  );
}
