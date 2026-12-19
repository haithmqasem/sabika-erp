import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { buildOpenApi } from "./openapi";

const ROOT = join(process.cwd(), "src/app/api/v1");
const METHODS = ["GET", "POST", "PATCH", "PUT", "DELETE"] as const;

/** كل مسارات REST الفعلية من ملفات route.ts مع الأفعال التي تصدّرها */
function routes(dir = ROOT): { path: string; methods: string[] }[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return routes(full);
    if (name !== "route.ts") return [];
    const src = readFileSync(full, "utf8");
    const path = dir.slice(ROOT.length).replace(/\[(\w+)\]/g, "{$1}") || "/";
    return [{ path, methods: METHODS.filter((m) => new RegExp(`export const ${m}\\b`).test(src)) }];
  });
}

describe("OpenAPI spec", () => {
  const spec = buildOpenApi("https://example.test") as { paths: Record<string, Record<string, unknown>> };

  it("documents every route and method that exists (and nothing more)", () => {
    const actual = routes().flatMap((r) => r.methods.map((m) => `${m} ${r.path}`));
    const documented = Object.entries(spec.paths).flatMap(([p, ops]) =>
      Object.keys(ops)
        .filter((k) => METHODS.includes(k.toUpperCase() as never))
        .map((k) => `${k.toUpperCase()} ${p}`),
    );
    expect(documented.sort()).toEqual(actual.sort());
  });

  it("has unique operation ids and resolvable schema refs", () => {
    const json = JSON.stringify(spec);
    const ids = [...json.matchAll(/"operationId":"(\w+)"/g)].map((m) => m[1]);
    expect(new Set(ids).size).toBe(ids.length);
    const schemas = Object.keys((spec as unknown as { components: { schemas: object } }).components.schemas);
    for (const [, name] of json.matchAll(/#\/components\/schemas\/(\w+)/g)) expect(schemas).toContain(name);
  });
});
