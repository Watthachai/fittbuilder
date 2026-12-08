import { describe, expect, it } from "vitest";
import { API_CLIENT_PATH, apiClientSource } from "@/lib/skills/api-client";
import type { ApiConnection } from "@/lib/skills/api";

const erp: ApiConnection = {
  id: "erp",
  name: "ERP",
  baseUrl: "https://api.example.com/v1/",
  headers: [{ name: "x-api-key", value: 'k"ey`with*/odd${chars}' }],
  endpoints: [{ method: "GET", path: "/orders", description: "" }],
};
const weather: ApiConnection = { ...erp, id: "weather", baseUrl: "https://weather.example.com", headers: [] };

const at = { siteUrl: "https://fitt.test", projectId: "p-123" };

/** The CONNECTIONS object as the demo would see it, evaluated from the written source. */
function connectionsOf(source: string): Record<string, { baseUrl: string; headers: Record<string, string> }> {
  const literal = /const CONNECTIONS = (\{[\s\S]*?\}) as const;/.exec(source)?.[1];
  if (!literal) throw new Error("no CONNECTIONS in the client");
  return new Function(`return ${literal};`)();
}

describe("the API client written into a demo", () => {
  it("lives at src/api/client.ts", () => {
    expect(API_CLIENT_PATH).toBe("src/api/client.ts");
  });

  it("sends every call through the relay, for this project", () => {
    expect(apiClientSource([erp], at)).toContain('"https://fitt.test/api/relay?p=p-123&url="');
  });

  it("carries each connection's address and headers exactly, however odd the key", () => {
    const c = connectionsOf(apiClientSource([erp, weather], at));
    expect(c.erp.baseUrl).toBe("https://api.example.com/v1");
    expect(c.erp.headers).toEqual({ "x-api-key": 'k"ey`with*/odd${chars}' });
    expect(c.weather.headers).toEqual({});
  });

  it("names the connections as a type the model can use", () => {
    expect(apiClientSource([erp, weather], at)).toContain('export type ApiConnectionId = "erp" | "weather";');
  });

  it("exports api() and ApiError, and answers an empty body with null", () => {
    const source = apiClientSource([erp], at);
    expect(source).toMatch(/export async function api</);
    expect(source).toMatch(/export class ApiError extends Error/);
    expect(source).toContain("เรียก API ไม่สำเร็จ (สถานะ");
    expect(source).toContain("return null as T");
  });

  it("still compiles with no connections, and says so when a screen calls one that was removed", () => {
    const source = apiClientSource([], at);
    expect(source).toContain("export type ApiConnectionId = never;");
    expect(source).toContain("ไม่มีการเชื่อม API");
  });
});
