import { describe, expect, it } from "vitest";
import { buildGenerationSystemPrompt, buildIterationSystemPrompt } from "@/lib/prompts";
import type { ApiConnection } from "@/lib/skills/api";

const erp: ApiConnection = {
  id: "erp",
  name: "ERP ของลูกค้า",
  baseUrl: "https://api.example.com/v1",
  headers: [{ name: "x-api-key", value: "secret-demo-key-987" }],
  endpoints: [
    { method: "GET", path: "/orders", description: "รายการใบสั่งขาย", sample: '[{"id":1,"customer":"ACME"}]' },
    { method: "DELETE", path: "/orders/{id}", description: "ลบใบสั่งขาย" },
  ],
};

const prompts = (apis?: ApiConnection[]) => [buildGenerationSystemPrompt(undefined, undefined, undefined, undefined, apis), buildIterationSystemPrompt(undefined, apis)];

describe("the build rules about real APIs", () => {
  it("still keep every other call local, and name the one exception, in both prompts", () => {
    for (const p of prompts()) {
      expect(p).toContain("EXCEPT the API connections listed under API CONNECTIONS");
      expect(p).not.toContain("API CONNECTIONS —");
    }
  });

  it("explain when to add a connection from the chat, in both prompts", () => {
    for (const p of prompts()) {
      expect(p).toContain("<api>");
      expect(p).toContain('<api-remove id="');
    }
  });

  it("list the project's connections and how to call them, in both prompts", () => {
    for (const p of prompts([erp])) {
      expect(p).toContain("API CONNECTIONS —");
      expect(p).toContain('"erp"');
      expect(p).toContain("GET /orders — รายการใบสั่งขาย");
      expect(p).toContain("DELETE /orders/{id}");
      expect(p).toContain('"customer":"ACME"');
      expect(p).toContain('import { api } from "./api/client"');
    }
  });

  it("never hand the model the key", () => {
    for (const p of prompts([erp])) expect(p).not.toContain("secret-demo-key-987");
  });
});
