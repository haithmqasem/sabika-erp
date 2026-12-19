import { beforeAll, describe, expect, it } from "vitest";
import { ar } from "@/i18n/ar";
import { db } from "@/lib/db";
import type { Actor } from "@/server/auth";
import { headerLabel, IMPORT_ENTITIES, runImport } from "@/server/services/imports";
import { adminActor } from "./helpers";

let admin: Actor;
const run = Date.now();
const labels = [ar.importUi.columns];
const opts = (dryRun: boolean) => ({ dryRun, labels });

beforeAll(async () => {
  admin = await adminActor();
});

describe("Excel import", () => {
  it("accepts the template's own headers (Arabic label + key) and plain keys", async () => {
    const header = IMPORT_ENTITIES.customers.columns.map((c) => headerLabel(ar.importUi.columns[c.key as "name"], c));
    const name = `استيراد ${run}`;
    const phone = `05${String(run).slice(-8)}`;
    const preview = await runImport(admin, "customers", [header, [name, phone]], opts(true));
    expect(preview).toMatchObject({ total: 1, ok: 1, failed: 0, committed: false });
    // المعاينة لا تحفظ شيئاً
    expect(await db.customer.count({ where: { name } })).toBe(0);

    const done = await runImport(
      admin,
      "customers",
      [
        ["name", "phone"],
        [name, phone],
      ],
      opts(false),
    );
    expect(done.committed).toBe(true);
    expect(await db.customer.count({ where: { name } })).toBe(1);

    // التكرار مع ما في القاعدة يُرفض
    const again = await runImport(
      admin,
      "customers",
      [
        ["name", "phone"],
        [name, phone],
      ],
      opts(true),
    );
    expect(again.rows[0]).toMatchObject({ ok: false, error: "importDuplicate" });
  });

  it("is all-or-nothing: one bad row cancels the whole file", async () => {
    const a = `مورد أ ${run}`;
    const res = await runImport(admin, "suppliers", [["name"], [a], [a], [`مورد ب ${run}`]], opts(false));
    // الصف الثالث (السطر 3 في إكسل) تكرار لما قبله في الملف نفسه
    expect(res).toMatchObject({ total: 3, ok: 2, failed: 1, committed: false });
    expect(res.rows[1]).toMatchObject({ row: 3, ok: false });
    expect(await db.supplier.count({ where: { name: { in: [a, `مورد ب ${run}`] } } })).toBe(0);
  });

  it("resolves references to records created by earlier rows of the same file", async () => {
    const group = String(run).slice(-6);
    const res = await runImport(
      admin,
      "accounts",
      [
        ["code", "name", "parent", "isGroup"],
        [`52${group}`, "مجموعة مستوردة", "52", "نعم"],
        [`52${group}01`, "مصروف مستورد", `52${group}`, ""],
      ],
      opts(false),
    );
    expect(res.rows).toEqual([
      { row: 2, ok: true },
      { row: 3, ok: true },
    ]);
    const child = await db.account.findUniqueOrThrow({ where: { code: `52${group}01` }, include: { parent: true } });
    expect(child.parent?.code).toBe(`52${group}`);
  });

  it("imports a balanced opening entry grouped by reference and rejects an unbalanced one", async () => {
    const ref = `OB-${run}`;
    const sheet = [
      ["reference", "kind", "description", "account", "debit", "credit", "cashBox"],
      [ref, "OPENING", "رصيد افتتاحي", "110101", 1000, "", "MAIN"],
      [ref, "OPENING", "رصيد افتتاحي", "110201", "٢٬٥٠٠", "", ""],
      [ref, "OPENING", "رصيد افتتاحي", "3101", "", 3500, ""],
      [`BAD-${run}`, "MANUAL", "غير متوازن", "110101", 10, "", "MAIN"],
      [`BAD-${run}`, "MANUAL", "غير متوازن", "3101", "", 9, ""],
    ];
    const preview = await runImport(admin, "journal", sheet, opts(true));
    expect(preview.rows).toMatchObject([
      { row: 2, ok: true },
      { row: 5, ok: false, error: "unbalancedEntry" },
    ]);
    const done = await runImport(admin, "journal", sheet.slice(0, 4), opts(false));
    expect(done.committed).toBe(true);
    const entry = await db.journalEntry.findFirstOrThrow({ where: { reference: ref }, include: { lines: true } });
    expect(entry.source).toBe("OPENING");
    expect(entry.lines.reduce((s, l) => s + Number(l.debit), 0)).toBe(3500);
    // إعادة رفع الملف نفسه تُكتشف تكراراً
    const again = await runImport(admin, "journal", sheet.slice(0, 4), opts(true));
    expect(again.rows[0]).toMatchObject({ ok: false, error: "importDuplicate" });
  });

  it("reports missing required columns and unknown types", async () => {
    await expect(runImport(admin, "customers", [["phone"], ["1"]], opts(true))).rejects.toMatchObject({
      code: "importHeaders",
    });
    await expect(runImport(admin, "nope", [["x"]], opts(true))).rejects.toMatchObject({ code: "importUnknown" });
  });
});
