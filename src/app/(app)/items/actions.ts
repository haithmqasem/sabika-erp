"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { Dict } from "@/i18n";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/session";

type ItemError = keyof Dict["items"]["errors"];

const num = z.coerce.number().min(0);

const ItemSchema = z
  .object({
    barcode: z.string().trim().optional(),
    name: z.string().trim().min(1, "nameRequired"),
    categoryId: z.string().min(1, "categoryRequired"),
    karatId: z.string().min(1, "karatRequired"),
    warehouseId: z.string().min(1, "warehouseRequired"),
    grossWeight: z.coerce.number().positive("weightPositive"),
    stoneWeight: num.default(0),
    makingCharge: num.default(0),
    stonesValue: num.default(0),
    costPrice: num.default(0),
    notes: z.string().trim().optional(),
  })
  .refine((d) => d.stoneWeight < d.grossWeight, { message: "stoneTooHeavy" });

/** باركود تلقائي: SB + آخر رقمين من السنة + رقم تسلسلي من 6 خانات */
async function nextBarcode() {
  const prefix = `SB${new Date().getFullYear().toString().slice(2)}`;
  const last = await db.item.findFirst({ where: { barcode: { startsWith: prefix } }, orderBy: { barcode: "desc" } });
  const seq = last ? Number(last.barcode.slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(seq).padStart(6, "0")}`;
}

/** يُرجع مفتاح الخطأ (يترجمه النموذج) أو يحوّل لصفحة القطعة عند النجاح */
export async function createItem(_: ItemError | undefined, form: FormData): Promise<ItemError | undefined> {
  const s = await requireSession(["STOREKEEPER"]);
  const raw = Object.fromEntries([...form.entries()].map(([k, v]) => [k, v === "" ? undefined : v]));
  const parsed = ItemSchema.safeParse(raw);
  if (!parsed.success) return parsed.error.issues[0].message as ItemError;
  const { barcode, ...data } = parsed.data;

  const code = barcode || (await nextBarcode());
  if (await db.item.findUnique({ where: { barcode: code } })) return "barcodeTaken";

  const item = await db.$transaction(async (tx) => {
    const created = await tx.item.create({ data: { ...data, barcode: code } });
    await tx.stockMovement.create({
      data: { type: "RECEIPT", itemId: created.id, toWarehouseId: data.warehouseId, createdById: s.userId },
    });
    return created;
  });
  revalidatePath("/items");
  redirect(`/items/${item.id}`);
}

export async function transferItem(itemId: string, form: FormData) {
  const s = await requireSession(["STOREKEEPER"]);
  const toWarehouseId = String(form.get("toWarehouseId") ?? "");
  const note = String(form.get("note") ?? "").trim() || null;
  const item = await db.item.findUnique({ where: { id: itemId } });
  if (!item || item.status !== "IN_STOCK" || !toWarehouseId || toWarehouseId === item.warehouseId) return;

  await db.$transaction([
    db.item.update({ where: { id: itemId }, data: { warehouseId: toWarehouseId } }),
    db.stockMovement.create({
      data: { type: "TRANSFER", itemId, fromWarehouseId: item.warehouseId, toWarehouseId, note, createdById: s.userId },
    }),
  ]);
  revalidatePath(`/items/${itemId}`);
}
