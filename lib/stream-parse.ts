import type { ApiDirective } from "./skills/api";
import type { EditPair } from "@/lib/apply-edit";

/**
 * Streaming parser for the generator's incremental output. The model emits each
 * file as a <file path="...">…</file> block, each change to a file it already
 * has as an <edit path="...">…</edit> block (lib/apply-edit), and optional
 * <delete path="..."/>, with a short prose note before the first block. As
 * chunks arrive we pull out each COMPLETE block so the caller can write it to
 * the live container right away — no waiting for one giant JSON to finish
 * (which is slow and often malformed).
 */

export interface ParsedFile {
  path: string;
  content: string;
}

/** A change to an existing file: its pairs, in the order the model wrote them. */
export interface ParsedEdit {
  path: string;
  pairs: EditPair[];
}

// Non-greedy content + line-start-agnostic so blocks anywhere in the buffer match
// only once their closing tag has streamed in.
const FILE_RE = /<file\s+path="([^"]+)"\s*>\r?\n?([\s\S]*?)\r?\n?<\/file>/;
const EDIT_RE = /<edit\s+path="([^"]+)"\s*>([\s\S]*?)<\/edit>/;
// Inside an edit: one leading and one trailing line break belong to the tags,
// as they do around a file's contents.
const PAIR_RE = /<find>\r?\n?([\s\S]*?)\r?\n?<\/find>\s*<replace>\r?\n?([\s\S]*?)\r?\n?<\/replace>/g;
const DELETE_RE = /<delete\s+path="([^"]+)"\s*\/>/;
const DEPS_RE = /<deps>\s*([\s\S]*?)\s*<\/deps>/;
// A real API the user gave in the chat (lib/skills/api.ts), and removing one.
const API_RE = /<api>\s*([\s\S]*?)\s*<\/api>/;
const API_REMOVE_RE = /<api-remove\s+id="([^"]+)"\s*\/>/;

export class FileStreamParser {
  private buffer = "";
  private note = "";
  private sawFile = false;

  /** Feed a chunk; return any files/edits/deletes/deps whose blocks are now complete. */
  push(chunk: string): { files: ParsedFile[]; edits: ParsedEdit[]; deletes: string[]; deps: string[]; apis: ApiDirective[] } {
    this.buffer += chunk;
    const files: ParsedFile[] = [];
    const edits: ParsedEdit[] = [];
    const deletes: string[] = [];
    const deps: string[] = [];
    const apis: ApiDirective[] = [];

    // npm packages the build wants installed (extracted independently of files).
    for (;;) {
      const depsMatch = DEPS_RE.exec(this.buffer);
      if (!depsMatch) break;
      for (const name of depsMatch[1].split(/[\s,]+/)) {
        const trimmed = name.trim();
        if (trimmed) deps.push(trimmed);
      }
      this.buffer = this.buffer.slice(0, depsMatch.index) + this.buffer.slice(depsMatch.index + depsMatch[0].length);
    }

    // API connections the user gave in the chat — taken out of the text like <deps>,
    // so the key they carry never reaches the reply.
    for (;;) {
      const add = API_RE.exec(this.buffer);
      const remove = API_REMOVE_RE.exec(this.buffer);
      const next = [add, remove].filter((m): m is RegExpExecArray => m !== null).sort((a, b) => a.index - b.index)[0];
      if (!next) break;
      apis.push(next === add ? { kind: "add", json: next[1] } : { kind: "remove", id: next[1] });
      this.buffer = this.buffer.slice(0, next.index) + this.buffer.slice(next.index + next[0].length);
    }

    for (;;) {
      const fileMatch = FILE_RE.exec(this.buffer);
      const editMatch = EDIT_RE.exec(this.buffer);
      const deleteMatch = DELETE_RE.exec(this.buffer);
      // The earliest complete block goes first, so blocks keep the model's order.
      const next = [fileMatch, editMatch, deleteMatch]
        .filter((m): m is RegExpExecArray => m !== null)
        .sort((a, b) => a.index - b.index)[0];
      if (!next) break;

      // Everything before the first file or edit block is the chat note.
      if (next !== deleteMatch && !this.sawFile) {
        this.note += this.buffer.slice(0, next.index);
        this.sawFile = true;
      }
      if (next === fileMatch) {
        files.push({ path: next[1].trim(), content: next[2] });
      } else if (next === editMatch) {
        const pairs = [...next[2].matchAll(PAIR_RE)].map((m) => ({ find: m[1], replace: m[2] }));
        edits.push({ path: next[1].trim(), pairs });
      } else {
        deletes.push(next[1].trim());
      }
      this.buffer = this.buffer.slice(next.index + next[0].length);
    }

    return { files, edits, deletes, deps, apis };
  }

  /**
   * The chat reply shown to the user. Prefer the trailing summary the model
   * writes AFTER the last file (rich Markdown); fall back to the leading note
   * (and to whatever prose exists when no files were emitted at all). Any
   * dangling partial <file …> or <edit …> fragment left in the buffer is stripped.
   */
  getReply(): string {
    // A directive cut off mid-way is dropped too: an unfinished <api> holds a key.
    const tail = this.buffer.replace(/<(?:file|edit|api)\b[\s\S]*$/, "").trim();
    return tail || this.note.trim();
  }
}

export interface SalvagedGeneration {
  files: ParsedFile[];
  deletes: string[];
  /** The model's own summary, so the chat shows prose instead of the raw JSON. */
  note: string;
}

/**
 * Recover files from an answer that came back as the legacy JSON payload
 * (`{"files": …, "deleted": …, "note": …}`) instead of <file> blocks. Returns
 * null when the text isn't that shape.
 *
 * The prompt forbids JSON, but a model that drifts here used to fail SILENTLY:
 * zero blocks parsed → nothing written → the user reads "แก้ไขเรียบร้อยแล้ว"
 * while the app is untouched, and burns turns repeating the request. Same
 * trust-boundary tolerance as sanitizeCss: hold the contract in the prompt,
 * and don't throw away work the model actually did. Callers log when it fires,
 * so the drift stays visible instead of becoming the quiet normal.
 */
export function salvageJsonFiles(raw: string): SalvagedGeneration | null {
  const unfenced = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/, "");
  const start = unfenced.indexOf("{");
  const end = unfenced.lastIndexOf("}");
  if (start === -1 || end <= start) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(unfenced.slice(start, end + 1));
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null) return null;
  const obj = parsed as Record<string, unknown>;

  const files: ParsedFile[] = [];
  // Both shapes seen in the wild: an array of {path, content} and a
  // {path: contents} map (the original JSON contract).
  if (Array.isArray(obj.files)) {
    for (const entry of obj.files) {
      if (typeof entry !== "object" || entry === null) continue;
      const e = entry as Record<string, unknown>;
      const content = typeof e.content === "string" ? e.content : e.contents;
      if (typeof e.path === "string" && typeof content === "string") {
        files.push({ path: e.path, content });
      }
    }
  } else if (typeof obj.files === "object" && obj.files !== null) {
    for (const [path, content] of Object.entries(obj.files)) {
      if (typeof content === "string") files.push({ path, content });
    }
  }

  const deletes = Array.isArray(obj.deleted)
    ? obj.deleted.filter((d): d is string => typeof d === "string")
    : [];
  if (files.length === 0 && deletes.length === 0) return null;

  return { files, deletes, note: typeof obj.note === "string" ? obj.note.trim() : "" };
}
