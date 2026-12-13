import type { ProposalDoc, ProposalStep } from "@/lib/proposal";
import type { ProposalModule } from "@/lib/proposal-modules";

/**
 * Asking /api/proposal-modules to split the system into modules — shared by
 * the modules box and the facts step, which needs modules before it can ask
 * about the rollout.
 */

/** One entry per screen name, with the modals that open from it — a modal goes where its screen goes. */
export function moduleScreens(doc: ProposalDoc, steps: ProposalStep[]): { name: string; does: string; modals: string[] }[] {
  const unique = [...new Map(steps.map((st) => [st.name.trim(), st])).values()];
  return unique
    .filter((st) => !st.parent)
    .map((st) => ({
      name: st.name.trim(),
      does: doc.screenDocs[st.name.trim()]?.does ?? "",
      modals: unique.filter((m) => m.parent?.trim() === st.name.trim()).map((m) => m.name.trim()),
    }));
}

/** The modules, or an Error carrying the route's Thai message. */
export async function requestModules(input: {
  projectId: string;
  projectName: string;
  doc: ProposalDoc;
  screens: { name: string; does: string; modals: string[] }[];
}): Promise<ProposalModule[]> {
  const res = await fetch("/api/proposal-modules", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      projectId: input.projectId,
      projectName: input.projectName,
      context: input.doc.context,
      features: input.doc.points.map((p) => p.feature.trim()).filter(Boolean),
      screens: input.screens,
    }),
  });
  const data = (await res.json()) as { modules?: ProposalModule[]; error?: string };
  if (!res.ok || !data.modules) throw new Error(data.error ?? "แตกเป็นโมดูลไม่สำเร็จ");
  return data.modules;
}
