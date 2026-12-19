import type { Category, Item, ItemStatus, Karat, Prisma, Warehouse } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { audit } from "../audit";
import { assertCan, type Actor } from "../auth";
import { AppError, notFound } from "../errors";
import { cursorArgs, PageQuery, paginate, parseInput } from "../validate";

const money = z.coerce.number().min(0);

/** الحقول التي تحتاج صلاحية items.edit_pricing لتعديلها */
const PRICING_FIELDS = ["karatId", "grossWeight", "stoneWeight", "makingCharge", "stonesValue", "costPrice"] as const;

/** الحقول بلا قيم افتراضية: التعديل الجزئي يجب ألا يملأ الحقول الغائبة بأصفار */
const ItemFields = z.object({
  barcode: z.string().trim().max(40).optional(),
  name: z.string().trim().min(1, "nameRequired").max(200),
  categoryId: z.string().min(1, "categoryRequired"),
  karatId: z.string().min(1, "karatRequired"),
  warehouseId: z.string().min(1, "warehouseRequired"),
  grossWeight: z.coerce.number().positive("weightPositive"),
  stoneWeight: money,
  makingCharge: money,
  stonesValue: money,
  costPrice: money,
  notes: z.string().trim().max(1000).optional(),
});

export const CreateItemInput = ItemFields.extend({
  stoneWeight: money.default(0),
  makingCharge: money.default(0),
  stonesValue: money.default(0),
  costPrice: money.default(0),
}).refine((d) => d.stoneWeight < d.grossWeight, { message: "stoneTooHeavy", path: ["stoneWeight"] });
export const UpdateItemInput = ItemFields.omit({ warehouseId: true }).partial();

type FullItem = Item & { karat: Karat; category: Category; warehouse: Warehouse };
const include = { karat: true, category: true, warehouse: true } as const;

/** شكل القطعة الموحّد للواجهة والـ API؛ التكلفة تظهر فقط لمن يملك items.view_cost */
export function toItemDTO(i: FullItem, actor: Actor) {
  return {
    id: i.id,
    barcode: i.barcode,
    name: i.name,
    status: i.status,
    category: { id: i.category.id, name: i.category.name, nameEn: i.category.nameEn, zeroRated: i.category.zeroRated },
    karat: { id: i.karat.id, name: i.karat.name, purity: Number(i.karat.purity) },
    warehouse: { id: i.warehouse.id, code: i.warehouse.code, name: i.warehouse.name },
    grossWeight: Number(i.grossWeight),
    stoneWeight: Number(i.stoneWeight),
    netWeight: Number(i.grossWeight) - Number(i.stoneWeight),
    makingCharge: Number(i.makingCharge),
    stonesValue: Number(i.stonesValue),
    costPrice: can(actor, "items.view_cost") ? Number(i.costPrice) : null,
    notes: i.notes,
    createdAt: i.createdAt,
    updatedAt: i.updatedAt,
  };
}
export type ItemDTO = ReturnType<typeof toItemDTO>;

export const ItemFilters = PageQuery.extend({
  q: z.string().trim().optional(),
  warehouseId: z.string().optional(),
  karatId: z.string().optional(),
  status: z.enum(["IN_STOCK", "SOLD", "RESERVED", "SCRAPPED", "RETURNED", "ALL"]).default("IN_STOCK"),
});

export async function listItems(actor: Actor, filters: z.input<typeof ItemFilters>) {
  assertCan(actor, "items.view");
  const f = parseInput(ItemFilters, filters);
  const where: Prisma.ItemWhereInput = {
    ...(f.status !== "ALL" && { status: f.status as ItemStatus }),
    ...(f.warehouseId && { warehouseId: f.warehouseId }),
    ...(f.karatId && { karatId: f.karatId }),
    ...(f.q && {
      OR: [{ barcode: { contains: f.q, mode: "insensitive" } }, { name: { contains: f.q, mode: "insensitive" } }],
    }),
  };
  const [rows, agg] = await Promise.all([
    db.item.findMany({ where, include, orderBy: [{ createdAt: "desc" }, { id: "desc" }], ...cursorArgs(f) }),
    db.item.aggregate({ where, _count: true, _sum: { grossWeight: true } }),
  ]);
  const page = paginate(rows, f.limit);
  return {
    data: page.data.map((i) => toItemDTO(i, actor)),
    nextCursor: page.nextCursor,
    total: agg._count,
    totalGrossWeight: Number(agg._sum.grossWeight ?? 0),
  };
}

/** البحث بالمعرّف أو بالباركود */
export async function getItem(actor: Actor, idOrBarcode: string) {
  assertCan(actor, "items.view");
  const item = await db.item.findFirst({
    where: { OR: [{ id: idOrBarcode }, { barcode: idOrBarcode.toUpperCase() }] },
    include,
  });
  if (!item) throw notFound();
  return toItemDTO(item, actor);
}

/** باركودات تلقائية متتالية: SB + آخر رقمين من السنة + رقم تسلسلي من 6 خانات */
export async function nextBarcodes(tx: Prisma.TransactionClient, count: number) {
  const prefix = `SB${new Date().getFullYear().toString().slice(2)}`;
  const last = await tx.item.findFirst({ where: { barcode: { startsWith: prefix } }, orderBy: { barcode: "desc" } });
  const start = last ? Number(last.barcode.slice(prefix.length)) + 1 : 1;
  return Array.from({ length: count }, (_, i) => `${prefix}${String(start + i).padStart(6, "0")}`);
}

export async function createItem(actor: Actor, input: z.input<typeof CreateItemInput>) {
  assertCan(actor, "items.create");
  const { barcode, ...data } = parseInput(CreateItemInput, input);
  return db.$transaction(async (tx) => {
    const code = barcode?.toUpperCase() || (await nextBarcodes(tx, 1))[0];
    if (await tx.item.findUnique({ where: { barcode: code } })) throw new AppError("barcodeTaken", 409);
    const item = await tx.item.create({ data: { ...data, notes: data.notes || null, barcode: code }, include });
    await tx.stockMovement.create({
      data: { type: "RECEIPT", itemId: item.id, toWarehouseId: data.warehouseId, createdById: actor.userId },
    });
    await audit(tx, actor, "item.create", "Item", item.id, { barcode: code });
    return toItemDTO(item, actor);
  });
}

export async function updateItem(actor: Actor, id: string, input: z.input<typeof UpdateItemInput>) {
  assertCan(actor, "items.edit");
  const patch = parseInput(UpdateItemInput, input);
  const before = await db.item.findUnique({ where: { id } });
  if (!before) throw notFound();
  if (before.status !== "IN_STOCK") throw new AppError("itemNotEditable", 409);

  // نحدد الحقول التي تغيّرت فعلاً، ونطلب صلاحية التسعير إن كان منها وزن أو سعر
  const changed = Object.entries(patch).filter(([k, v]) => {
    if (v === undefined) return false;
    const old = before[k as keyof Item];
    return typeof v === "number" ? Number(old) !== v : (old ?? "") !== v;
  });
  if (changed.some(([k]) => (PRICING_FIELDS as readonly string[]).includes(k))) assertCan(actor, "items.edit_pricing");
  if (changed.length === 0) return getItem(actor, id);

  const data = Object.fromEntries(changed) as Prisma.ItemUncheckedUpdateInput;
  const gross = Number(data.grossWeight ?? before.grossWeight);
  const stone = Number(data.stoneWeight ?? before.stoneWeight);
  if (stone >= gross) throw new AppError("stoneTooHeavy", 422);
  if (typeof data.barcode === "string") {
    data.barcode = data.barcode.toUpperCase();
    const other = await db.item.findUnique({ where: { barcode: data.barcode } });
    if (other && other.id !== id) throw new AppError("barcodeTaken", 409);
  }

  return db.$transaction(async (tx) => {
    const item = await tx.item.update({ where: { id }, data, include });
    const diff = Object.fromEntries(
      changed.map(([k, v]) => [k, { from: String(before[k as keyof Item] ?? ""), to: v }]),
    );
    await audit(tx, actor, "item.update", "Item", id, diff);
    return toItemDTO(item, actor);
  });
}

/** الحذف مسموح فقط لقطعة لم تُبع أبداً؛ ويبقى أثرها في سجل العمليات */
export async function deleteItem(actor: Actor, id: string) {
  assertCan(actor, "items.delete");
  const item = await db.item.findUnique({ where: { id }, include: { _count: { select: { saleLines: true } } } });
  if (!item) throw notFound();
  if (item._count.saleLines > 0) throw new AppError("itemHasSales", 409);
  await db.$transaction(async (tx) => {
    await tx.stockMovement.deleteMany({ where: { itemId: id } });
    await tx.item.delete({ where: { id } });
    await audit(tx, actor, "item.delete", "Item", id, {
      barcode: item.barcode,
      name: item.name,
      grossWeight: item.grossWeight.toString(),
    });
  });
}

export async function transferItem(actor: Actor, id: string, toWarehouseId: string, note?: string) {
  assertCan(actor, "items.transfer");
  const item = await db.item.findUnique({ where: { id } });
  if (!item) throw notFound();
  if (item.status !== "IN_STOCK") throw new AppError("itemNotEditable", 409);
  if (toWarehouseId === item.warehouseId) return;
  if (!(await db.warehouse.findUnique({ where: { id: toWarehouseId } }))) throw new AppError("warehouseRequired", 422);
  await db.$transaction([
    db.item.update({ where: { id }, data: { warehouseId: toWarehouseId } }),
    db.stockMovement.create({
      data: {
        type: "TRANSFER",
        itemId: id,
        fromWarehouseId: item.warehouseId,
        toWarehouseId,
        note: note || null,
        createdById: actor.userId,
      },
    }),
  ]);
}

export async function itemHistory(actor: Actor, id: string) {
  assertCan(actor, "items.view");
  return db.stockMovement.findMany({
    where: { itemId: id },
    orderBy: { createdAt: "desc" },
    include: { fromWarehouse: true, toWarehouse: true, createdBy: true },
  });
}
