import { resolveFrom } from "./import-check";

/**
 * Reading a kit file's exports and a source file's kit imports — plain text
 * work with no kit sources attached, so the browser can use it too (the
 * studio's system look bar) without loading the kit itself.
 */

export const SOURCE_FILE = /\.[jt]sx?$/;
const EXPORT_RE = /^export\s+(?:default\s+)?(?:async\s+)?(?:function|const|let|class|type|interface|enum)\s+([A-Za-z0-9_$]+)/gm;
// import { A, B as C, type D } from "./x"  ·  import type { A } from "./x"
export const IMPORT_RE = /^import\s+(type\s+)?\{([^}]*)\}\s*from\s*(["'])(\.{1,2}\/[^"']+)\3;?[ \t]*$/gm;

/** The kit declares every export in place (`export function …`, `export const …`). */
export const exportsOf = (source: string) => new Set([...source.matchAll(EXPORT_RE)].map((m) => m[1]));

export interface Binding {
  /** As written, e.g. "ConfirmDialog as Confirm" or "type Step". */
  text: string;
  name: string;
  local: string;
}

export function bindingsOf(body: string): Binding[] {
  return body
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((text) => {
      const [name, local] = text.replace(/^type\s+/, "").split(/\s+as\s+/);
      return { text, name, local: local ?? name };
    });
}

/**
 * The names a file imports from each of the given kit files, by kit path —
 * what a replacement of those files must still export.
 */
export function kitNamesImported(path: string, content: string, kitPaths: readonly string[]): Map<string, string[]> {
  const used = new Map<string, string[]>();
  if (!SOURCE_FILE.test(path)) return used;
  for (const [, , body, , spec] of content.matchAll(IMPORT_RE)) {
    const resolved = resolveFrom(path, spec);
    const key = kitPaths.find((k) => k === resolved || k.replace(SOURCE_FILE, "") === resolved);
    if (!key) continue;
    used.set(key, [...(used.get(key) ?? []), ...bindingsOf(body).map((b) => b.name)]);
  }
  return used;
}
