"use client";

import {
  annualLine,
  BILLING_CYCLE_LABEL,
  dueLine,
  formatTHB,
  maintenanceTotals,
  marketComparison,
  paymentHead,
  paymentSchedule,
  quoteTotals,
  lineTotal,
  rowBasis,
  accentInk,
  safeAccent,
  thaiDate,
  thaiDateShort,
  validUntil,
  type QuoteDoc,
  lumpSumScope,
  discountRate,
  percentText,
  printsPrice,
} from "@/lib/quote";
import { acceptanceClauses } from "@/lib/quote-clauses";
import { numberLine, quoteTitle, revisionNote } from "@/lib/quote-number";
import { quoteSheet } from "@/lib/quote-sheet";
import type { ProposalModule } from "@/lib/proposal-modules";
import type { Shot } from "@/lib/shots";
import { DraftMark } from "./DocPreview";
import { CoverDetail, CoverSummary } from "./QuotationSheet";

/**
 * The paper. Rendered into a portal on document.body so the print stylesheet
 * can hide every sibling and leave exactly this on the page.
 *
 * Always light, never the studio's midnight theme: this is printed, and a black
 * page is both unreadable on paper and a quarter of a toner cartridge. The
 * colours are hard-coded rather than tokenised for the same reason — a theme
 * change must not silently alter a document a customer has already signed. The
 * single exception is the accent, which is a brand field: the whole point of the
 * partner programme is that this is not our document.
 *
 * ---- why the outer <table> ----
 *
 * A quotation that runs to two pages must carry its letterhead and its footer
 * on BOTH, or page two is an anonymous sheet of numbers. `position: fixed`
 * repeats unreliably across browsers; `display: table-header-group` on a real
 * <thead> is the one mechanism that has worked since print stylesheets existed.
 * So the whole document is one table: <thead> is the page furniture, <tfoot> is
 * the mark, and every section lives in a single <tbody> cell.
 */
export default function QuotationPrint({
  doc,
  shots,
  modules,
  draft,
}: {
  /** Not yet approved: the paper carries the "ตัวอย่าง" mark, on screen and on every printed page. */
  draft: boolean;
  doc: QuoteDoc;
  shots: Shot[];
  /** The proposal's modules — the sections of the "cover" layout's detail. */
  modules: ProposalModule[];
}) {
  const t = quoteTotals(doc);
  const annual = annualLine(doc);
  const sheet = doc.layout === "cover" ? quoteSheet(doc, modules) : null;
  const market = marketComparison(doc);
  const plan = paymentSchedule(doc);
  // Each instalment is a share of the price before VAT, with VAT added on it.
  const withVat = doc.vatPercent > 0;
  const ma = maintenanceTotals(doc.ma);
  const clauses = acceptanceClauses(doc);
  const brand = doc.brand;
  const accent = safeAccent(brand.accent);
  const headline = doc.headline.text.trim();
  const revision = revisionNote(doc);
  // Thumbnails are the point of the inventory: the customer sees what they are
  // buying, not just a list of names.
  const gallery = shots.filter((s) => s.url);

  return (
    <div
      id="fitt-print-root"
      className="fitt-paper"
      style={{ ["--accent" as string]: accent, ["--accent-ink" as string]: accentInk(accent) }}
    >
      {draft && <DraftMark />}
      <table className="q-sheet">
        {/* Page furniture — repeats on every printed page: the logo, the title and the
            number, nothing more, so it stays short enough for the browser to repeat it. */}
        <thead>
          <tr>
            <td>
              <div className="q-top">
                {/* Logo only. The company name already prints below in the
                    "นำเสนอโดย" block and again in the footer — a third copy up
                    here read as a duplicate, not as a letterhead. */}
                <div className="q-mark">
                  {brand.logoUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={brand.logoUrl} alt="" className="q-logo" />
                  )}
                </div>
                <div className="q-title">
                  <h1>{quoteTitle(doc)}</h1>
                  <table className="q-meta">
                    <tbody>
                      {/* Above the number: the first thing read under the title (case #56). */}
                      {headline && (
                        <tr className={doc.headline.accent ? "q-headline is-accent" : "q-headline"}>
                          <td colSpan={2}>{headline}</td>
                        </tr>
                      )}
                      <tr>
                        <th>เลขที่ :</th>
                        <td>{numberLine(doc)}</td>
                      </tr>
                      <tr>
                        <th>วันที่ :</th>
                        <td>{thaiDateShort(doc.issuedAt)}</td>
                      </tr>
                      <tr>
                        <th>ยืนราคาถึง :</th>
                        <td>{thaiDateShort(validUntil(doc))}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </td>
          </tr>
        </thead>

        <tfoot>
          <tr>
            <td>
              {/* Nothing prints down here — the letterhead tops every page, and
                  the owner decided the paper carries no product mark.
                  The empty tfoot stays: table-footer-group is what makes multi-
                  page printing paginate correctly. */}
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
                {/* Recipient — labelled lines, read as a form by whoever checks
                    the legal entity against the tax address. */}
                <table className="q-to">
                  <tbody>
                    <Row label="เรียน :" value={doc.customerAttn} />
                    <Row label="ชื่อ :" value={doc.customerName} strong />
                    <Row label="ที่อยู่ :" value={doc.customerAddress} />
                    <Row label="โทร. :" value={doc.customerPhone} />
                  </tbody>
                </table>

                {/* The quoting party's identity sits on top — company name,
                    address, tax id — because that is the legal entity the
                    customer is contracting with. The sales contact ("นำเสนอโดย"
                    + person + phone) travels together at the bottom: who to
                    call, kept apart from who is billing. */}
                <div className="q-from">
                  {brand.name && <p className="q-from-name">{wordSafe(brand.name)}</p>}
                  {brand.address && <p className="q-from-line">{brand.address}</p>}
                  {brand.taxId && (
                    <p className="q-from-line">เลขประจำตัวผู้เสียภาษี : {brand.taxId}</p>
                  )}
                  {(doc.presentedBy || brand.contact) && (
                    <div className="q-from-by">
                      <p className="q-from-label">นำเสนอโดย</p>
                      {doc.presentedBy && <p className="q-from-person">{doc.presentedBy}</p>}
                      {brand.contact && <p className="q-from-line">{brand.contact}</p>}
                    </div>
                  )}
                </div>
              </div>
              {doc.subject && <p className="q-subject">เรื่อง : {doc.subject}</p>}

              {sheet ? (
                <CoverSummary doc={doc} sheet={sheet} />
              ) : (
                <>
                  <table className="q-items">
                    <thead>
                      <tr>
                        <th className="q-n" />
                        <th>รายละเอียด / Description</th>
                        <th className="q-r">ราคา / Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {/* One agreed figure: the scope still prints in full, but as
                          the description of a single line rather than as prices to
                          be argued with one by one. */}
                      {doc.lumpSum.enabled && (
                        <tr className="q-lump">
                          <td className="q-n">1</td>
                          <td>
                            <div>
                              <span className="q-name">
                                {doc.lumpSum.title || doc.subject || "—"}
                              </span>
                              <span className="q-note">{lumpSumScope(doc)}</span>
                            </div>
                          </td>
                          <td className="q-r">{formatTHB(t.subtotal)}</td>
                        </tr>
                      )}
                      {!doc.lumpSum.enabled && doc.rows.map((r, i) => (
                        <tr key={r.id}>
                          <td className="q-n">{i + 1}</td>
                          <td>
                            <div className={r.sub ? "q-sub-item" : ""}>
                              {r.sub && r.parent && (
                                <span className="q-of">modal ของ {r.parent}</span>
                              )}
                              <span className="q-name">{r.name || "—"}</span>
                              {/* What the price is made of. Small and grey — it
                                  justifies the number without competing with it. */}
                              {doc.showBasis && printsPrice(r, doc.ratePerDay) && (
                                <span className="q-basis">{rowBasis(r, doc.ratePerDay)}</span>
                              )}
                              {r.note && <span className="q-note">{r.note}</span>}
                            </div>
                          </td>
                          <td className="q-r">
                            {printsPrice(r, doc.ratePerDay) && formatTHB(lineTotal(r, doc.ratePerDay))}
                          </td>
                        </tr>
                      ))}
                      {!doc.lumpSum.enabled && doc.rows.length === 0 && (
                        <tr>
                          <td className="q-n" />
                          <td className="q-empty">—</td>
                          <td className="q-r">0</td>
                        </tr>
                      )}
                      {annual && <AnnualRow annual={annual} />}
                    </tbody>
                  </table>

                  <table className="q-sum">
                    <tbody>
                      <tr>
                        <th>ราคารวม / Total</th>
                        <td>{formatTHB(t.subtotal)}</td>
                      </tr>
                      {t.discount > 0 && (
                        <tr>
                          <th>ส่วนลด / Discount {discountRate(doc.discount)}</th>
                          <td>−{formatTHB(t.discount)}</td>
                        </tr>
                      )}
                      {doc.vatPercent > 0 && (
                        <tr>
                          <th>ภาษีมูลค่าเพิ่ม / Vat {doc.vatPercent}%</th>
                          <td>{formatTHB(t.vat)}</td>
                        </tr>
                      )}
                      <tr className="q-net">
                        <th>ราคาสุทธิ / Net</th>
                        <td>{formatTHB(t.grand)}</td>
                      </tr>
                    </tbody>
                  </table>
                </>
              )}

              {/* The saving, stated as an estimate and attributed to nobody but
                  the sender — it is their claim about their market, made
                  editable in the panel for exactly that reason. */}
              {market && (
                <section className="q-market">
                  <table>
                    <tbody>
                      <tr>
                        <th>ราคาตลาดโดยประมาณสำหรับขอบเขตงานนี้</th>
                        <td className="q-strike">{formatTHB(market.market)}</td>
                      </tr>
                      <tr>
                        <th>ราคาที่เสนอ</th>
                        <td>{formatTHB(market.quoted)}</td>
                      </tr>
                      <tr className="q-save">
                        <th>ประหยัด</th>
                        <td>
                          {formatTHB(market.saved)} ({market.percent}%)
                        </td>
                      </tr>
                    </tbody>
                  </table>
                  {doc.marketNote && <p className="q-pitch">{doc.marketNote}</p>}
                </section>
              )}

              {plan.rows.length > 0 && (
                <section className="q-block q-pay">
                  <h2>{paymentHead(doc, "title")}</h2>
                  <table>
                    <thead>
                      <tr>
                        <th className="q-n">{paymentHead(doc, "no")}</th>
                        <th>{paymentHead(doc, "term")}</th>
                        {doc.showPercent && <th className="q-c">{paymentHead(doc, "percent")}</th>}
                        {withVat ? (
                          <>
                            <th className="q-r">{paymentHead(doc, "net")}</th>
                            <th className="q-r">{paymentHead(doc, "vat")}</th>
                            <th className="q-r">{paymentHead(doc, "total")}</th>
                          </>
                        ) : (
                          <th className="q-r">{paymentHead(doc, "amount")}</th>
                        )}
                      </tr>
                    </thead>
                    <tbody>
                      {plan.rows.map((line, i) => (
                        <tr key={line.term.id}>
                          <td className="q-n">{i + 1}</td>
                          <td>
                            {line.term.when}
                            {dueLine(line.term) && <span className="q-of">{dueLine(line.term)}</span>}
                          </td>
                          {doc.showPercent && <td className="q-c">{percentText(line.term.percent)}%</td>}
                          {withVat && (
                            <>
                              <td className="q-r">{formatTHB(line.beforeVat)}</td>
                              <td className="q-r">{formatTHB(line.vat)}</td>
                            </>
                          )}
                          <td className="q-r">{formatTHB(line.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td colSpan={2} />
                        {doc.showPercent && <td className="q-c">{plan.percentSum}%</td>}
                        {withVat && (
                          <>
                            <td className="q-r">{formatTHB(plan.rows.reduce((s, r) => s + r.beforeVat, 0))}</td>
                            <td className="q-r">{formatTHB(plan.rows.reduce((s, r) => s + r.vat, 0))}</td>
                          </>
                        )}
                        <td className="q-r">
                          {formatTHB(plan.rows.reduce((s, r) => s + r.amount, 0))}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </section>
              )}

              {/* Priced beside the project, never inside its total: this is a
                  recurring service that starts after go-live, and folding it in
                  would misstate what is due on signature. */}
              {doc.ma.enabled && (
                <section className="q-block q-ma">
                  <h2>ค่าบำรุงรักษาระบบ (MA) — ไม่รวมในราคาข้างต้น</h2>
                  <table>
                    <tbody>
                      <tr>
                        <th>อัตราค่าบำรุงรักษา</th>
                        <td className="q-r">
                          {formatTHB(ma.perModule)} / module / เดือน × {ma.modules} module
                        </td>
                      </tr>
                      <tr>
                        <th>รวมต่อเดือน</th>
                        <td className="q-r">{formatTHB(ma.monthly)}</td>
                      </tr>
                      {ma.includedMonths > 0 && (
                        <tr>
                          <th>{ma.includedMonths} เดือนแรกนับจากวันตรวจรับ</th>
                          <td className="q-r">รวมอยู่ในราคาโครงการแล้ว</td>
                        </tr>
                      )}
                      {doc.ma.billingCycle && (
                        <tr>
                          <th>รอบการชำระ</th>
                          <td className="q-r">{BILLING_CYCLE_LABEL[doc.ma.billingCycle]}</td>
                        </tr>
                      )}
                      <tr className="q-ma-year2">
                        <th>ปีที่ 2 เป็นต้นไป</th>
                        <td className="q-r">{formatTHB(ma.annual)} / ปี</td>
                      </tr>
                    </tbody>
                  </table>
                  {doc.ma.note && <p className="q-pitch">{doc.ma.note}</p>}
                </section>
              )}

              {/* Generated from the numbers above, not typed beside them — see
                  lib/quote-clauses.ts. This is the part the customer is held to. */}
              {clauses.length > 0 && (
                <section className="q-block q-clauses">
                  <h2>เงื่อนไขการส่งมอบ ตรวจรับ และชำระเงิน</h2>
                  <ol>
                    {clauses.map((c, i) => (
                      <li key={i}>{c}</li>
                    ))}
                  </ol>
                </section>
              )}

              {(doc.terms.trim() || revision) && (
                <section className="q-block q-terms">
                  <h2>หมายเหตุ</h2>
                  {doc.terms.trim() && <pre>{doc.terms}</pre>}
                  {/* A revision names the first number it replaces (cases #53, #55). */}
                  {revision && <p className="q-revision">{revision}</p>}
                </section>
              )}

              <p className="q-thanks">ทางบริษัทขอขอบพระคุณสำหรับการสั่งซื้อของท่าน</p>

              <section className="q-sign">
                <div>
                  <div className="q-line" />
                  <p>ลงนามผู้เสนอราคา</p>
                  <p className="q-sign-date">วันที่ {thaiDate(doc.issuedAt)}</p>
                </div>
                <div>
                  <div className="q-line" />
                  <p>ลงนามผู้อนุมัติสั่งซื้อ</p>
                  <p className="q-sign-date">วันที่ ........./........./.........</p>
                </div>
              </section>

              {/* The cover layout's second sheet: every line under its module, on a page of its own. */}
              {sheet && <CoverDetail doc={doc} sheet={sheet} />}

              {doc.showShots && gallery.length > 0 && (
                <section className="q-shots">
                  <h2>ภาคผนวก — หน้าจอที่เสนอราคา ({gallery.length})</h2>
                  <div className="q-grid">
                    {gallery.map((s, i) => (
                      <figure key={s.path}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={s.url} alt={s.name} />
                        <figcaption>
                          {String(i + 1).padStart(2, "0")} · {s.parent ? `${s.parent} — ` : ""}
                          {s.name}
                        </figcaption>
                      </figure>
                    ))}
                  </div>
                </section>
              )}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/**
 * Break Thai text only at the spaces the writer put there, never inside a word.
 *
 * Chrome's dictionary line-breaking splits a Thai word mid-character when a line
 * is tight — "จำกัด(สำ / นักงานใหญ่)" — which for a company name reads as broken.
 * `word-break: keep-all` does nothing here (it only governs CJK). Wrapping each
 * space-delimited token in its own nowrap span makes each token unbreakable, so
 * the only wrap opportunities left are the spaces between them. A token wider
 * than the column overflows rather than splitting — rare, and the lesser evil.
 * Exported so the proposal sheet's letterhead reads the same way.
 */
export function wordSafe(text: string) {
  return text.split(/(\s+)/).map((part, i) =>
    part.trim() === "" ? (
      part
    ) : (
      <span key={i} style={{ whiteSpace: "nowrap" }}>
        {part}
      </span>
    )
  );
}

/** One labelled line of the recipient block. Blank fields print as a rule, not
 *  as nothing — a missing address should look unfilled, not unasked.
 *  Exported because the proposal sheet addresses the same recipient the same way. */
export function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <tr>
      <th>{label}</th>
      <td className={strong ? "q-strong" : undefined}>{value || "—"}</td>
    </tr>
  );
}

/** The yearly fee under the lines: unnumbered, since it is their total rather than one more of them. */
function AnnualRow({ annual }: { annual: NonNullable<ReturnType<typeof annualLine>> }) {
  return (
    <tr className="q-annual">
      <td className="q-n" />
      <td>
        <div>
          <span className="q-name">{annual.label}</span>
          <span className="q-note">({annual.note})</span>
        </div>
      </td>
      <td className="q-r">{formatTHB(annual.amount)} / ปี</td>
    </tr>
  );
}
