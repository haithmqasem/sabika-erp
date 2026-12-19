import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "../audit";
import { assertCan, type Actor } from "../auth";
import { mainBranchId } from "../ledger";
import { parseInput } from "../validate";

export async function listWarehouses(actor: Actor) {
  assertCan(actor, "warehouses.view");
  const [warehouses, totals] = await Promise.all([
    db.warehouse.findMany({ orderBy: { code: "asc" } }),
    db.item.groupBy({ by: ["warehouseId"], where: { status: "IN_STOCK" }, _count: true, _sum: { grossWeight: true } }),
  ]);
  const t = new Map(totals.map((x) => [x.warehouseId, x]));
  return warehouses.map((w) => ({
    ...w,
    itemCount: t.get(w.id)?._count ?? 0,
    grossWeight: Number(t.get(w.id)?._sum.grossWeight ?? 0),
  }));
}

export const WarehouseInput = z.object({
  code: z
    .string()
    .trim()
    .min(1, "nameRequired")
    .max(20)
    .transform((s) => s.toUpperCase()),
  name: z.string().trim().min(1, "nameRequired").max(100),
  location: z.string().trim().max(200).optional(),
  branchId: z.string().min(1).optional(),
});

export async function upsertWarehouse(actor: Actor, input: z.input<typeof WarehouseInput>) {
  assertCan(actor, "warehouses.manage");
  const d = parseInput(WarehouseInput, input);
  return db.$transaction(async (tx) => {
    const w = await tx.warehouse.upsert({
      where: { code: d.code },
      update: { name: d.name, location: d.location || null, ...(d.branchId ? { branchId: d.branchId } : {}) },
      create: {
        code: d.code,
        name: d.name,
        location: d.location || null,
        branchId: d.branchId ?? (await mainBranchId(tx)),
      },
    });
    await audit(tx, actor, "warehouse.upsert", "Warehouse", w.id, d);
    return w;
  });
}
