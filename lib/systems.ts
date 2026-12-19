import { exportsOf, kitNamesImported } from "./kit-names";
import type { ProjectFiles } from "./types";

/**
 * A customer's system: several projects joined as modules B-01, B-02, … that the
 * Code Runner builds into ONE repo and one app with a module menu.
 *
 * The previews stay separate in FITT Builder; what joins them is a code, one
 * look, and the kind of request each module goes to the Code Runner as. Those
 * rules live here, apart from the database and the screens, so they are tested
 * alone (docs/superpowers/specs/2026-12-09-linked-systems-design.md).
 */

/**
 * B is a module of the system; C is a consult module — the same in every way,
 * numbered on its own and listed after the B modules
 * (docs/superpowers/specs/2026-12-19-consult-modules-design.md).
 */
export type ModuleKind = "B" | "C";

/** The kind a request asks for: B when it names none, null when it names anything but B or C. */
export function kindOf(value: unknown): ModuleKind | null {
  if (value === undefined || value === null || value === "") return "B";
  return value === "B" || value === "C" ? value : null;
}

/** A module's code from its kind and number: 1 → "B-01", (1, "C") → "C-01". Numbers are given once and never reused. */
export function codeOf(seq: number, kind: ModuleKind = "B"): string {
  return `${kind}-${String(seq).padStart(2, "0")}`;
}

/** The files that carry a kit project's look: tokens, the frame, the shared pieces. */
export const FRAME_FILES = [
  "src/index.css",
  "src/components/ui/shell.tsx",
  "src/components/ui/ui.tsx",
  "src/components/ui/kit.tsx",
] as const;

const SHELL = "src/components/ui/shell.tsx";
const HTML = "index.html";

/** Whether the project is built on the shared kit — the only kind whose look can be moved file by file. */
export function usesKit(files: ProjectFiles | null): boolean {
  return Boolean(files && files[SHELL]);
}

/** Google Fonts `<link>`s (stylesheets and preconnects) in a page's head. */
const FONT_LINK = /<link\b[^>]*fonts\.(?:googleapis|gstatic)\.com[^>]*>\s*/gi;

const fontLinks = (html: string) => (html.match(FONT_LINK) ?? []).map((l) => l.trim());

/** The system's look, taken from B-01: its frame files, and index.html when it loads fonts. */
export function frameOf(files: ProjectFiles): ProjectFiles {
  const frame: ProjectFiles = {};
  for (const path of FRAME_FILES) if (files[path] !== undefined) frame[path] = files[path];
  if (files[HTML] && fontLinks(files[HTML]).length > 0) frame[HTML] = files[HTML];
  return frame;
}

/** index.html with its font links replaced by the frame page's; title, body and everything else kept. */
function withFonts(target: string, framePage: string): string {
  const links = fontLinks(framePage);
  const stripped = target.replace(FONT_LINK, "");
  const block = links.map((l) => `    ${l}\n`).join("");
  const charset = stripped.match(/<meta\s+charset[^>]*>\s*\n?/i);
  if (charset && charset.index !== undefined) {
    const at = charset.index + charset[0].length;
    return stripped.slice(0, at) + block + stripped.slice(at);
  }
  return stripped.replace(/<\/head>/i, `${block}  </head>`);
}

/**
 * A module wearing the system's look: the frame files replaced by B-01's, the
 * page's fonts swapped. The module's screens, data and documents stay as they are.
 */
export function withFrame(target: ProjectFiles, frame: ProjectFiles): ProjectFiles {
  const next: ProjectFiles = { ...target };
  for (const path of FRAME_FILES) if (frame[path] !== undefined) next[path] = frame[path];
  if (frame[HTML] && target[HTML]) next[HTML] = withFonts(target[HTML], frame[HTML]);
  return next;
}

/**
 * The kit pieces the module's own files use that B-01's frame does not export.
 * The kit grows from version to version, so a module built later may use pieces
 * (a Drawer, a Wizard) that B-01's older files lack; swapping its frame for
 * B-01's would leave its screens importing names that no longer exist.
 */
export function missingFromFrame(target: ProjectFiles, frame: ProjectFiles): string[] {
  const swapped = FRAME_FILES.filter((path) => frame[path] !== undefined);
  const missing = new Set<string>();
  for (const [path, content] of Object.entries(target)) {
    if ((swapped as readonly string[]).includes(path)) continue;
    for (const [kitPath, names] of kitNamesImported(path, content, swapped)) {
      const has = exportsOf(frame[kitPath]);
      for (const name of names) if (!has.has(name)) missing.add(name);
    }
  }
  return [...missing].sort();
}

/** Whether the module still looks different from the system. */
export function frameDiffers(target: ProjectFiles, frame: ProjectFiles): boolean {
  for (const path of FRAME_FILES) if (frame[path] !== undefined && target[path] !== frame[path]) return true;
  if (frame[HTML] && target[HTML]) return fontLinks(target[HTML]).join("\n") !== fontLinks(frame[HTML]).join("\n");
  return false;
}

/**
 * `crnOwned`: the module's code lives at the Code Runner — moved on there by change
 * requests or merged in by hand — so a send from FITT Builder's older prototype would
 * roll that work back. Such a module is never sent from here (set by the team).
 */
export type SystemModule = { code: string; kind: ModuleKind; seq: number; projectId: string; name: string; sent: boolean; crnOwned?: boolean };

const CRN_OWNED = "โค้ดของโมดูลนี้ดูแลที่ Code Runner แล้ว ส่งจาก FITT Builder ไม่ได้ แก้ผ่านคำขอแก้ไขของ FITTCORE";
export type SystemInfo = { id: string; name: string; baseProjectId: string; modules: SystemModule[] };

/** Menu order: every B module by number, then the consult modules by number. */
const inOrder = (system: SystemInfo) => [...system.modules].sort((a, b) => (a.kind === b.kind ? a.seq - b.seq : a.kind === "B" ? -1 : 1));

export type SendMode =
  | { kind: "standalone" }
  | { kind: "system-base"; code: string }
  | { kind: "add-module"; code: string }
  | { kind: "blocked"; reason: string };

/** What a project goes to the Code Runner as: alone, as the system's first module, or added to it. */
export function sendMode(system: SystemInfo | null, projectId: string): SendMode {
  if (!system) return { kind: "standalone" };
  const me = system.modules.find((m) => m.projectId === projectId);
  if (!me) return { kind: "standalone" };
  if (me.crnOwned) return { kind: "blocked", reason: CRN_OWNED };
  if (projectId === system.baseProjectId) return { kind: "system-base", code: me.code };
  const base = system.modules.find((m) => m.projectId === system.baseProjectId);
  if (!base?.sent) return { kind: "blocked", reason: `ต้องส่ง ${base?.code ?? codeOf(1)} ก่อน` };
  return { kind: "add-module", code: me.code };
}

/** The `system` block of the Code Runner request: this module, the base, and the whole menu in order. */
export type FittcoreSystemBlock = {
  id: string;
  name: string;
  module: { code: string; name: string };
  base_project_id: string;
  modules: { code: string; name: string; project_id: string }[];
};

export function systemBlock(system: SystemInfo, projectId: string): FittcoreSystemBlock {
  const me = system.modules.find((m) => m.projectId === projectId);
  if (!me) throw new Error("โปรเจกต์นี้ไม่ได้อยู่ในระบบ");
  return {
    id: system.id,
    name: system.name,
    module: { code: me.code, name: me.name },
    base_project_id: system.baseProjectId,
    modules: inOrder(system).map((m) => ({ code: m.code, name: m.name, project_id: m.projectId })),
  };
}

/** Why a module cannot leave its system, or null when it can. */
export function canUnlink(system: SystemInfo, projectId: string): string | null {
  if (projectId === system.baseProjectId) return "B-01 เป็นโมดูลแรกของระบบ เอาออกไม่ได้";
  const me = system.modules.find((m) => m.projectId === projectId);
  if (me?.sent || me?.crnOwned) return `${me.code} อยู่ในระบบที่ Code Runner แล้ว ตารางของโมดูลอยู่ในระบบของลูกค้าแล้ว เอาออกไม่ได้`;
  return null;
}

/**
 * What a module's first build starts from: B-01's frame files (index.html left
 * out — the model writes the module's own page) and the fonts that page must load.
 */
export function moduleFrame(baseFiles: ProjectFiles): { files: ProjectFiles; fontLinks: string[] } {
  const frame = frameOf(baseFiles);
  const fonts = frame[HTML] ? fontLinks(frame[HTML]) : [];
  delete frame[HTML];
  return { files: frame, fontLinks: fonts };
}

/** The `system` block to send with a project: none when it is alone; throws when it may not be sent yet. */
export function blockForSend(system: SystemInfo | null, projectId: string): FittcoreSystemBlock | undefined {
  const mode = sendMode(system, projectId);
  if (mode.kind === "standalone") return undefined;
  if (mode.kind === "blocked") throw new Error(mode.reason);
  return systemBlock(system!, projectId);
}

const CODE = /^[BC]-\d{2}$/;

/** Why a `system` block cannot be passed on to the Code Runner, or null when it can. */
export function systemProblem(block: unknown, projectId: string): string | null {
  if (!block || typeof block !== "object") return "ข้อมูล system ไม่ถูกต้อง";
  const b = block as Partial<FittcoreSystemBlock>;
  if (!b.id || typeof b.name !== "string" || !b.name.trim()) return "ข้อมูล system ไม่ครบ (id, name)";
  if (!b.module || !CODE.test(b.module.code ?? "")) return "รหัสโมดูลไม่ถูกต้อง";
  if (!b.base_project_id) return "ขาดโปรเจกต์โมดูลแรก (B-01) ของระบบ";
  if (!Array.isArray(b.modules) || !b.modules.every((m) => m && CODE.test(m.code) && m.project_id)) return "รายการโมดูลไม่ถูกต้อง";
  if (!b.modules.some((m) => m.project_id === projectId)) return "โปรเจกต์ที่ส่งไม่อยู่ในรายการโมดูลของระบบ";
  return null;
}
