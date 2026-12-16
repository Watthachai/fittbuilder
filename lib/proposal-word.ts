import { AlignmentType, ShadingType, TableRow, TabStopType, VerticalAlign, type Document, type Paragraph, type Table } from "docx";
import { thaiDate, thaiDateShort, type QuoteDoc } from "@/lib/quote";
import {
  howLines,
  proposalSteps,
  proposalTimeline,
  screenDocFor,
  stepJourney,
  textBlocks,
  type ProposalDoc,
  type ProposalStep,
} from "@/lib/proposal";
import { partPoints } from "@/lib/proposal-modules";
import { orderedModules, rolloutLabel } from "@/lib/proposal-facts";
import { hasOnePager, pageOneLabels } from "@/lib/proposal-onepager";
import { GROWTH_BOX, hardwareStrip, moduleTitle, prepareLine, scopeIntro, type GrowthPage } from "@/lib/proposal-growth";
import type { Shot } from "@/lib/shots";
import {
  CONTENT,
  DIM,
  GREEN,
  LIST,
  NOTE,
  RULE,
  accentOf,
  cell,
  dashed,
  framedShot,
  fs,
  gap,
  grid,
  heading,
  letterhead,
  mm,
  pageFooter,
  para,
  px,
  run,
  signatures,
  solid,
  storyHeader,
  typed,
  wordDocument,
  type WordArt,
} from "@/lib/word-paper";

/**
 * The proposal as a Word file (case #27): ProposalPrint, block for block. Like
 * the paper, it names no money: every figure comes off the quotation through
 * proposalTimeline, and the price section only points at the quotation.
 */
export function proposalDocx(doc: ProposalDoc, quote: QuoteDoc | null, shots: Shot[], art: WordArt): Document {
  const accent = accentOf(doc.brand);
  const steps = proposalSteps(shots, quote);
  const time = proposalTimeline(quote);
  const points = doc.points.filter((p) => p.problem.trim() || p.feature.trim());
  const excluded = doc.excluded.filter((x) => x.trim());
  const quoteNo = doc.quoteNo.trim() || quote?.quoteNo?.trim() || "";
  // With a first page the file follows the paper: page one, a new page, the rest.
  const story = hasOnePager(doc);
  const modules = story ? orderedModules(doc.modules, doc.facts) : doc.modules;
  const service = doc.onePager.service.filter((x) => x.trim());

  const prepare = story ? prepareLine(doc.growth) : "";

  const body: (Paragraph | Table)[] = [];
  // The owner's v20: page one's parties under the running header (it names the customer).
  if (story) body.push(storyParties(doc), gap(4));
  if (doc.subject) body.push(para([run(`เรื่อง : ${doc.subject}`, { bold: true })], { spacing: { before: px(14) } }));

  if (story) body.push(...onePager(doc, accent), para([], { pageBreakBefore: true }));

  if (!story && doc.context.trim()) {
    body.push(heading("สภาพการทำงานในปัจจุบัน", accent));
    // Each list is its own numbering instance, so a second list starts at 1 again.
    textBlocks(doc.context).forEach((b, k) => {
      if (b.kind === "para") body.push(para([run(b.text)], { spacing: { before: px(3) } }));
      else
        for (const x of b.items)
          body.push(para([run(x)], { numbering: { reference: LIST.numbered, level: 0, instance: k }, spacing: { before: px(3) } }));
    });
  }

  if (points.length > 0) {
    body.push(heading(story ? "รายละเอียดแต่ละงาน" : "ระบบนี้แก้ปัญหาอะไรให้บ้าง", accent), pointsTable(points, accent, story));
  }

  // Page 3, a page of its own.
  if (story && doc.growth) {
    body.push(para([], { pageBreakBefore: true }), ...growthPage(doc.growth, doc.facts.customerShort || doc.customerName, accent), para([], { pageBreakBefore: true }));
  }

  // The short edition states the scope by module instead of walking every
  // screen; with a first page both editions state it, in rollout order.
  if ((doc.short || story) && (modules.length > 0 || (story && service.length > 0))) {
    body.push(heading("ขอบเขตงาน", accent));
    const intro = story ? scopeIntro(modules.map((m) => m.name)) : "";
    if (intro) body.push(para([run(intro)], { spacing: { before: px(2), after: px(2) } }));
    modules.forEach((m, i) => {
      const label = story ? rolloutLabel(doc.facts, m.name) : "";
      body.push(
        para([run(`${i + 1}  `, { bold: true, color: accent }), run(story ? moduleTitle(m.name) : m.name, { bold: true }), ...(label ? [run(`   ${label}`, { bold: true, color: accent, size: fs(10.5) })] : [])], {
          keepNext: true,
          spacing: { before: px(8) },
        })
      );
      m.parts.forEach((p, j) => {
        const points = partPoints(p);
        body.push(
          para([run(`${i + 1}.${j + 1}  `, { bold: true, color: accent }), run(p.name, { bold: true })], {
            keepNext: points.length > 0,
            indent: { left: px(18) },
            spacing: { before: px(4) },
          })
        );
        for (const x of points) {
          body.push(para([run(x, { color: NOTE })], { numbering: { reference: LIST.bullets, level: 0 }, indent: { left: px(48), hanging: px(14) } }));
        }
      });
    });
    // The owner's v20: installation and service is the scope's last numbered part.
    if (story && service.length > 0) {
      body.push(para([run(`${modules.length + 1}  `, { bold: true, color: accent }), run("การติดตั้งและบริการ", { bold: true })], { keepNext: true, spacing: { before: px(8) } }));
      for (const x of service) body.push(para([run(x)], { numbering: { reference: LIST.bullets, level: 0 }, spacing: { before: px(3) } }));
    }
  }

  if (story && excluded.length > 0) {
    body.push(para([run("ไม่รวมในเฟสนี้: ", { bold: true }), run(excluded.join(" · "), { color: DIM })], { spacing: { before: px(10) } }));
  }
  if (prepare) body.push(para([run("สิ่งที่ลูกค้าต้องจัดเตรียม: ", { bold: true }), run(prepare, { color: DIM })], { spacing: { before: px(6) } }));

  if (!doc.short && doc.showSteps && steps.length > 0) {
    body.push(heading(`การใช้งานจริง — เดินให้ดูทีละหน้า (${steps.length})`, accent), walk(doc, steps, art, accent));
  }

  if (time.known && !(story && doc.short)) {
    const boxes: [string, string, string][] = [];
    // A quotation priced by the unit counts no man-days; "0 วันทำการ" is not a schedule.
    if (time.buildDays > 0) boxes.push([String(time.buildDays), "วันทำการ", "พัฒนาและติดตั้งตามขอบเขต"]);
    boxes.push([String(time.reviewDays), "วัน", "ตรวจรับหลังส่งมอบ"]);
    if (time.includedMonths > 0) boxes.push([String(time.includedMonths), "เดือนแรก", "ดูแลระบบรวมในราคาโครงการ"]);
    body.push(heading("ขั้นตอนและระยะเวลา", accent), timeline(boxes));
  }

  if (!story && excluded.length > 0) {
    body.push(heading("สิ่งที่ไม่รวมในเฟสนี้", accent));
    for (const x of excluded) {
      body.push(para([run(x)], { numbering: { reference: LIST.bullets, level: 0 }, spacing: { before: px(3) } }));
    }
  }

  if (doc.showQuoteRef && (!story || quoteNo)) {
    body.push(
      heading("ราคาและเงื่อนไขการชำระเงิน", accent),
      para([
        run(
          quoteNo
            ? `ตามใบเสนอราคาเลขที่ ${quoteNo} ที่แนบมาพร้อมเอกสารฉบับนี้`
            : "ตามใบเสนอราคาที่แนบมาพร้อมเอกสารฉบับนี้"
        ),
      ])
    );
  }

  if (story && doc.onePager.nextStep.trim()) {
    body.push(para([run(`${pageOneLabels(doc.facts).nextStep} `, { bold: true }), run(doc.onePager.nextStep)], { spacing: { before: px(14) } }));
  } else if (!story && doc.closing.trim()) {
    body.push(para(typed(doc.closing), { spacing: { before: px(14) } }));
  }

  body.push(
    gap(20),
    signatures(["ลงนามผู้เสนอ", `วันที่ ${thaiDate(doc.issuedAt)}`], ["ลงนามผู้รับข้อเสนอ", "วันที่ ........./........./........."])
  );

  const meta: [string, string][] = [
    ["เลขที่ :", doc.proposalNo || "—"],
    ["วันที่ :", thaiDateShort(doc.issuedAt)],
  ];
  if (doc.showQuoteRef && quoteNo) meta.push(["อ้างถึงใบเสนอราคา :", quoteNo]);

  if (story) {
    const brand = doc.brand;
    const footline = [brand.name, brand.address, brand.taxId ? `เลขผู้เสียภาษี ${brand.taxId}` : ""].filter(Boolean).join(" · ");
    const tagline = [brand.name, brand.tagline].filter((x) => x.trim()).join(" · ");
    const header = () =>
      storyHeader({
        title: "ข้อเสนอโครงการ",
        meta: `เลขที่ : ${doc.proposalNo || "—"} · วันที่ : ${thaiDateShort(doc.issuedAt)}`,
        to: [doc.customerAttn, doc.customerName].filter((x) => x.trim()).join(" · "),
        logo: art.logo,
        accent,
      });
    return wordDocument({
      title: `ข้อเสนอโครงการ ${doc.proposalNo}`.trim(),
      creator: brand.name,
      header: header(),
      footer: pageFooter(tagline),
      first: { header: header(), footer: pageFooter(footline) },
      body,
    });
  }

  return wordDocument({
    title: `ข้อเสนอโครงการ ${doc.proposalNo}`.trim(),
    creator: doc.brand.name,
    header: letterhead({
      title: "ข้อเสนอโครงการ",
      meta,
      customer: {
        attn: doc.customerAttn,
        name: doc.customerName,
        address: doc.customerAddress,
        phone: doc.customerPhone,
      },
      presentedBy: doc.presentedBy,
      brand: doc.brand,
      logo: art.logo,
    }),
    body,
  });
}

/** Page one: sections 3–11 of the reference template, in the paper's order. */
function onePager(doc: ProposalDoc, accent: string): (Paragraph | Table)[] {
  const p = doc.onePager;
  const f = doc.facts;
  const l = pageOneLabels(f);
  const ready = p.hardest.demoCase.trim() !== "" && f.demoReady.includes(p.hardest.demoCase);
  const bullet = (children: ReturnType<typeof run>[]) => para(children, { numbering: { reference: LIST.bullets, level: 0 }, spacing: { before: px(2) } });
  const out: (Paragraph | Table)[] = [];

  if (p.summary.trim()) out.push(para([run(`${l.summary}  `, { bold: true }), run(p.summary)], { spacing: { before: px(10) } }));

  const heard = p.heard.filter((x) => x.trim());
  if (heard.length) {
    out.push(heading(l.heard, accent));
    for (const x of heard) out.push(bullet([run(x)]));
  }
  if (p.criteria.trim()) out.push(para([run(`${l.criteria} `, { bold: true }), run(p.criteria)], { spacing: { before: px(4) } }));

  const compare = p.compare.filter((r) => r.topic.trim() || r.today.trim() || r.start.trim());
  if (compare.length) out.push(heading(l.compare, accent), compareTable(compare, l.compareHeads, accent));

  const steps = p.hardest.steps.filter((x) => x.trim());
  if (p.hardest.title.trim() || steps.length) {
    out.push(heading(l.hardest, accent));
    out.push(para([run(l.hardestCase(p.hardest.title, ready), { bold: true })]));
    for (const x of steps) out.push(para([run(x)], { numbering: { reference: LIST.numbered, level: 0, instance: 50 }, spacing: { before: px(2) } }));
  }

  const lead = (x: { lead: string; text: string }) => bullet([run(`${x.lead} `, { bold: true }), run(x.text)]);
  const whyUs = p.whyUs.filter((x) => x.lead.trim() || x.text.trim());
  if (whyUs.length) out.push(heading(l.whyUs, accent), ...whyUs.map(lead));
  const lowRisk = p.lowRisk.filter((x) => x.lead.trim() || x.text.trim());
  if (lowRisk.length) out.push(heading(l.lowRisk, accent), ...lowRisk.map(lead));

  if (p.excludedShort.trim()) out.push(para([run(l.excluded(p.excludedShort), { color: DIM })], { spacing: { before: px(8) } }));
  if (p.nextStep.trim()) out.push(para([run(`${l.nextStep} `, { bold: true }), run(p.nextStep)], { spacing: { before: px(8) } }));
  return out;
}

/** The compare table under its three heads, one row each. */
function compareTable(rows: { topic: string; today: string; start: string }[], heads: readonly string[], accent: string): Table {
  const first = Math.floor(CONTENT * 0.18);
  const rest = Math.floor((CONTENT - first) / 2);
  const widths = [first, rest, CONTENT - first - rest];
  const pad = { top: px(4), bottom: px(4), left: px(6), right: px(6) };
  const head = (i: number, text: string) =>
    cell(widths[i], [para([run(text, { bold: true, size: fs(11) })])], { margins: pad, borders: { bottom: solid(1.5, accent) } });
  return grid(widths, [
    new TableRow({ tableHeader: true, children: heads.map((h, i) => head(i, h)) }),
    ...rows.map(
      (r) =>
        new TableRow({
          cantSplit: true,
          children: [
            cell(widths[0], [para([run(r.topic, { bold: true })])], { margins: pad, borders: { bottom: solid(1, RULE) } }),
            cell(widths[1], [para([run(r.today, { color: DIM })])], { margins: pad, borders: { bottom: solid(1, RULE) } }),
            cell(widths[2], [para([run(r.start)])], { margins: pad, borders: { bottom: solid(1, RULE) } }),
          ],
        })
    ),
  ]);
}

/** Problem → what the system does → outcome, one row each; `tick` puts the v20's check before each outcome. */
function pointsTable(points: ProposalDoc["points"], accent: string, tick: boolean): Table {
  const col = Math.floor(CONTENT / 3);
  const widths = [col, col, CONTENT - 2 * col];
  const pad = (first: boolean) => ({ top: px(6), bottom: px(6), left: first ? 0 : px(8), right: px(8) });
  const head = (i: number, text: string) =>
    cell(widths[i], [para([run(text, { size: fs(11), color: DIM, bold: true })])], {
      margins: { ...pad(i === 0), top: px(4), bottom: px(4) },
      borders: { bottom: solid(1.5, accent) },
    });
  return grid(widths, [
    new TableRow({
      tableHeader: true,
      children: [head(0, "ปัญหาที่พบวันนี้"), head(1, "สิ่งที่ระบบทำให้"), head(2, "ผลที่ได้")],
    }),
    ...points.map(
      (p) =>
        new TableRow({
          cantSplit: true,
          children: [p.problem, p.feature, p.outcome].map((text, i) =>
            cell(
              widths[i],
              // A row's title prints bold above its problem, as on the paper.
              i === 0 && p.title
                ? [para([run(p.title, { bold: true })]), para(typed(text || "—"))]
                : i === 2 && tick
                  ? [para([run("✓ ", { bold: true, color: GREEN }), ...typed(text || "—")])]
                  : [para(typed(text || "—"))],
              { margins: pad(i === 0), borders: { bottom: solid(1, RULE) } }
            )
          ),
        })
    ),
  ]);
}

/**
 * The demonstrated walk, one screen per row: the picture on the left, what the
 * screen does and how it is used on the right. Without pictures the manual
 * takes the full width, as on the paper.
 */
function walk(doc: ProposalDoc, steps: ProposalStep[], art: WordArt, accent: string): Table {
  const shotWidth = mm(62);
  const withShots = doc.showShots;
  const widths = withShots ? [shotWidth + px(12), CONTENT - shotWidth - px(12)] : [CONTENT];
  const text = widths[widths.length - 1];
  const small = fs(10.5);
  const pad = { top: px(12), bottom: 0, left: 0, right: 0 };
  const top = { top: solid(1, RULE) };

  return grid(
    widths,
    steps.map((s, i) => {
      const lines: (Paragraph | Table)[] = [
        para([
          run(`ขั้นตอนที่ ${i + 1}`, { bold: true, color: accent, size: fs(11.5) }),
          run(" · ", { size: fs(11.5) }),
          run(s.name, { bold: true, size: fs(11.5) }),
        ]),
      ];
      // One origin line, not two: "เปิดจากหน้า X" already says whose window this is.
      const route = stepJourney(s) ?? (s.parent ? `หน้าต่างย่อยของ ${s.parent}` : null);
      if (route) lines.push(para([run(route, { size: small, color: DIM })], { spacing: { before: px(1) } }));

      const manual = screenDocFor(doc, s.name);
      if (manual) {
        lines.push(manualTable(manual, i, text, accent), gap(1));
      } else if (s.note) {
        lines.push(para(typed(s.note, { size: small, color: DIM }), { spacing: { before: px(3) } }));
      }

      const img = art.shots.get(s.url);
      const picture = cell(widths[0], [para(img ? [framedShot(img, Math.round((shotWidth / 1440) * 96), s.name)] : [])], {
        margins: { ...pad, right: px(12) },
        borders: top,
      });
      return new TableRow({
        cantSplit: true,
        children: [...(withShots ? [picture] : []), cell(text, lines, { margins: pad, borders: top })],
      });
    })
  );
}

/** The what / how / result register under a step; the how is numbered under the step's own number. */
function manualTable(manual: NonNullable<ReturnType<typeof screenDocFor>>, step: number, width: number, accent: string): Table {
  const label = px(58);
  const small = fs(10.5);
  const pad = { top: px(2), bottom: px(2), left: 0, right: 0 };
  const row = (name: string, content: Paragraph[]) =>
    new TableRow({
      children: [
        cell(label, [para([run(name, { size: small, color: DIM, bold: true })])], { margins: pad }),
        cell(width - label, content, { margins: pad }),
      ],
    });

  const rows: TableRow[] = [];
  if (manual.does) rows.push(row("ทำอะไร", [para(typed(manual.does, { size: small }))]));
  const how = howLines(manual.how);
  if (how.length > 0) {
    const tabs = [{ type: TabStopType.LEFT, position: px(30) }];
    rows.push(
      row(
        "ขั้นตอน",
        how.map((line, j) =>
          para([run(`${step + 1}.${j + 1}`, { size: small, bold: true, color: accent }), run(`\t${line}`, { size: small })], {
            tabStops: tabs,
            indent: { left: px(30), hanging: px(30) },
            spacing: { before: px(1) },
          })
        )
      )
    );
  }
  if (manual.result) rows.push(row("ผลลัพธ์", [para(typed(manual.result, { size: small }))]));
  return grid([label, width - label], rows);
}

/** The figures read off the quotation, side by side: a big number and what it is for. */
function timeline(boxes: [string, string, string][]): Table {
  const width = px(190);
  return grid(
    boxes.map(() => width),
    [
      new TableRow({
        cantSplit: true,
        children: boxes.map(([n, unit, caption]) =>
          cell(width, [
            para([run(n, { bold: true, size: fs(17) }), run(` ${unit}`)]),
            para([run(caption, { size: fs(10.5), color: DIM })]),
          ])
        ),
      }),
    ],
    { alignment: AlignmentType.LEFT }
  );
}

/** Page one's parties on a story paper: address and phone, our company and the presenter. */
function storyParties(doc: ProposalDoc): Table {
  const left = Math.round(CONTENT * 0.6);
  const right = CONTENT - left;
  const label = px(52);
  const rows = (
    [
      ["ที่อยู่ :", doc.customerAddress],
      ["โทร. :", doc.customerPhone],
    ] as const
  ).map(
    ([l, value]) =>
      new TableRow({
        children: [
          cell(label, [para([run(l, { bold: true })], { alignment: AlignmentType.RIGHT, indent: { right: px(10) } })]),
          cell(left - label, [para(typed(value || "—"))]),
        ],
      })
  );
  const from: Paragraph[] = [];
  const toRight = { alignment: AlignmentType.RIGHT } as const;
  if (doc.brand.name) from.push(para([run(doc.brand.name, { bold: true, size: fs(14) })], toRight));
  if (doc.presentedBy) from.push(para([run("นำเสนอโดย ", { bold: true }), run(doc.presentedBy)], { ...toRight, spacing: { before: px(6) } }));
  if (doc.brand.contact) from.push(para(typed(doc.brand.contact, { size: fs(11), color: DIM }), toRight));
  return grid([left, right], [new TableRow({ children: [cell(left, [grid([label, left - label], rows), gap(1)]), cell(right, from.length ? from : [para([])])] })]);
}

/** The brand colour mixed toward white: `amount` of the colour is kept. */
function tint(hex: string, amount: number): string {
  const c = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return c.map((v) => Math.round(255 - (255 - v) * amount).toString(16).padStart(2, "0")).join("").toUpperCase();
}

/**
 * Page 3 in Word, after the owner's v20. Word cannot lay a hexagon over four
 * boxes, so the customer's data sits in a tinted cell between the two rows.
 */
function growthPage(g: GrowthPage, who: string, accent: string): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];
  out.push(para([run(g.title, { bold: true, size: fs(17) })], { border: { left: { ...solid(4, accent), space: 6 } }, spacing: { before: px(4) } }));
  if (g.subtitle.trim()) out.push(para([run(g.subtitle, { color: DIM })], { indent: { left: px(12) }, spacing: { after: px(10) } }));

  const mid = mm(30);
  const half = Math.floor((CONTENT - mid) / 2);
  const phase = g.phase.filter((x) => x.trim());
  const head = (n: number, title: string, tag: string, later = false) =>
    para([run(`${n}  `, { bold: true, color: accent }), run(title, { bold: true, size: fs(14) }), run(`   ${tag}`, { bold: true, size: fs(10), color: later ? DIM : "3F7D45" })], {
      spacing: { after: px(4) },
    });
  const row = (lead: string, text: string) =>
    para([run(`${lead}\t`, { color: accent }), run(text)], { tabStops: [{ type: TabStopType.LEFT, position: px(52) }], indent: { left: px(52), hanging: px(52) }, spacing: { before: px(3) } });
  const bullets = (xs: string[]) => xs.filter((x) => x.trim()).map((x) => para([run(x)], { numbering: { reference: LIST.bullets, level: 0 }, spacing: { before: px(2) } }));
  const edge = (later: boolean) => (later ? dashed(1, RULE) : solid(1, RULE));
  const box = (kids: Paragraph[], later = false) =>
    cell(half, kids, {
      margins: { top: px(8), bottom: px(10), left: px(12), right: px(12) },
      borders: { top: edge(later), bottom: edge(later), left: edge(later), right: edge(later) },
    });
  const blank = (w: number) => cell(w, [para([])]);

  const box1 = box([head(1, GROWTH_BOX.phase(phase.length), GROWTH_BOX.phaseTag), ...(g.start.trim() ? [row("เริ่มต้น", g.start)] : []), ...phase.map((m, i) => row(String(i + 1), m))]);
  const box2 = box([
    head(2, GROWTH_BOX.ai, GROWTH_BOX.includedTag),
    ...g.ai
      .filter((x) => x.text.trim())
      .map((x) => para([run(x.text), run(`\t${x.tag}`, { size: fs(10), color: DIM })], { tabStops: [{ type: TabStopType.RIGHT, position: half - px(24) }], spacing: { before: px(3) } })),
  ]);
  const box3 = box([head(3, GROWTH_BOX.adjust, GROWTH_BOX.includedTag), ...bullets(g.adjust)]);
  const box4 = box([head(4, GROWTH_BOX.next, GROWTH_BOX.nextTag, true), ...bullets(g.next)], true);
  const hex = cell(
    mid,
    [
      para([run("คลังข้อมูล", { bold: true, color: accent })], { alignment: AlignmentType.CENTER }),
      para([run("ความรู้ธุรกิจ", { bold: true, color: accent })], { alignment: AlignmentType.CENTER }),
      para([run("Business Data Platform", { size: fs(9), color: accent })], { alignment: AlignmentType.CENTER }),
    ],
    {
      verticalAlign: VerticalAlign.CENTER,
      margins: { top: px(6), bottom: px(6) },
      shading: { type: ShadingType.CLEAR, color: "auto", fill: tint(accent, 0.14) },
      borders: { top: solid(1.5, accent), bottom: solid(1.5, accent), left: solid(1.5, accent), right: solid(1.5, accent) },
    }
  );
  out.push(
    grid(
      [half, mid, half],
      [
        new TableRow({ cantSplit: true, children: [box1, blank(mid), box2] }),
        new TableRow({ cantSplit: true, children: [blank(half), hex, blank(half)] }),
        new TableRow({ cantSplit: true, children: [box3, blank(mid), box4] }),
      ]
    )
  );

  if (g.banner.trim()) {
    out.push(para([run(g.banner, { bold: true })], { alignment: AlignmentType.CENTER, shading: { type: ShadingType.CLEAR, color: "auto", fill: "F3F4F6" }, spacing: { before: px(14), after: px(4) } }));
  }

  if (g.hardware) {
    const hw = hardwareStrip(g, who);
    out.push(para([run(hw.title, { bold: true, size: fs(14) }), run(`   ${hw.tag}`, { size: fs(10), color: DIM })], { spacing: { before: px(14), after: px(6) } }));
    const third = Math.floor(CONTENT / 3);
    out.push(
      grid(
        [third, third, CONTENT - 2 * third],
        [
          new TableRow({
            cantSplit: true,
            children: hw.steps.map((s, i) =>
              cell(i === 2 ? CONTENT - 2 * third : third, [
                para(typed(s.title, { bold: true }), { alignment: AlignmentType.CENTER }),
                para([run(s.text, { color: DIM })], { alignment: AlignmentType.CENTER, spacing: { before: px(2) } }),
                para([run(s.strong, { bold: true, color: accent })], { alignment: AlignmentType.CENTER }),
              ])
            ),
          }),
        ]
      )
    );
  }
  return out;
}
