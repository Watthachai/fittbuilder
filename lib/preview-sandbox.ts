/** What every demo frame allows: run, talk to its own origin, submit forms. */
const BASE = "allow-scripts allow-same-origin allow-forms";

/**
 * Sandbox of the frame a demo runs in when the project comes from the database:
 * the studio preview and short share links (/share/<token>), both made by a
 * signed-in member. allow-downloads: a demo may hand the viewer a file, e.g. an
 * Excel export.
 */
export const PREVIEW_SANDBOX = `${BASE} allow-downloads`;

/**
 * A short link's project was shared from the studio; a fragment link (/share#…)
 * carries a whole project in the address, which anyone can write — that frame
 * may not hand out files on our domain.
 */
export function sandboxForShare(kind: "short" | "fragment"): string {
  return kind === "short" ? PREVIEW_SANDBOX : BASE;
}
