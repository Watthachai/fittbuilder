"use client";

import type { ModuleKind } from "./systems";
import type { SystemView } from "./systems-server";

/**
 * The studio's, the project list's and the system page's way to the system
 * routes. Every call answers the route's Thai message on failure.
 */

export type { SystemView, SystemModuleView } from "./systems-server";

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { "content-type": "application/json", ...(init?.headers ?? {}) } });
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(body.error ?? `ทำรายการไม่สำเร็จ (HTTP ${res.status})`);
  return body;
}

export const getSystem = (id: string) => call<{ system: SystemView }>(`/api/systems/${id}`).then((b) => b.system);

export const systemOf = (projectId: string) => call<{ system: SystemView | null }>(`/api/systems/of/${projectId}`).then((b) => b.system);

export const makeSystem = (projectId: string, name: string) =>
  call<{ id: string }>("/api/systems", { method: "POST", body: JSON.stringify({ projectId, name }) }).then((b) => b.id);

export const renameSystem = (id: string, name: string) =>
  call<{ ok: true }>(`/api/systems/${id}`, { method: "PATCH", body: JSON.stringify({ name }) });

export const linkExisting = (id: string, projectId: string, kind: ModuleKind = "B") =>
  call<{ code: string }>(`/api/systems/${id}/modules`, { method: "POST", body: JSON.stringify({ projectId, kind }) }).then((b) => b.code);

export const addNewModule = (id: string, name: string, kind: ModuleKind = "B") =>
  call<{ projectId: string; code: string }>(`/api/systems/${id}/modules/new`, { method: "POST", body: JSON.stringify({ name, kind }) });

export const markCrnOwned = (id: string, projectId: string, crnOwned: boolean) =>
  call<{ ok: true }>(`/api/systems/${id}/modules/${projectId}`, { method: "PATCH", body: JSON.stringify({ crnOwned }) });

export const unlinkModule = (id: string, projectId: string) =>
  call<{ ok: true }>(`/api/systems/${id}/modules/${projectId}`, { method: "DELETE" });

export const listSystems = (orgId: string) =>
  call<{ systems: { id: string; name: string }[] }>(`/api/systems?orgId=${encodeURIComponent(orgId)}`).then((b) => b.systems);

/** A timestamp as a short Thai date in Bangkok time, e.g. "9 ธ.ค. 69". */
export const shownDate = (iso: string) =>
  new Date(iso).toLocaleDateString("th-TH", { day: "numeric", month: "short", year: "2-digit", timeZone: "Asia/Bangkok" });
