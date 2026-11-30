import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { parse } from "@babel/parser";

/**
 * A route handler runs on the server. When it reaches a "use client" module —
 * directly or through a lib it imports — Next.js hands it the module's client
 * references instead of its values: a function that throws when called and is
 * not iterable. Unit tests import the real values, so only this walk sees it.
 * (FITT Billing's project detail answered 500 on every call this way: it looped
 * over VERSION_KEYS from the "use client" lib/versions.ts.)
 */

const ROOT = resolve(__dirname, "../..");

function routeFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return routeFiles(path);
    return name === "route.ts" ? [path] : [];
  });
}

function resolveLocal(from: string, spec: string): string | null {
  const base = spec.startsWith("@/") ? join(ROOT, spec.slice(2)) : spec.startsWith(".") ? resolve(dirname(from), spec) : null;
  if (!base) return null; // a package
  for (const candidate of [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  throw new Error(`${relative(ROOT, from)}: cannot resolve "${spec}"`);
}

type Node = { type: string; [key: string]: unknown };
const isNode = (v: unknown): v is Node => !!v && typeof v === "object" && typeof (v as Node).type === "string";

/** The modules a file loads at run time: type-only imports and exports are left out, as the compiler erases them. */
function runtimeImports(file: string): string[] {
  const ast = parse(readFileSync(file, "utf8"), { sourceType: "module", plugins: file.endsWith(".tsx") ? ["typescript", "jsx"] : ["typescript"] });
  const specs: string[] = [];
  const allTypes = (list: unknown, kind: "importKind" | "exportKind") =>
    Array.isArray(list) && list.length > 0 && list.every((s: Node) => s[kind] === "type");
  for (const st of ast.program.body) {
    if (st.type === "ImportDeclaration") {
      const named = st.specifiers.every((s) => s.type === "ImportSpecifier");
      if (st.importKind !== "type" && !(named && allTypes(st.specifiers, "importKind"))) specs.push(st.source.value);
    } else if ((st.type === "ExportNamedDeclaration" || st.type === "ExportAllDeclaration") && st.source) {
      if (st.exportKind !== "type" && !(st.type === "ExportNamedDeclaration" && allTypes(st.specifiers, "exportKind"))) specs.push(st.source.value);
    }
  }
  const visit = (n: unknown) => {
    if (Array.isArray(n)) return n.forEach(visit);
    if (!isNode(n)) return;
    const args = n.arguments as Node[] | undefined;
    if (n.type === "CallExpression" && isNode(n.callee) && n.callee.type === "Import" && args?.[0]?.type === "StringLiteral") specs.push(args[0].value as string);
    for (const [key, v] of Object.entries(n)) if (key !== "loc" && typeof v === "object") visit(v);
  };
  visit(ast.program);
  // JSON, CSS and the like hold no code, so no "use client" either.
  return specs.flatMap((s) => resolveLocal(file, s) ?? []).filter((f) => /\.(ts|tsx|js|mjs)$/.test(f));
}

const isClientModule = (file: string) => /^\s*(\/\/[^\n]*\n\s*|\/\*[\s\S]*?\*\/\s*)*["']use client["']/.test(readFileSync(file, "utf8"));

/** Every "use client" module a route reaches, each with the import chain that leads there. */
function clientModulesReached(route: string): string[] {
  const found: string[] = [];
  const seen = new Set<string>([route]);
  const queue: string[][] = [[route]];
  while (queue.length) {
    const chain = queue.shift()!;
    for (const next of runtimeImports(chain[chain.length - 1])) {
      if (seen.has(next)) continue;
      seen.add(next);
      const path = [...chain, next];
      if (isClientModule(next)) found.push(path.map((p) => relative(ROOT, p)).join(" → "));
      else queue.push(path);
    }
  }
  return found;
}

describe("route handlers", () => {
  it("reach no \"use client\" module at run time", () => {
    const routes = routeFiles(join(ROOT, "app"));
    expect(routes.length).toBeGreaterThan(0);
    expect(routes.flatMap(clientModulesReached)).toEqual([]);
  });
});
