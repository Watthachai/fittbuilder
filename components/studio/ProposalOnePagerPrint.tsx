"use client";

import type { ProposalDoc } from "@/lib/proposal";
import { pageOneLabels } from "@/lib/proposal-onepager";

/**
 * Page one of a proposal: sections 3–11 of the reference template (the
 * letterhead and the subject are ProposalPrint's). Each section carries
 * `data-sec` so the panel can measure it against its line budget.
 *
 * The demo tag prints only for a case in the confirmed demoReady list — the
 * page must never invite the customer to try something nobody can press.
 */
export default function ProposalOnePagerPrint({ doc }: { doc: ProposalDoc }) {
  const p = doc.onePager;
  const f = doc.facts;
  const l = pageOneLabels(f);
  const ready = p.hardest.demoCase.trim() !== "" && f.demoReady.includes(p.hardest.demoCase);
  const heard = p.heard.filter((x) => x.trim());
  const compare = p.compare.filter((r) => r.topic.trim() || r.today.trim() || r.start.trim());
  const steps = p.hardest.steps.filter((x) => x.trim());
  const whyUs = p.whyUs.filter((x) => x.lead.trim() || x.text.trim());
  const lowRisk = p.lowRisk.filter((x) => x.lead.trim() || x.text.trim());

  return (
    <section className="p-one">
      {p.summary.trim() && (
        <div className="p-one-summary" data-sec="summary">
          <strong>{l.summary}</strong> {p.summary}
        </div>
      )}

      {heard.length > 0 && (
        <div className="p-one-sec" data-sec="heard">
          <h2>{l.heard}</h2>
          <ul>
            {heard.map((x, i) => (
              <li key={i}>{x}</li>
            ))}
          </ul>
        </div>
      )}

      {p.criteria.trim() && (
        <p className="p-one-criteria" data-sec="criteria">
          <strong>{l.criteria}</strong> {p.criteria}
        </p>
      )}

      {compare.length > 0 && (
        <div className="p-one-sec" data-sec="compare">
          <h2>{l.compare}</h2>
          <table className="p-one-compare">
            <thead>
              <tr>
                {l.compareHeads.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {compare.map((r, i) => (
                <tr key={i}>
                  <th>{r.topic}</th>
                  <td className="p-one-today">{r.today}</td>
                  <td>{r.start}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(p.hardest.title.trim() || steps.length > 0) && (
        <div className="p-one-sec" data-sec="hardest">
          <h2>{l.hardest}</h2>
          <div className="p-one-hard">
            <p className="p-one-hard-title">{l.hardestCase(p.hardest.title, ready)}</p>
            {steps.length > 0 && (
              <ol>
                {steps.map((x, i) => (
                  <li key={i}>{x}</li>
                ))}
              </ol>
            )}
          </div>
        </div>
      )}

      {(whyUs.length > 0 || lowRisk.length > 0) && (
        <div className="p-one-pair">
          <div className="p-one-sec" data-sec="whyUs">
            <h2>{l.whyUs}</h2>
            <ul>
              {whyUs.map((x, i) => (
                <li key={i}>
                  <strong>{x.lead}</strong> {x.text}
                </li>
              ))}
            </ul>
          </div>
          <div className="p-one-sec" data-sec="lowRisk">
            <h2>{l.lowRisk}</h2>
            <ul>
              {lowRisk.map((x, i) => (
                <li key={i}>
                  <strong>{x.lead}</strong> {x.text}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {p.excludedShort.trim() && (
        <p className="p-one-excl" data-sec="excluded">
          {l.excluded(p.excludedShort)}
        </p>
      )}

      {p.nextStep.trim() && (
        <div className="p-one-next" data-sec="nextStep">
          <strong>{l.nextStep}</strong> {p.nextStep}
        </div>
      )}
    </section>
  );
}
