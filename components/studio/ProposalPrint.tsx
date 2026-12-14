"use client";

import { safeAccent, thaiDate, thaiDateShort, type QuoteDoc } from "@/lib/quote";
import {
  howLines,
  proposalSteps,
  screenDocFor,
  proposalTimeline,
  stepJourney,
  textBlocks,
  type ProposalDoc,
} from "@/lib/proposal";
import { partPoints } from "@/lib/proposal-modules";
import { orderedModules, rolloutLabel } from "@/lib/proposal-facts";
import { hasOnePager, pageOneLabels } from "@/lib/proposal-onepager";
import { moduleTitle, prepareLine, scopeIntro } from "@/lib/proposal-growth";
import { CircleCheck } from "lucide-react";
import ProposalOnePagerPrint from "./ProposalOnePagerPrint";
import ProposalGrowthPrint from "./ProposalGrowthPrint";
import type { Shot } from "@/lib/shots";
import { Row, wordSafe } from "./QuotationPrint";

/**
 * The proposal on paper. Same construction as QuotationPrint and for the same
 * reasons — a portal onto document.body, hard-coded light palette, and one real
 * <table> so the letterhead repeats on every printed page (see the long comment
 * there; it is the load-bearing decision and it is not restated here).
 *
 * What is different is what the paper is allowed to say. This sheet argues —
 * problem, feature, outcome, the walk through the real system — and it names no
 * money. Where the reader would ask "so what does it cost", it points at the
 * quotation by number. Every figure it does carry (days, review window,
 * included maintenance) is read off the quotation through proposalTimeline,
 * never typed here, so the two sheets in the envelope cannot disagree.
 *
 * It carries no "ตัวอย่าง" mark: only the quotation is approved (case #50).
 */
/** A CSS string literal: quoted, with what would end the string or the <style> escaped. */
const cssString = (s: string) =>
  `"${s
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    // Any newline ends a CSS string (\n, \r, \f), and the line separators and the
    // other control characters have no place in a footer: all become a space.
    .replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ")
    .replace(/</g, "\\3c ")}"`;

/**
 * The story paper's page furniture in the page margin, as in the owner's v20:
 * page one carries our address, the others our name and tagline, and every page
 * "หน้า x / y" — which a repeating table footer cannot count. Margin boxes of a
 * named page (Chrome 131+); the strings are per document, hence inline.
 */
function storyPageCss(first: string, rest: string): string {
  return [
    `@page fitt-proposal { size: A4; margin: 0 0 10mm 0;`,
    `  @bottom-left { content: ${cssString(rest)}; font: 7.5pt Anuphan, sans-serif; color: #6b7280; padding-left: 14mm; vertical-align: top; }`,
    `  @bottom-right { content: "หน้า " counter(page) " / " counter(pages); font: 7.5pt Anuphan, sans-serif; color: #6b7280; padding-right: 14mm; vertical-align: top; } }`,
    `@page fitt-proposal:first { @bottom-left { content: ${cssString(first)}; } }`,
  ].join(" ");
}

export default function ProposalPrint({
  doc,
  quote,
  shots,
  probe = false,
}: {
  doc: ProposalDoc;
  /** The priced scope this proposal points at — null when none exists yet. */
  quote: QuoteDoc | null;
  shots: Shot[];
  /**
   * Laid out off screen only to be measured (the page-1 fit check): it must
   * not carry #fitt-print-root, or printSheet could find it before the real
   * sheet and wait on the wrong paper's pictures.
   */
  probe?: boolean;
}) {
  const brand = doc.brand;
  const accent = safeAccent(brand.accent);
  const steps = proposalSteps(shots, quote);
  const time = proposalTimeline(quote);
  const points = doc.points.filter((p) => p.problem.trim() || p.feature.trim());
  const excluded = doc.excluded.filter((x) => x.trim());
  const quoteNo = doc.quoteNo.trim() || quote?.quoteNo?.trim() || "";
  // With a first page the paper follows the reference: page one in the
  // customer's words, then the detail, the scope in rollout order, service.
  const story = hasOnePager(doc);
  const modules = story ? orderedModules(doc.modules, doc.facts) : doc.modules;
  const service = doc.onePager.service.filter((x) => x.trim());
  const footline = [brand.name, brand.address, brand.taxId ? `เลขผู้เสียภาษี ${brand.taxId}` : ""].filter(Boolean).join(" · ");
  const tagline = [brand.name, brand.tagline].filter((x) => x.trim()).join(" · ");
  const to = [doc.customerAttn, doc.customerName].filter((x) => x.trim()).join(" · ");
  const prepare = story ? prepareLine(doc.growth) : "";

  return (
    <div id={probe ? undefined : "fitt-print-root"} className={story ? "fitt-paper p-story" : "fitt-paper"} style={{ ["--accent" as string]: accent }}>
      {story && !probe && <style dangerouslySetInnerHTML={{ __html: storyPageCss(footline, tagline) }} />}
      <table className="q-sheet">
        <thead>
          <tr>
            <td>
              <div className="q-top">
                <div className="q-mark">
                  {brand.logoUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={brand.logoUrl} alt="" className="q-logo" />
                  )}
                </div>
                <div className="q-title">
                  <h1>ข้อเสนอโครงการ</h1>
                  {story ? (
                    <p className="p-meta-line">
                      <span>เลขที่ :</span> <strong>{doc.proposalNo || "—"}</strong> · <span>วันที่ :</span> <strong>{thaiDateShort(doc.issuedAt)}</strong>
                    </p>
                  ) : (
                  <table className="q-meta">
                    <tbody>
                      <tr>
                        <th>เลขที่ :</th>
                        <td>{doc.proposalNo || "—"}</td>
                      </tr>
                      <tr>
                        <th>วันที่ :</th>
                        <td>{thaiDateShort(doc.issuedAt)}</td>
                      </tr>
                      {doc.showQuoteRef && quoteNo && (
                        <tr>
                          <th>อ้างถึงใบเสนอราคา :</th>
                          <td>{quoteNo}</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                  )}
                </div>
              </div>
              {/* The owner's v20: the customer under the letterhead on every page. */}
              {story && to && (
                <p className="p-to-line">
                  <span>เรียน :</span> <strong>{to}</strong>
                </p>
              )}
            </td>
          </tr>
        </thead>

        <tfoot>
          <tr>
            <td>
              {/* No product mark down here — the owner decided the paper carries
                  none. The tfoot stays even when empty: table-footer-group is what
                  makes multi-page printing paginate correctly. With a first page,
                  our address moves here from beside the customer (template §1). */}
              {/* Story papers print their footer in the page margin (storyPageCss). */}
            </td>
          </tr>
        </tfoot>

        <tbody>
          <tr>
            <td>
              {/* The two parties print once, at the top of page one. They are not page
                  furniture: Chrome repeats a table header only while it is short against
                  the page, and with both parties in it a sender with a long address lost
                  the letterhead on every page after the first (case #57). */}
              <div className="q-parties">
                <table className="q-to">
                  <tbody>
                    {!story && <Row label="เรียน :" value={doc.customerAttn} />}
                    {!story && <Row label="ชื่อ :" value={doc.customerName} strong />}
                    <Row label="ที่อยู่ :" value={doc.customerAddress} />
                    <Row label="โทร. :" value={doc.customerPhone} />
                  </tbody>
                </table>
                {/* Same order as the quotation: company identity on top,
                    the sales contact ("นำเสนอโดย" + person + phone) together
                    at the bottom. */}
                <div className="q-from">
                  {brand.name && <p className="q-from-name">{wordSafe(brand.name)}</p>}
                  {!story && brand.address && <p className="q-from-line">{brand.address}</p>}
                  {!story && brand.taxId && (
                    <p className="q-from-line">เลขประจำตัวผู้เสียภาษี : {brand.taxId}</p>
                  )}
                  {(doc.presentedBy || brand.contact) &&
                    (story ? (
                      // The owner's v20: "นำเสนอโดย {person}" on one line, the contact under it.
                      <div className="q-from-by">
                        <p className="q-from-person">
                          <span className="q-from-label">นำเสนอโดย</span> {doc.presentedBy}
                        </p>
                        {brand.contact && <p className="q-from-line">{brand.contact}</p>}
                      </div>
                    ) : (
                      <div className="q-from-by">
                        <p className="q-from-label">นำเสนอโดย</p>
                        {doc.presentedBy && <p className="q-from-person">{doc.presentedBy}</p>}
                        {brand.contact && <p className="q-from-line">{brand.contact}</p>}
                      </div>
                    ))}
                </div>
              </div>
              {doc.subject && <p className="q-subject">เรื่อง : {doc.subject}</p>}

              {story && <ProposalOnePagerPrint doc={doc} />}

              {!story && doc.context.trim() && (
                <section className="q-block p-context">
                  <h2>สภาพการทำงานในปัจจุบัน</h2>
                  {textBlocks(doc.context).map((b, i) =>
                    b.kind === "para" ? (
                      <p key={i}>{b.text}</p>
                    ) : (
                      <ol key={i}>
                        {b.items.map((x, j) => (
                          <li key={j}>{x}</li>
                        ))}
                      </ol>
                    )
                  )}
                </section>
              )}

              {points.length > 0 && (
                <section className="q-block">
                  <h2>{story ? "รายละเอียดแต่ละงาน" : "ระบบนี้แก้ปัญหาอะไรให้บ้าง"}</h2>
                  <table className="p-points">
                    <thead>
                      <tr>
                        <th>ปัญหาที่พบวันนี้</th>
                        <th>สิ่งที่ระบบทำให้</th>
                        <th>ผลที่ได้</th>
                      </tr>
                    </thead>
                    <tbody>
                      {points.map((p) => (
                        <tr key={p.id}>
                          <td>
                            {p.title ? <strong className="p-row-title">{p.title}</strong> : null}
                            {p.problem || "—"}
                          </td>
                          <td>{p.feature || "—"}</td>
                          <td>
                            {story && (
                              <span className="p-ok">
                                <CircleCheck size={13} aria-hidden />
                              </span>
                            )}
                            {p.outcome || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </section>
              )}

              {story && doc.growth && <ProposalGrowthPrint growth={doc.growth} customerShort={doc.facts.customerShort || doc.customerName} />}

              {/* The short edition states the scope by module instead of walking
                  every screen; with a first page both editions state it. */}
              {(doc.short || story) && (modules.length > 0 || (story && service.length > 0)) && (
                <section className="q-block">
                  <h2>ขอบเขตงาน</h2>
                  {story && scopeIntro(modules.map((m) => m.name)) && <p className="p-scope-intro">{scopeIntro(modules.map((m) => m.name))}</p>}
                  {modules.map((m, i) => (
                    <div key={m.id} className="p-mod">
                      <p className="p-mod-name">
                        <span className="p-n">{i + 1}</span> {story ? moduleTitle(m.name) : m.name}
                        {story && rolloutLabel(doc.facts, m.name) && (
                          <span className="p-chip">{rolloutLabel(doc.facts, m.name)}</span>
                        )}
                      </p>
                      {m.parts.map((p, j) => (
                        <div key={p.id} className="p-part">
                          <p className="p-part-name">
                            <span className="p-n">
                              {i + 1}.{j + 1}
                            </span>{" "}
                            {p.name}
                          </p>
                          {partPoints(p).length > 0 && (
                            <ul>
                              {partPoints(p).map((x, k) => (
                                <li key={k}>{x}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      ))}
                    </div>
                  ))}
                  {/* The owner's v20: installation and service is the scope's last numbered part. */}
                  {story && service.length > 0 && (
                    <div className="p-mod">
                      <p className="p-mod-name">
                        <span className="p-n">{modules.length + 1}</span> การติดตั้งและบริการ
                      </p>
                      <ul className="p-service">
                        {service.map((x, i) => (
                          <li key={i}>{x}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </section>
              )}

              {story && excluded.length > 0 && (
                <p className="p-excl-inline">
                  <strong>ไม่รวมในเฟสนี้:</strong> {excluded.join(" · ")}
                </p>
              )}
              {prepare && (
                <p className="p-excl-inline">
                  <strong>สิ่งที่ลูกค้าต้องจัดเตรียม:</strong> {prepare}
                </p>
              )}

              {!doc.short && doc.showSteps && steps.length > 0 && (
                <section className="q-block">
                  <h2>การใช้งานจริง — เดินให้ดูทีละหน้า ({steps.length})</h2>
                  {/* One screen per row, manual-style: picture on the left,
                      what/how/result on the right. The three labelled lines
                      come from doc.screenDocs — written by the AI pass or by
                      hand — and the quotation's one-liner is the fallback so
                      an undocumented screen still says something true. */}
                  {steps.map((s, i) => {
                    const route = stepJourney(s);
                    const manual = screenDocFor(doc, s.name);
                    return (
                      <div key={s.id} className="p-step">
                        {/* Off, the manual takes the full width (.p-doc is flex: 1). */}
                        {doc.showShots && (
                          <div className="p-shot">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={s.url} alt={s.name} />
                          </div>
                        )}
                        <div className="p-doc">
                          <p className="p-doc-head">
                            <span className="p-n">ขั้นตอนที่ {i + 1}</span> ·{" "}
                            <strong>{s.name}</strong>
                          </p>
                          {/* One origin line, not two: "เปิดจากหน้า X" already
                              says whose window this is. */}
                          {route ? (
                            <p className="p-route">{route}</p>
                          ) : s.parent ? (
                            <p className="p-route">หน้าต่างย่อยของ {s.parent}</p>
                          ) : null}
                          {manual ? (
                            <table className="p-manual">
                              <tbody>
                                {manual.does && (
                                  <tr>
                                    <th>ทำอะไร</th>
                                    <td>{manual.does}</td>
                                  </tr>
                                )}
                                {howLines(manual.how).length > 0 && (
                                  <tr>
                                    <th>ขั้นตอน</th>
                                    <td>
                                      {/* Numbered under the row's own number —
                                          ขั้นตอนที่ 2 walks as 2.1, 2.2 — so the
                                          paper reads as one continuous procedure. */}
                                      {howLines(manual.how).map((line, j) => (
                                        <p key={j} className="p-how-line">
                                          <span className="p-how-n">
                                            {i + 1}.{j + 1}
                                          </span>
                                          {line}
                                        </p>
                                      ))}
                                    </td>
                                  </tr>
                                )}
                                {manual.result && (
                                  <tr>
                                    <th>ผลลัพธ์</th>
                                    <td>{manual.result}</td>
                                  </tr>
                                )}
                              </tbody>
                            </table>
                          ) : s.note ? (
                            <p className="p-note">{s.note}</p>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </section>
              )}

              {time.known && !(story && doc.short) && (
                <section className="q-block">
                  <h2>ขั้นตอนและระยะเวลา</h2>
                  <div className="p-time">
                    {/* A quotation priced by the unit counts no man-days; "0 วันทำการ" is not a schedule. */}
                    {time.buildDays > 0 && (
                      <div>
                        <strong>{time.buildDays}</strong> วันทำการ
                        <p>พัฒนาและติดตั้งตามขอบเขต</p>
                      </div>
                    )}
                    <div>
                      <strong>{time.reviewDays}</strong> วัน
                      <p>ตรวจรับหลังส่งมอบ</p>
                    </div>
                    {time.includedMonths > 0 && (
                      <div>
                        <strong>{time.includedMonths}</strong> เดือนแรก
                        <p>ดูแลระบบรวมในราคาโครงการ</p>
                      </div>
                    )}
                  </div>
                </section>
              )}

              {!story && excluded.length > 0 && (
                <section className="q-block p-excl">
                  <h2>สิ่งที่ไม่รวมในเฟสนี้</h2>
                  <ul>
                    {excluded.map((x, i) => (
                      <li key={i}>{x}</li>
                    ))}
                  </ul>
                </section>
              )}

              {doc.showQuoteRef && (!story || quoteNo) && (
                <section className="q-block p-price">
                  <h2>ราคาและเงื่อนไขการชำระเงิน</h2>
                  <p>
                    {quoteNo
                      ? `ตามใบเสนอราคาเลขที่ ${quoteNo} ที่แนบมาพร้อมเอกสารฉบับนี้`
                      : "ตามใบเสนอราคาที่แนบมาพร้อมเอกสารฉบับนี้"}
                  </p>
                </section>
              )}

              {story && doc.onePager.nextStep.trim() ? (
                <div className="p-one-next">
                  <strong>{pageOneLabels(doc.facts).nextStep}</strong> {doc.onePager.nextStep}
                </div>
              ) : (
                !story && doc.closing.trim() && <p className="p-close">{doc.closing}</p>
              )}

              <section className="q-sign">
                <div>
                  <div className="q-line" />
                  <p>ลงนามผู้เสนอ</p>
                  <p className="q-sign-date">วันที่ {thaiDate(doc.issuedAt)}</p>
                </div>
                <div>
                  <div className="q-line" />
                  <p>ลงนามผู้รับข้อเสนอ</p>
                  <p className="q-sign-date">วันที่ ........./........./.........</p>
                </div>
              </section>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}
