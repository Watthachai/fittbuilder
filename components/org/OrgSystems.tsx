"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Boxes, ChevronRight, Loader2 } from "lucide-react";
import { useIsAdmin } from "@/lib/useIsAdmin";
import { listSystems } from "@/lib/systems-client";

/**
 * The customer systems of a workspace (linked systems), each a way into its
 * system page. Members see the systems; the team also sees how to start one.
 * A workspace with no system shows nothing to anyone else.
 */
export default function OrgSystems({ orgId }: { orgId: string }) {
  const isTeam = useIsAdmin();
  const [systems, setSystems] = useState<{ id: string; name: string }[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    listSystems(orgId)
      .then((s) => !cancelled && setSystems(s))
      .catch((e: unknown) => !cancelled && setError(e instanceof Error ? e.message : "อ่านรายชื่อระบบไม่ได้"));
    return () => {
      cancelled = true;
    };
  }, [orgId]);

  if (!isTeam && (systems === null || systems.length === 0) && !error) return null;

  return (
    <section className="mt-7 rounded-xl border border-night-edge bg-night-panel p-4">
      <div className="flex items-center gap-2">
        <Boxes size={15} className="text-shine" />
        <h2 className="font-display text-sm font-semibold">ระบบของลูกค้า</h2>
        {systems && systems.length > 0 && <span className="ml-auto font-mono text-[0.75rem] text-chalk-dim">{systems.length} ระบบ</span>}
      </div>
      <p className="mt-1 text-[0.8125rem] text-chalk-dim">
        หลายโปรเจกต์ที่เชื่อมเป็นระบบเดียว แต่ละโปรเจกต์เป็นโมดูล B-01, B-02, … Code Runner รวมเป็นแอปเดียว
      </p>

      {error ? (
        <p className="mt-3 text-[0.8125rem] text-rose-300">{error}</p>
      ) : systems === null ? (
        <p className="mt-3 inline-flex items-center gap-2 text-[0.8125rem] text-chalk-dim">
          <Loader2 size={13} className="animate-spin text-shine" /> กำลังอ่านระบบของ workspace นี้…
        </p>
      ) : systems.length === 0 ? (
        <p className="mt-3 text-[0.8125rem] text-chalk-dim">
          ยังไม่มีระบบ — เปิดโปรเจกต์แรกใน studio กดเมนู ⋯ แล้วเลือก “ทำเป็นระบบ (โมดูลแรก B-01)”
        </p>
      ) : (
        <div className="mt-3 space-y-2">
          {systems.map((s) => (
            <Link
              key={s.id}
              href={`/system/${s.id}`}
              className="flex items-center gap-3 rounded-lg border border-night-edge bg-night px-3 py-2.5 transition hover:border-shine"
            >
              <span className="min-w-0 flex-1 truncate font-display text-[0.84375rem] text-chalk">{s.name}</span>
              <span className="inline-flex shrink-0 items-center gap-1 text-[0.78125rem] text-shine">
                เปิดหน้าระบบ <ChevronRight size={13} />
              </span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
