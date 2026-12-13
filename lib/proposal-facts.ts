/**
 * The deal facts a proposal's first page is written from.
 *
 * What the customer said, what they decide on, which demo case they can
 * actually press, how we answer what worries them, the order the system opens
 * in. The writer may use these and nothing else for page 1, and only after a
 * person has confirmed them: a page in the customer's words that the customer
 * never said is worse than no page.
 *
 * Everything here is pure; the panel, the routes and the paper share it.
 */

export type FactKey =
  | "meeting"
  | "customerShort"
  | "ourShort"
  | "heard"
  | "criteria"
  | "currentSystem"
  | "numbers"
  | "deadline"
  | "demoReady"
  | "whyUs"
  | "rollout"
  | "pricingModel"
  | "pricingTerms"
  | "risks"
  | "names"
  | "forbidden"
  | "phraseRules"
  | "nextStep"
  | "excluded";

/**
 * A question the AI asks before writing. `path` names what the answer fills:
 * a field (`criteria`), or one part of one item (`risks.1.answer`,
 * `rollout.0.when`, `meeting.date`, `nextStep.what`).
 */
export interface FactQuestion {
  id: string;
  path: string;
  question: string;
  options: string[];
  multi: boolean;
  why: string;
}

export interface RolloutStep {
  /** Module names as `doc.modules` has them. */
  modules: string[];
  /** When this step opens, when the deal fixes it ("ปลายปี 2570"). */
  when: string;
  /** The person's own label for the step; wins over the computed one. */
  label: string;
}

export interface DealFacts {
  meeting: { who: string; date: string };
  /** What the customer is called on the page ("ร้านไม้ดี"). */
  customerShort: string;
  /** What we are called on the page. */
  ourShort: string;
  /** The customer's own words, never something our team said. */
  heard: string[];
  criteria: string[];
  currentSystem: string;
  /** Kept exactly as the customer said them. */
  numbers: string[];
  /** Why now — a time pressure that came from the customer. */
  deadline: string;
  /** Cases the customer can really press in the demo today. */
  demoReady: string[];
  whyUs: string[];
  rollout: RolloutStep[];
  pricingModel: string;
  pricingTerms: string;
  risks: { raised: string; answer: string }[];
  names: string[];
  forbidden: string[];
  phraseRules: { from: string; to: string }[];
  nextStep: { who: string[]; what: string };
  /** Required fields the person chose to leave out — a choice, not a gap. */
  declined: FactKey[];
  /** Fields still holding an AI suggestion nobody has reviewed. */
  drafts: FactKey[];
  questions: FactQuestion[];
  version: number;
  confirmedBy: string;
  confirmedAt: string;
}

export const FACT_FIELDS: { key: FactKey; label: string; required: boolean }[] = [
  { key: "meeting", label: "คุยกับใคร เมื่อไร", required: true },
  { key: "customerShort", label: "ชื่อเรียกลูกค้า", required: true },
  { key: "ourShort", label: "ชื่อเรียกเรา", required: true },
  { key: "heard", label: "สิ่งที่ลูกค้าพูด", required: true },
  { key: "criteria", label: "สิ่งที่ลูกค้าใช้ตัดสินใจ", required: true },
  { key: "currentSystem", label: "ระบบที่ใช้อยู่ตอนนี้", required: true },
  { key: "numbers", label: "ตัวเลขที่ลูกค้าพูดเอง", required: false },
  { key: "deadline", label: "ทำไมต้องตอนนี้", required: true },
  { key: "demoReady", label: "เดโมเคสที่ลูกค้ากดได้จริง", required: true },
  { key: "whyUs", label: "ทำไมต้องเป็นเรา", required: true },
  { key: "rollout", label: "ลำดับเปิดใช้", required: true },
  { key: "pricingModel", label: "รูปแบบราคา", required: true },
  { key: "pricingTerms", label: "เงื่อนไข", required: false },
  { key: "risks", label: "ความกังวลที่ลูกค้ายก และคำตอบของเรา", required: false },
  { key: "names", label: "ชื่อที่ใช้ในเอกสารได้", required: true },
  { key: "forbidden", label: "คำหรือข้อมูลที่ห้ามใส่", required: false },
  { key: "phraseRules", label: "เปลี่ยนคำ", required: false },
  { key: "nextStep", label: "ขั้นต่อไป", required: true },
  { key: "excluded", label: "สิ่งที่ไม่รวม", required: true },
];

const KEYS = new Set<FactKey>(FACT_FIELDS.map((f) => f.key));
export const isFactKey = (v: unknown): v is FactKey => typeof v === "string" && KEYS.has(v as FactKey);

/** Fields a question fills whole: text and lists of text. */
const WHOLE = new Set<string>([
  "customerShort", "ourShort", "heard", "criteria", "currentSystem", "numbers", "deadline",
  "demoReady", "whyUs", "pricingModel", "pricingTerms", "names", "forbidden",
]);
const PART = /^(?:meeting\.(?:who|date)|nextStep\.(?:who|what)|risks\.\d+\.answer|rollout\.\d+\.(?:when|label))$/;

/**
 * Whether a question may write at this path. Only facts are answerable — never
 * `declined`, `drafts`, `version` or the confirmation itself, which a question
 * the model made up could otherwise use to slip past the confirm gate.
 */
export const isAnswerPath = (path: string): boolean => WHOLE.has(path) || PART.test(path);

export const emptyFacts = (): DealFacts => ({
  meeting: { who: "", date: "" },
  customerShort: "",
  ourShort: "",
  heard: [],
  criteria: [],
  currentSystem: "",
  numbers: [],
  deadline: "",
  demoReady: [],
  whyUs: [],
  rollout: [],
  pricingModel: "",
  pricingTerms: "",
  risks: [],
  names: [],
  forbidden: [],
  phraseRules: [],
  nextStep: { who: [], what: "" },
  declined: [],
  drafts: [],
  questions: [],
  version: 0,
  confirmedBy: "",
  confirmedAt: "",
});

const str = (v: unknown) => (typeof v === "string" ? v : "");
const obj = (v: unknown): Record<string, unknown> =>
  v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.map(obj) : []);
const keys = (v: unknown): FactKey[] => [...new Set(strs(v).filter(isFactKey))];

/** Untrusted jsonb back into facts; anything unrecognisable reads as empty. */
export function parseFacts(v: unknown): DealFacts {
  const o = obj(v);
  const meeting = obj(o.meeting);
  const next = obj(o.nextStep);
  return {
    meeting: { who: str(meeting.who), date: str(meeting.date) },
    customerShort: str(o.customerShort),
    ourShort: str(o.ourShort),
    heard: strs(o.heard),
    criteria: strs(o.criteria),
    currentSystem: str(o.currentSystem),
    numbers: strs(o.numbers),
    deadline: str(o.deadline),
    demoReady: strs(o.demoReady),
    whyUs: strs(o.whyUs),
    rollout: list(o.rollout).map((s) => ({ modules: strs(s.modules), when: str(s.when), label: str(s.label) })),
    pricingModel: str(o.pricingModel),
    pricingTerms: str(o.pricingTerms),
    risks: list(o.risks).map((r) => ({ raised: str(r.raised), answer: str(r.answer) })),
    names: strs(o.names),
    forbidden: strs(o.forbidden),
    phraseRules: list(o.phraseRules).map((r) => ({ from: str(r.from), to: str(r.to) })),
    nextStep: { who: strs(next.who), what: str(next.what) },
    declined: keys(o.declined),
    drafts: keys(o.drafts),
    questions: list(o.questions).flatMap((q) =>
      str(q.id) && isAnswerPath(str(q.path)) && str(q.question)
        ? [{ id: str(q.id), path: str(q.path), question: str(q.question), options: strs(q.options), multi: q.multi === true, why: str(q.why) }]
        : []
    ),
    version: typeof o.version === "number" && Number.isInteger(o.version) && o.version >= 0 ? o.version : 0,
    confirmedBy: str(o.confirmedBy),
    confirmedAt: str(o.confirmedAt),
  };
}

const filled = (s: string) => s.trim() !== "";
const anyFilled = (a: string[]) => a.some(filled);

/** Whether a field holds something. `excluded` lives on the document, not in the facts. */
function hasValue(facts: DealFacts, key: FactKey, excluded: string[]): boolean {
  switch (key) {
    case "meeting":
      return filled(facts.meeting.who) && filled(facts.meeting.date);
    case "nextStep":
      return filled(facts.nextStep.what);
    case "rollout":
      return facts.rollout.some((s) => s.modules.length > 0);
    case "risks":
      return facts.risks.some((r) => filled(r.raised));
    case "phraseRules":
      return facts.phraseRules.some((r) => filled(r.from));
    case "excluded":
      return anyFilled(excluded);
    default: {
      const v = facts[key];
      return Array.isArray(v) ? anyFilled(v) : filled(v);
    }
  }
}

/** Required fields empty and not declined, every unreviewed draft, and a worry with no answer. */
export function missingFacts(facts: DealFacts, excluded: string[]): FactKey[] {
  const missing = new Set<FactKey>();
  for (const f of FACT_FIELDS) {
    if (f.required && !facts.declined.includes(f.key) && !hasValue(facts, f.key, excluded)) missing.add(f.key);
  }
  for (const k of facts.drafts) missing.add(k);
  if (facts.risks.some((r) => filled(r.raised) && !filled(r.answer))) missing.add("risks");
  return FACT_FIELDS.map((f) => f.key).filter((k) => missing.has(k));
}

export const isConfirmed = (facts: DealFacts): boolean => facts.confirmedAt !== "";

export const factLabel = (key: FactKey): string => FACT_FIELDS.find((f) => f.key === key)!.label;

export function confirmFacts(facts: DealFacts, excluded: string[], by: string, at: string): DealFacts {
  const missing = missingFacts(facts, excluded);
  if (missing.length > 0) throw new Error(`ยังขาด: ${missing.map(factLabel).join(", ")}`);
  return { ...facts, version: facts.version + 1, confirmedBy: by, confirmedAt: at };
}

const unconfirmed = (facts: DealFacts): DealFacts => ({ ...facts, confirmedBy: "", confirmedAt: "" });

/** A person's edit: the field counts as reviewed, and the facts need confirming again. */
export function editFacts(facts: DealFacts, key: FactKey, next: Partial<DealFacts>): DealFacts {
  return unconfirmed({ ...facts, ...next, drafts: facts.drafts.filter((k) => k !== key) });
}

const merged = (before: string[], add: string[]) => [...new Set([...before, ...add].map((s) => s.trim()).filter(Boolean))];

/** Set the value at a question's path; string[] targets take the chosen values after the existing ones. */
function setAt(target: unknown, parts: string[], value: string | string[]): unknown {
  const [head, ...rest] = parts;
  if (Array.isArray(target)) {
    const i = Number(head);
    if (!Number.isInteger(i) || i < 0 || i >= target.length) return target;
    if (rest.length === 0) return target;
    return target.map((item, j) => (j === i ? setAt(item, rest, value) : item));
  }
  const o = obj(target);
  if (!(head in o)) return target;
  if (rest.length > 0) return { ...o, [head]: setAt(o[head], rest, value) };
  const current = o[head];
  if (Array.isArray(current)) return { ...o, [head]: merged(current.filter((x): x is string => typeof x === "string"), Array.isArray(value) ? value : [value]) };
  return { ...o, [head]: Array.isArray(value) ? value.join(", ") : value };
}

export function answerQuestion(facts: DealFacts, q: FactQuestion, value: string | string[]): DealFacts {
  if (!isAnswerPath(q.path)) throw new Error(`คำถามนี้ตอบไม่ได้: ${q.path}`);
  const parts = q.path.split(".");
  const field = parts[0] as FactKey;
  const next = setAt(facts, parts, value) as DealFacts;
  return unconfirmed({
    ...next,
    // Control fields come from the facts as they were, whatever the path wrote.
    declined: facts.declined,
    version: facts.version,
    questions: facts.questions.filter((x) => x.id !== q.id),
    drafts: facts.drafts.filter((k) => k !== field),
  });
}

/** AI suggestions: only empty, non-declined fields take one, and each is marked as a draft. */
export function applySuggestions(facts: DealFacts, s: Partial<DealFacts>): DealFacts {
  const next: DealFacts = { ...facts };
  const drafts = new Set(facts.drafts);
  for (const f of FACT_FIELDS) {
    const key = f.key;
    if (key === "excluded" || !(key in s) || facts.declined.includes(key) || hasValue(facts, key, [])) continue;
    const candidate = { ...facts, [key]: s[key] } as DealFacts;
    if (!hasValue(candidate, key, [])) continue;
    (next as unknown as Record<string, unknown>)[key] = s[key];
    drafts.add(key);
  }
  return { ...next, drafts: FACT_FIELDS.map((f) => f.key).filter((k) => drafts.has(k)) };
}

/** "Module: Sales Management (งานขาย)" → "งานขาย"; a name without parentheses loses only "Module:". */
export function moduleShortName(name: string): string {
  const inParens = name.match(/\(([^()]+)\)\s*$/);
  if (inParens) return inParens[1].trim();
  return name.replace(/^\s*module\s*:\s*/i, "").trim();
}

const join = (names: string[]) => names.join("และ");

/** The rollout chip a module carries in the scope; "" when it is in no step. */
export function rolloutLabel(facts: DealFacts, moduleName: string): string {
  const me = moduleShortName(moduleName);
  const at = facts.rollout.findIndex((s) => s.modules.some((m) => moduleShortName(m) === me));
  if (at < 0) return "";
  const step = facts.rollout[at];
  if (step.label.trim()) return step.label.trim();
  if (at === 0) return step.when.trim() ? `ลำดับแรก ${step.when.trim()}` : "ลำดับแรก";
  if (step.when.trim()) return `เปิดใช้งาน${step.when.trim()}`;
  const others = step.modules.map(moduleShortName).filter((m) => m !== me);
  if (others.length > 0) return `เปิดใช้งานพร้อม${join(others)}`;
  return `ตามหลัง${join(facts.rollout[at - 1].modules.map(moduleShortName))}`;
}

/** Modules in rollout order; those in no step keep their order at the end. */
export function orderedModules<T extends { name: string }>(modules: T[], facts: DealFacts): T[] {
  const rank = new Map<string, number>();
  facts.rollout.forEach((s, i) => s.modules.forEach((m, j) => rank.set(moduleShortName(m), i * 1000 + j)));
  const indexed = modules.map((m, i) => ({ m, i, r: rank.get(moduleShortName(m.name)) }));
  return indexed
    .sort((a, b) => {
      if (a.r !== undefined && b.r !== undefined) return a.r - b.r;
      if (a.r !== undefined) return -1;
      if (b.r !== undefined) return 1;
      return a.i - b.i;
    })
    .map((x) => x.m);
}
