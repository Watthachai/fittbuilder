"use client";

import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  ChevronDown,
  Columns2,
  Copy,
  Dna,
  FileCode,
  FolderGit2,
  Loader2,
  MoreHorizontal,
  Search,
  Share2,
  Trash2,
  Users,
  X,
} from "lucide-react";
import {
  deleteProject,
  duplicateProject,
  getProject,
  listProjects,
} from "@/lib/storage";
import { firstOrg, listOrgs } from "@/lib/orgs";
import { confirm } from "@/lib/confirm";
import { openCreateWorkspace } from "@/lib/workspace-modal";
import { WorkspaceIcon } from "@/lib/workspace-style";
import { encodeShareUrl } from "@/lib/share";
import { fileProjects, workspacesWithOthersProjects } from "@/lib/project-folders";
import type { OrgRecord, ProjectSummary } from "@/lib/types";
import { codeOf } from "@/lib/systems";

type Tab = "mine" | "shared";

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("th-TH", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function groupByTime(
  items: ProjectSummary[],
): { label: string; items: ProjectSummary[] }[] {
  const now = Date.now();
  const b: Record<string, ProjectSummary[]> = {
    recent: [],
    month: [],
    older: [],
  };
  for (const p of items) {
    const age = now - new Date(p.updatedAt).getTime();
    if (age <= 7 * 864e5) b.recent.push(p);
    else if (age <= 30 * 864e5) b.month.push(p);
    else b.older.push(p);
  }
  return [
    { label: "7 วันล่าสุด", items: b.recent },
    { label: "30 วันล่าสุด", items: b.month },
    { label: "ก่อนหน้านี้", items: b.older },
  ].filter((g) => g.items.length > 0);
}

/** Floating, collapsible projects sidebar (Stitch-style) — slides in from the
 *  left with margins. Controlled by the host (`open` / `onClose`). */
export default function ProjectsDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [orgs, setOrgs] = useState<OrgRecord[]>([]);
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const toggleFolder = (key: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  const [tab, setTab] = useState<Tab>("mine");
  const [orgOpening, setOrgOpening] = useState(false);

  const openOrgSetup = async () => {
    setOrgOpening(true);
    try {
      let org = await firstOrg();
      if (!org) {
        onClose();
        org = await openCreateWorkspace();
        if (!org) {
          setOrgOpening(false);
          return;
        }
      } else {
        onClose();
      }
      router.push(`/org/${org.id}`);
    } catch {
      setOrgOpening(false);
    }
  };
  const [query, setQuery] = useState("");
  // Which row's "⋯" menu is open, plus its fixed-position style (computed from
  // the button rect so the menu escapes the list's overflow clipping).
  const [menu, setMenu] = useState<{ id: string; style: CSSProperties } | null>(
    null,
  );
  const [toast, setToast] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    try {
      const [list, orgList] = await Promise.all([listProjects(), listOrgs()]);
      setProjects(list);
      setOrgs(orgList);
      setError(null);
    } catch {
      setError("เข้าสู่ระบบเพื่อดูผลงานของคุณ");
    } finally {
      setLoading(false);
    }
  }, []);

  // Refetch each time the drawer opens so the list is fresh.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    (async () => {
      try {
        const [list, orgList] = await Promise.all([listProjects(), listOrgs()]);
        if (!cancelled) {
          setProjects(list);
          setOrgs(orgList);
          setError(null);
        }
      } catch {
        if (!cancelled) setError("เข้าสู่ระบบเพื่อดูผลงานของคุณ");
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (menu) setMenu(null);
      else onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, menu]);

  // Auto-dismiss the toast.
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2200);
    return () => clearTimeout(t);
  }, [toast]);

  const myWorkspaceIds = useMemo(() => new Set(orgs.map((o) => o.id)), [orgs]);
  const { mine, shared } = useMemo(
    () => fileProjects(projects, myWorkspaceIds),
    [projects, myWorkspaceIds],
  );
  const visible = useMemo(() => {
    const base = tab === "mine" ? mine : shared;
    const q = query.trim().toLowerCase();
    return q ? base.filter((p) => p.name.toLowerCase().includes(q)) : base;
  }, [tab, mine, shared, query]);
  const groups = useMemo(() => groupByTime(visible), [visible]);

  // "Mine" tab: group into workspace folders — a "ส่วนตัว" folder for projects in
  // no workspace, then one folder per owned workspace (shown even when empty so a
  // freshly-created workspace appears). Search filters within and hides empties.
  const mineGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (arr: ProjectSummary[]) =>
      q ? arr.filter((p) => p.name.toLowerCase().includes(q)) : arr;
    const out: {
      key: string;
      label: string;
      color: string | null;
      icon: string | null;
      items: ProjectSummary[];
    }[] = [];
    const personal = match(mine.filter((p) => !p.orgId || !myWorkspaceIds.has(p.orgId)));
    if (personal.length > 0) {
      out.push({
        key: "__personal",
        label: "ส่วนตัว",
        color: null,
        icon: null,
        items: personal,
      });
    }
    for (const o of orgs) {
      const items = match(mine.filter((p) => p.orgId === o.id));
      if (q && items.length === 0) continue;
      out.push({
        key: o.id,
        label: o.name,
        color: o.color,
        icon: o.icon,
        items,
      });
    }
    return out;
  }, [mine, orgs, query, myWorkspaceIds]);

  const othersWorkspaces = useMemo(
    () => workspacesWithOthersProjects(orgs, mine),
    [orgs, mine],
  );

  const openProject = (id: string) => {
    onClose();
    router.push(`/project/${id}`);
  };

  const toggleMenu = (e: ReactMouseEvent<HTMLButtonElement>, id: string) => {
    if (menu?.id === id) {
      setMenu(null);
      return;
    }
    const r = e.currentTarget.getBoundingClientRect();
    // Flip the menu upward when there isn't room for it below the button.
    const up = window.innerHeight - r.bottom < 168;
    setMenu({
      id,
      style: {
        right: `${window.innerWidth - r.right}px`,
        ...(up
          ? { bottom: `${window.innerHeight - r.top + 6}px` }
          : { top: `${r.bottom + 6}px` }),
      },
    });
  };

  const handleShare = async (p: ProjectSummary) => {
    setMenu(null);
    try {
      const rec = await getProject(p.id);
      if (!rec?.files) throw new Error("empty");
      const url = await encodeShareUrl({ name: rec.name, files: rec.files });
      await navigator.clipboard.writeText(url);
      setToast("คัดลอกลิงก์แชร์แล้ว");
    } catch {
      setToast("แชร์ไม่สำเร็จ");
    }
  };

  const handleDuplicate = async (id: string) => {
    setMenu(null);
    await duplicateProject(id);
    await refresh();
  };

  const handleDelete = async (p: ProjectSummary) => {
    setMenu(null);
    const ok = await confirm({
      title: `ลบ "${p.name}"?`,
      message: "ลบโปรเจกต์นี้ถาวร — กู้คืนไม่ได้",
      confirmLabel: "ลบ",
      danger: true,
    });
    if (!ok) return;
    await deleteProject(p.id);
    await refresh();
  };

  const renderRow = (p: ProjectSummary) => (
    <div
      key={p.id}
      className="group relative flex items-center gap-2.5 rounded-lg px-2 py-2 transition hover:bg-chalk/5"
    >
      <button
        onClick={() => openProject(p.id)}
        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
      >
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-night-edge bg-night/40">
          {/* A beating heartbeat means a turn is running — in another tab, or a
              teammate's browser. The registry cannot know either; the draft row
              can (see ProjectSummary.generation). */}
          {p.generation?.live ? (
            <Loader2 size={15} className="animate-spin text-shine" />
          ) : (
            <FileCode size={15} className="text-shine/70" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm text-chalk">
            {p.systemId && p.moduleSeq ? (
              <span className="mr-1.5 font-mono text-[0.6875rem] text-shine" title="รหัสโมดูลในระบบของลูกค้า">
                {codeOf(p.moduleSeq, p.moduleKind ?? "B")}
              </span>
            ) : null}
            {p.name}
          </span>
          <span className="block truncate font-mono text-[0.625rem] text-chalk-dim">
            {p.generation?.live ? (
              <span className="text-shine">กำลังสร้าง…</span>
            ) : p.generation?.complete ? (
              // The server finished it while nobody was watching. Not wreckage —
              // a result waiting to be seen; opening the project applies it.
              <span className="text-go">งานเสร็จแล้ว · เปิดดูได้เลย</span>
            ) : p.generation ? (
              // Quiet heartbeat and never finished: the server stopped mid-turn.
              // Say so here rather than letting the user find out by opening it.
              <span className="text-go">ค้างไว้ {p.generation.fileCount} ไฟล์</span>
            ) : (
              formatDate(p.updatedAt)
            )}
            {p.access === "member" && p.ownerName
              ? ` · โดย ${p.ownerName}`
              : ""}
            {p.access === "member" && p.role ? ` · ${p.role}` : ""}
          </span>
        </span>
      </button>
      {p.access === "owner" && (
        <button
          onClick={(e) => toggleMenu(e, p.id)}
          aria-label="ตัวเลือก"
          className={`grid h-7 w-7 shrink-0 place-items-center rounded-md transition hover:bg-chalk/10 hover:text-chalk ${
            menu?.id === p.id ? "bg-chalk/10 text-chalk" : "text-chalk-dim"
          }`}
        >
          <MoreHorizontal size={16} />
        </button>
      )}
      {menu?.id === p.id &&
        createPortal(
          <>
            <div className="fixed inset-0 z-60" onClick={() => setMenu(null)} />
            <div
              style={menu.style}
              className="fixed z-60 w-44 overflow-hidden rounded-xl border border-chalk/15 bg-night-panel py-1 shadow-xl"
            >
              <button
                onClick={() => handleShare(p)}
                className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-chalk/80 transition hover:bg-chalk/5 hover:text-chalk"
              >
                <Share2 size={14} /> แชร์
              </button>
              <button
                onClick={() => handleDuplicate(p.id)}
                className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-chalk/80 transition hover:bg-chalk/5 hover:text-chalk"
              >
                <Copy size={14} /> ทำสำเนา
              </button>
              <button
                onClick={() => handleDelete(p)}
                className="flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm text-halt/90 transition hover:bg-halt/10 hover:text-halt"
              >
                <Trash2 size={14} /> ลบ
              </button>
            </div>
          </>,
          document.body,
        )}
    </div>
  );

  return (
    <AnimatePresence>
      {open && (
        <>
          <div className="fixed inset-0 z-40" onClick={onClose} />
          {/* Slide via `left`, NOT `x`/transform: a persistent transform on the
              panel disables its own backdrop-filter (Chrome/WebKit bug), which is
              why the frost can't render on the panel. Animating `left` keeps the
              panel transform-free, so `glass-strong`'s backdrop-filter renders as
              the sidebar's real frosted background — sliding in with it. */}
          <motion.aside
            initial={{ left: "-21rem" }}
            animate={{ left: "0.75rem" }}
            exit={{ left: "-21rem" }}
            transition={{ type: "spring", stiffness: 320, damping: 34 }}
            className="glass-strong fixed bottom-3 top-3 z-50 flex w-80 flex-col overflow-hidden rounded-2xl shadow-2xl"
          >
            <div className="flex items-center justify-between px-4 py-3.5">
              <span className="font-display text-sm font-semibold text-chalk">
                ผลงาน
              </span>
              <button
                onClick={() => {
                  setMenu(null);
                  onClose();
                }}
                aria-label="หุบ"
                className="text-chalk-dim transition hover:text-chalk"
              >
                <X size={18} />
              </button>
            </div>

            <div className="mx-3 grid grid-cols-2 gap-1 rounded-xl border border-night-edge bg-night/40 p-1">
              <button
                onClick={() => setTab("mine")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition ${
                  tab === "mine"
                    ? "bg-shine text-night"
                    : "text-chalk-dim hover:text-chalk"
                }`}
              >
                <FolderGit2 size={13} /> ของฉัน
              </button>
              <button
                onClick={() => setTab("shared")}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition ${
                  tab === "shared"
                    ? "bg-shine text-night"
                    : "text-chalk-dim hover:text-chalk"
                }`}
              >
                <Users size={13} /> แชร์กับฉัน
              </button>
            </div>

            <div className="mx-3 mt-3 flex items-center gap-2 rounded-xl border border-night-edge bg-night/40 px-3">
              <Search size={14} className="shrink-0 text-chalk-dim" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="ค้นหาโปรเจกต์"
                className="w-full bg-transparent py-2 text-sm text-chalk outline-none placeholder:text-chalk-dim/50"
              />
            </div>

            <button
              onClick={() => void openOrgSetup()}
              disabled={orgOpening}
              className="mx-3 mt-2 inline-flex items-center gap-2 rounded-xl border border-night-edge bg-night/40 px-3 py-2 text-sm text-chalk/85 transition hover:border-shine/50 hover:text-chalk disabled:opacity-50"
            >
              {orgOpening ? (
                <Loader2
                  size={14}
                  className="shrink-0 animate-spin text-shine"
                />
              ) : (
                <Dna size={14} className="shrink-0 text-shine" />
              )}
              <span className="flex-1 text-left">ตั้งค่า Org DNA ของคุณ</span>
              <span className="font-mono text-[0.625rem] uppercase tracking-wider text-chalk-dim">
                workspace
              </span>
            </button>

            {/* Two demos, one screen — the pitch move: show the customer the
                standard build, then switch tabs to what Premium adds. Closes the
                drawer on the way out, like every other destination here. */}
            <button
              onClick={() => {
                onClose();
                router.push("/compare");
              }}
              className="mx-3 mt-2 inline-flex items-center gap-2 rounded-xl border border-night-edge bg-night/40 px-3 py-2 text-sm text-chalk/85 transition hover:border-shine/50 hover:text-chalk"
            >
              <Columns2 size={14} className="shrink-0 text-shine" />
              <span className="flex-1 text-left">เทียบโปรเจกต์หลายตัว</span>
              <span className="font-mono text-[0.625rem] uppercase tracking-wider text-chalk-dim">
                ใหม่
              </span>
            </button>

            {tab === "shared" && othersWorkspaces.length > 0 && (
              <div className="mx-3 mt-3 rounded-xl border border-shine/30 bg-shine/10 px-3 py-2.5 text-[0.75rem] leading-relaxed text-chalk/85">
                <p>
                  โปรเจกต์ใน workspace ที่คุณเป็นสมาชิก (
                  {othersWorkspaces.map((o) => o.name).join(", ")}) อยู่ในแท็บ
                  “ของฉัน” ในโฟลเดอร์ของ workspace นั้น
                </p>
                <button
                  onClick={() => setTab("mine")}
                  className="mt-1 font-medium text-shine hover:underline"
                >
                  เปิดแท็บ “ของฉัน”
                </button>
              </div>
            )}

            <div className="scroll-thin mt-3 min-h-0 flex-1 overflow-y-auto px-2 pb-4">
              {loading ? (
                <p className="px-2 py-4 text-sm text-chalk-dim">กำลังโหลด…</p>
              ) : error ? (
                <p className="px-2 py-4 text-sm text-chalk-dim">{error}</p>
              ) : visible.length === 0 ? (
                <p className="px-2 py-6 text-sm text-chalk-dim">
                  {query
                    ? "ไม่พบโปรเจกต์ที่ค้นหา"
                    : tab === "mine"
                      ? "ยังไม่มีโปรเจกต์ — เริ่มสร้างได้เลย"
                      : "ยังไม่มีใครแชร์โปรเจกต์ให้คุณ"}
                </p>
              ) : tab === "shared" ? (
                groups.map((g) => (
                  <div key={g.label} className="mb-3">
                    <p className="px-2 py-1 font-mono text-[0.625rem] uppercase tracking-wider text-chalk-dim">
                      {g.label}
                    </p>
                    {g.items.map(renderRow)}
                  </div>
                ))
              ) : (
                mineGroups.map((g) => {
                  const isOpen = !collapsed.has(g.key);
                  return (
                    <div key={g.key} className="mb-2">
                      <button
                        onClick={() => toggleFolder(g.key)}
                        className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 transition hover:bg-chalk/5"
                      >
                        <ChevronDown
                          size={13}
                          className={`shrink-0 text-chalk-dim transition-transform ${
                            isOpen ? "" : "-rotate-90"
                          }`}
                        />
                        {g.color ? (
                          <span
                            className="grid h-5 w-5 shrink-0 place-items-center rounded-md"
                            style={{
                              background: `${g.color}22`,
                              color: g.color,
                            }}
                          >
                            <WorkspaceIcon icon={g.icon} size={12} />
                          </span>
                        ) : (
                          <FolderGit2
                            size={14}
                            className="shrink-0 text-chalk-dim"
                          />
                        )}
                        <span className="min-w-0 flex-1 truncate text-left text-[0.8125rem] font-medium text-chalk">
                          {g.label}
                        </span>
                        <span className="font-mono text-[0.625rem] text-chalk-dim">
                          {g.items.length}
                        </span>
                      </button>
                      {isOpen &&
                        (g.items.length > 0 ? (
                          g.items.map(renderRow)
                        ) : (
                          <p className="px-3 py-1.5 text-[0.75rem] text-chalk-dim/70">
                            ยังไม่มีโปรเจกต์
                          </p>
                        ))}
                    </div>
                  );
                })
              )}
            </div>

            {toast && (
              <div className="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center">
                <span className="rounded-full border border-chalk/15 bg-night-panel px-3 py-1.5 text-xs text-chalk shadow-lg">
                  {toast}
                </span>
              </div>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
