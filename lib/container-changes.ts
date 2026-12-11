import type { ProjectFiles } from "@/lib/types";

/**
 * The files in the container that differ from what the studio last wrote there.
 *
 * The container is booted with the project's files and from then on the
 * project moves on without it: a PRD rewritten by its agent, or a fix the team
 * writes into the project, never reaches the container. Taking only what changed
 * INSIDE the container — a package installed from the Shell, the lockfile npm
 * wrote — is what lets the Code panel mirror the container without handing those
 * newer files back their boot-time text.
 */
export function changedInContainer(tree: ProjectFiles, written: ReadonlyMap<string, string>): ProjectFiles {
  const changed: ProjectFiles = {};
  for (const [path, contents] of Object.entries(tree)) {
    if (written.get(path) !== contents) changed[path] = contents;
  }
  return changed;
}
