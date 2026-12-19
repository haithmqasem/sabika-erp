import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ar } from "@/i18n/ar";
import { en } from "@/i18n/en";
import { ALL_PERMISSIONS, can, canAny, isPermission, PERMISSION_GROUPS } from "./permissions";

describe("كتالوج الصلاحيات", () => {
  it("لا توجد صلاحية مكررة", () => {
    expect(new Set(ALL_PERMISSIONS).size).toBe(ALL_PERMISSIONS.length);
  });

  it("كل مجموعة وكل صلاحية لها اسم بالعربية والإنجليزية", () => {
    for (const dict of [ar, en]) {
      for (const [group, actions] of Object.entries(PERMISSION_GROUPS)) {
        const g = dict.perms[group as keyof typeof dict.perms] as Record<string, string>;
        expect(g?.title, group).toBeTruthy();
        for (const a of actions) expect(g[a], `${group}.${a}`).toBeTruthy();
      }
    }
  });

  it("الصلاحيات الافتراضية في ملفات الـ migration كلها موجودة في الكتالوج", () => {
    const dir = join(process.cwd(), "prisma/migrations");
    const sql = readdirSync(dir)
      .filter((d) => !d.endsWith(".toml"))
      .map((d) => readFileSync(join(dir, d, "migration.sql"), "utf8"))
      .join("\n");
    const used = [...sql.matchAll(/'([a-z_]+\.[a-z_]+)'/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(0);
    for (const p of used) expect(isPermission(p), p).toBe(true);
  });
});

describe("can", () => {
  const seller = { isSuperAdmin: false, permissions: new Set(["sales.create"]) };
  it("يتحقق من الصلاحية", () => {
    expect(can(seller, "sales.create")).toBe(true);
    expect(can(seller, "sales.cancel")).toBe(false);
    expect(canAny(seller, ["sales.cancel", "sales.create"])).toBe(true);
  });
  it("مدير النظام يملك كل الصلاحيات", () => {
    expect(can({ isSuperAdmin: true, permissions: new Set() }, "roles.manage")).toBe(true);
  });
});
