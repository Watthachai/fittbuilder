import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { connectionsProblem, emptyConnection } from "@/lib/skills/api-editor";
import ApiConnectionsEditor from "@/components/skills/ApiConnectionsEditor";
import type { ApiConnection } from "@/lib/skills/api";

const erp: ApiConnection = {
  id: "erp",
  name: "ERP",
  baseUrl: "https://api.example.com/v1",
  headers: [{ name: "x-api-key", value: "demo-key-123456" }],
  endpoints: [{ method: "GET", path: "/orders", description: "รายการใบสั่งขาย" }],
};

describe("a new connection in the editor", () => {
  it("gets a name in code no other connection has", () => {
    expect(emptyConnection([]).id).toBe("api");
    expect(emptyConnection([{ ...erp, id: "api" }]).id).toBe("api-2");
    expect(emptyConnection([{ ...erp, id: "api" }, { ...erp, id: "api-2" }]).id).toBe("api-3");
  });
});

describe("what the editor says before saving", () => {
  it("nothing for connections that can be saved", () => {
    expect(connectionsProblem([erp])).toBeNull();
  });

  it("the problem, and which connection has it", () => {
    expect(connectionsProblem([{ ...erp, name: "ERP ลูกค้า", baseUrl: "api.example.com" }])).toMatch(/ERP ลูกค้า.*http/);
    expect(connectionsProblem([erp, { ...erp }])).toMatch(/ซ้ำ/);
  });
});

describe("the connections editor", () => {
  const html = renderToStaticMarkup(createElement(ApiConnectionsEditor, { value: [erp], onChange: () => {} }));

  it("warns, beside the headers, that the key ends up in the demo's code", () => {
    expect(html).toContain("กุญแจจะอยู่ในโค้ดของเดโม");
  });

  it("hides a header's value until asked", () => {
    expect(html).not.toContain("demo-key-123456");
  });

  it("offers ลองเรียก for each endpoint", () => {
    expect(html).toContain("ลองเรียก");
    expect(html).toContain("/orders");
  });
});
