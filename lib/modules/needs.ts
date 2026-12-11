import { MODULES } from "./registry";
import type { Module } from "./types";

/** The module that owns an entity. */
export const providerOf = (entity: string) => MODULES.find((m) => m.provides.includes(entity));

/**
 * Everything `picked` transitively needs, the picks excluded.
 *
 * Adding the accounting system without purchasing produces a ledger with no
 * suppliers in it. The catalogue knows that, so the basket resolves it instead
 * of letting someone discover it after the project is built.
 */
export function closureOf(picked: Module[]): Module[] {
  const seen = new Map<string, Module>();
  const walk = (m: Module) => {
    for (const entity of m.needs) {
      const owner = providerOf(entity);
      if (!owner || seen.has(owner.id)) continue;
      seen.set(owner.id, owner);
      walk(owner);
    }
  };
  for (const m of picked) walk(m);
  for (const m of picked) seen.delete(m.id);
  return [...seen.values()];
}

/** The picks and every module they read from: a selection a project can be built from. */
export const withNeeded = (picked: Module[]): Module[] => [...picked, ...closureOf(picked)];
