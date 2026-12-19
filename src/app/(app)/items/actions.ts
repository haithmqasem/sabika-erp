"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/session";

const num = z.coerce.number().min(0);

const ItemSchema = z
  .object({
    barcode: z.string().trim().optional(),
    name: z.string().trim().min(1, "اسم القطعة مطلوب"),
    categoryId: z.string().min(1, "اختر التصنيف"),
    karatId: z.string().min(1, "اختر العيار"),
    warehouseId: z.string().min(1, "اختر المستودع"),
    grossWeight: z.coerce.number().positive("الوزن القائم يجب أن يكون أكبر من صفر"),
    stoneWeight: num.default(0),
    makingCharge: num.default(0),
    stonesValue: num.default(0),
    costPrice: num.default(0),
    notes: z.string().trim().optional(),
  })
  .refine((d) => d.stoneWeight < d.grossWeight, { message: "وزن الأحجار يجب أن يكون أقل من الوزن القائم" });

/** باركود تلقائي: SB + السنة + رقم تسلسلي */
async function nextBarcode() {
  const prefix = `SB${new Date().getFullYear().toString().slice(2)}`;
  const last = await db.item.findFirst({ where: { barcode: { startsWith: prefix } }, orderBy: { barcode: "desc" } });
  const seq = last ? Number(last.barcode.slice(prefix.length)) + 1 : 1;
  return `${prefix}${String(seq).padStart(6, "0")}`;
}

export async function createItem(_: string | undefined, form: FormData) {
  const s = await requireSession(["STOREKEEPER"]);
  const raw = Object.fromEntries([...form.entries()].map(([k, v]) => [k, v === "" ? undefined : v]));
  const parsed = ItemSchema.safeParse(raw);
  if (!parsed.success) return parsed.error.issues[0].message;
  const { barcode, ...data } = parsed.data;

  const code = barcode || (await nextBarcode());
  if (await db.item.findUnique({ where: { barcode: code } })) return "الباركود مستخدم لقطعة أخرى";

  const item = await db.$transaction(async (tx) => {
    const created = await tx.item.create({ data: { ...data, barcode: code } });
    await tx.stockMovement.create({
      data: { type: "RECEIPT", itemId: created.id, toWarehouseId: data.warehouseId, createdById: s.userId, note: "إدخال قطعة جديدة" },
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
