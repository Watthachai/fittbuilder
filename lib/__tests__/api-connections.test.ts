import { describe, expect, it } from "vitest";
import {
  apiConnectionSchema,
  apiConnectionsSchema,
  applyApiDirectives,
  connectionFor,
  effectiveApis,
  keyLeaks,
  type ApiConnection,
} from "@/lib/skills/api";
import { rowToSkillTemplate, type SkillTemplateRow } from "@/lib/skills/db-mapper";
import { bodyToRow, skillTemplateBodySchema } from "@/lib/skills/admin-schema";

/** An ERP the way a template author would describe it. */
const erp: ApiConnection = {
  id: "erp",
  name: "ERP ของลูกค้า",
  baseUrl: "https://api.example.com/v1",
  headers: [{ name: "x-api-key", value: "demo-key-123456" }],
  endpoints: [
    { method: "GET", path: "/orders", description: "รายการใบสั่งขาย", sample: '[{"id":1}]' },
    { method: "POST", path: "/orders", description: "สร้างใบสั่งขาย" },
  ],
};

describe("an API connection", () => {
  it("accepts a connection the way an author writes it", () => {
    expect(apiConnectionSchema.parse(erp)).toEqual(erp);
  });

  it("refuses an address that is not http or https", () => {
    expect(apiConnectionSchema.safeParse({ ...erp, baseUrl: "ftp://api.example.com" }).success).toBe(false);
  });

  it("refuses an id that cannot be a name in code", () => {
    expect(apiConnectionSchema.safeParse({ ...erp, id: "ERP!" }).success).toBe(false);
  });

  it("refuses more than 30 endpoints, and a method it does not know", () => {
    const many = Array.from({ length: 31 }, (_, i) => ({ method: "GET" as const, path: `/a${i}`, description: "" }));
    expect(apiConnectionSchema.safeParse({ ...erp, endpoints: many }).success).toBe(false);
    expect(apiConnectionSchema.safeParse({ ...erp, endpoints: [{ method: "TRACE", path: "/x", description: "" }] }).success).toBe(false);
  });

  it("allows at most five connections", () => {
    const six = Array.from({ length: 6 }, (_, i) => ({ ...erp, id: `api-${i}` }));
    expect(apiConnectionsSchema.safeParse(six).success).toBe(false);
  });
});

describe("a project's connections", () => {
  it("are its template's, with the project's own winning by id", () => {
    const mine = { ...erp, baseUrl: "https://erp.mine.test/api" };
    const weather = { ...erp, id: "weather", baseUrl: "https://weather.example.com" };
    expect(effectiveApis([erp, weather], [mine]).map((c) => [c.id, c.baseUrl])).toEqual([
      ["erp", "https://erp.mine.test/api"],
      ["weather", "https://weather.example.com"],
    ]);
    expect(effectiveApis(undefined, undefined)).toEqual([]);
  });
});

describe("which connection a URL belongs to", () => {
  it("finds the connection whose address the URL is under", () => {
    expect(connectionFor([erp], "https://api.example.com/v1/orders?x=1")?.id).toBe("erp");
    expect(connectionFor([erp], "https://API.example.com/v1/orders")?.id).toBe("erp");
  });

  it("refuses a host that only starts with the same letters", () => {
    expect(connectionFor([erp], "https://api.example.com.evil.com/v1/orders")).toBeNull();
  });

  it("refuses a path that climbs out of the base", () => {
    expect(connectionFor([erp], "https://api.example.com/v1/../admin")).toBeNull();
    expect(connectionFor([erp], "https://api.example.com/v10/orders")).toBeNull();
  });
});

describe("the studio's <api> directives", () => {
  it("adds a connection, replaces it by id, and removes it", () => {
    const added = applyApiDirectives([], [{ kind: "add", json: JSON.stringify(erp) }]);
    expect(added.apis.map((c) => c.id)).toEqual(["erp"]);
    expect(added.notes[0]).toContain("erp");
    const replaced = applyApiDirectives(added.apis, [{ kind: "add", json: JSON.stringify({ ...erp, name: "ERP ใหม่" }) }]);
    expect(replaced.apis).toHaveLength(1);
    expect(replaced.apis[0].name).toBe("ERP ใหม่");
    expect(applyApiDirectives(replaced.apis, [{ kind: "remove", id: "erp" }]).apis).toEqual([]);
  });

  it("keeps what was there and says why when a directive is not valid", () => {
    const broken = applyApiDirectives([erp], [{ kind: "add", json: "{ not json" }]);
    expect(broken.apis).toEqual([erp]);
    expect(broken.notes[0]).toMatch(/ไม่ได้เพิ่ม/);
    const badUrl = applyApiDirectives([erp], [{ kind: "add", json: JSON.stringify({ ...erp, id: "x", baseUrl: "ftp://a" }) }]);
    expect(badUrl.apis).toEqual([erp]);
  });

  it("refuses a sixth connection", () => {
    const five = Array.from({ length: 5 }, (_, i) => ({ ...erp, id: `api-${i}` }));
    const out = applyApiDirectives(five, [{ kind: "add", json: JSON.stringify({ ...erp, id: "sixth" }) }]);
    expect(out.apis).toHaveLength(5);
    expect(out.notes[0]).toMatch(/5/);
  });
});

describe("connections stored with a template", () => {
  const row = (apis: unknown): SkillTemplateRow =>
    ({
      id: "1", slug: "erp-x", name: "x", name_en: "x", tagline: "", icon: "Sparkles", keywords: [], persona: "",
      domain_knowledge: "", build_guidance: "", seed_data: "", design_hints: null, question_bank: [],
      status: "published", created_by: null, org_id: null, source: "manual", created_at: "", updated_at: "", apis,
    }) as SkillTemplateRow;

  it("come back from the row as the template's apis", () => {
    expect(rowToSkillTemplate(row([erp])).apis).toEqual([erp]);
    expect(rowToSkillTemplate(row(null)).apis).toBeUndefined();
  });

  it("are written by the admin form", () => {
    const body = skillTemplateBodySchema.parse({ slug: "erp-x", name: "x", nameEn: "x", apis: [erp] });
    expect(bodyToRow(body, "u1").apis).toEqual([erp]);
  });
});

describe("a key the model copied out of the client", () => {
  it("is found in any file but src/api/client.ts", () => {
    const files = {
      "src/api/client.ts": 'const CONNECTIONS = {"erp":{"headers":{"x-api-key":"demo-key-123456"}}}',
      "src/pages/Orders.tsx": 'fetch(url, { headers: { "x-api-key": "demo-key-123456" } })',
      "src/App.tsx": "export default function App() {}",
    };
    expect(keyLeaks(files, [erp])).toEqual(["src/pages/Orders.tsx"]);
  });

  it("ignores a header value too short to be a key", () => {
    const short = { ...erp, headers: [{ name: "accept", value: "json" }] };
    expect(keyLeaks({ "src/App.tsx": 'const t = "json";' }, [short])).toEqual([]);
  });
});
