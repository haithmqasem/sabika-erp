import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { latestPrices } from "@/lib/prices";
import { round2 } from "@/lib/pricing";
import { flip, purchaseEntry } from "@/lib/postings";
import { pricePurchaseLine, purchaseNo, purchaseReturnNo, purchaseReturnTotals, sumPurchase } from "@/lib/purchases";
import { vatRateFor } from "@/lib/sales";
import { audit } from "../audit";
import { assertCan, type Actor } from "../auth";
import { AppError, notFound } from "../errors";
import { post, reverseSource } from "../ledger";
import { cursorArgs, PageQuery, paginate, parseInput } from "../validate";
import { nextBarcodes } from "./items";

const n = (d: { toString(): string }) => Number(d.toString());
const money = z.coerce.number().min(0);

const PurchaseLineInput = z
  .object({
    barcode: z.string().trim().max(40).optional(),
    name: z.string().trim().min(1, "nameRequired").max(200),
    categoryId: z.string().min(1, "categoryRequired"),
    karatId: z.string().min(1, "karatRequired"),
    grossWeight: z.coerce.number().positive("weightPositive"),
    stoneWeight: money.default(0),
    /** سعر جرام الذهب في الشراء؛ الافتراضي سعر اليوم للعيار */
    pricePerGram: z.coerce.number().positive().optional(),
    makingCost: money.default(0),
    stonesCost: money.default(0),
    /** مصنعية البيع لكل جرام وقيمة الأحجار للبيع: تُحفظ في القطعة لتسعيرها في نقطة البيع */
    makingCharge: money.default(0),
    stonesValue: money.optional(),
  })
  .refine((l) => l.stoneWeight < l.grossWeight, { message: "stoneTooHeavy", path: ["stoneWeight"] });

export const CreatePurchaseInput = z.object({
  supplierId: z.string().min(1, "supplierRequired"),
  supplierRef: z.string().trim().max(60).optional(),
  warehouseId: z.string().min(1, "warehouseRequired"),
  settlement: z.enum(["CASH", "WEIGHT"]).default("CASH"),
  notes: z.string().trim().max(500).optional(),
  lines: z.array(PurchaseLineInput).min(1, "emptyLines").max(200),
});

const include = {
  supplier: { select: { id: true, name: true, vatNumber: true } },
  warehouse: { select: { id: true, code: true, name: true } },
  createdBy: { select: { id: true, name: true } },
  cancelledBy: { select: { id: true, name: true } },
  lines: { include: { item: { select: { status: true } }, returnLine: true }, orderBy: { barcode: "asc" } },
  returns: { orderBy: { number: "asc" }, include: { createdBy: { select: { name: true } }, lines: true } },
} satisfies Prisma.PurchaseInvoiceInclude;
type FullPurchase = Prisma.PurchaseInvoiceGetPayload<{ include: typeof include }>;

export function toPurchaseDTO(p: FullPurchase) {
  return {
    id: p.id,
    number: p.number,
    purchaseNo: purchaseNo(p.number),
    status: p.status,
    supplier: p.supplier,
    supplierRef: p.supplierRef,
    warehouse: p.warehouse,
    settlement: p.settlement,
    goldValue: n(p.goldValue),
    makingValue: n(p.makingValue),
    stonesValue: n(p.stonesValue),
    subtotal: n(p.subtotal),
    vatAmount: n(p.vatAmount),
    total: n(p.total),
    cashDue: n(p.cashDue),
    goldDue: n(p.goldDue),
    totalWeight: n(p.totalWeight),
    notes: p.notes,
    createdAt: p.createdAt,
    createdBy: p.createdBy,
    cancelledAt: p.cancelledAt,
    cancelledBy: p.cancelledBy,
    cancelReason: p.cancelReason,
    lines: p.lines.map((l) => ({
      id: l.id,
      itemId: l.itemId,
      itemStatus: l.item.status,
      barcode: l.barcode,
      description: l.description,
      karat: l.karatName,
      purity: n(l.purity),
      grossWeight: n(l.grossWeight),
      stoneWeight: n(l.stoneWeight),
      netWeight: n(l.netWeight),
      pureWeight: n(l.pureWeight),
      pricePerGram: n(l.pricePerGram),
      makingCost: n(l.makingCost),
      goldValue: n(l.goldValue),
      makingValue: n(l.makingValue),
      stonesValue: n(l.stonesValue),
      vatRate: n(l.vatRate),
      vatAmount: n(l.vatAmount),
      total: n(l.total),
      returned: Boolean(l.returnLine),
    })),
    returns: p.returns.map((r) => ({
      id: r.id,
      number: r.number,
      returnNo: purchaseReturnNo(r.number),
      reason: r.reason,
      total: n(r.total),
      vatAmount: n(r.vatAmount),
      cashDue: n(r.cashDue),
      goldDue: n(r.goldDue),
      createdAt: r.createdAt,
      createdBy: r.createdBy.name,
      lineIds: r.lines.map((l) => l.purchaseLineId),
    })),
  };
}
export type PurchaseDTO = ReturnType<typeof toPurchaseDTO>;

/** فاتورة شراء: تُدخل كل قطعة للمخزن بتكلفتها، وتضيف المستحق لرصيد المورد نقداً و/أو ذهباً */
export async function createPurchase(actor: Actor, input: z.input<typeof CreatePurchaseInput>) {
  assertCan(actor, "purchases.create");
  const data = parseInput(CreatePurchaseInput, input);
  const [supplier, warehouse, karats, categories, prices] = await Promise.all([
    db.supplier.findUnique({ where: { id: data.supplierId } }),
    db.warehouse.findUnique({ where: { id: data.warehouseId } }),
    db.karat.findMany(),
    db.category.findMany(),
    latestPrices(),
  ]);
  if (!supplier) throw new AppError("supplierRequired", 422, { field: "supplierId" });
  if (!supplier.active) throw new AppError("supplierInactive", 409);
  if (!warehouse) throw new AppError("warehouseRequired", 422, { field: "warehouseId" });

  const priced = data.lines.map((l, i) => {
    const karat = karats.find((k) => k.id === l.karatId);
    const category = categories.find((c) => c.id === l.categoryId);
    if (!karat) throw new AppError("karatRequired", 422, { field: `lines.${i}.karatId` });
    if (!category) throw new AppError("categoryRequired", 422, { field: `lines.${i}.categoryId` });
    const pricePerGram = l.pricePerGram ?? prices.find((p) => p.karatId === karat.id)?.pricePerGram;
    if (!pricePerGram) throw new AppError("noPrice", 422, { karat: karat.name });
    const vatRate = vatRateFor(category);
    const calc = pricePurchaseLine({
      grossWeight: l.grossWeight,
      stoneWeight: l.stoneWeight,
      purity: n(karat.purity),
      pricePerGram,
      makingCost: l.makingCost,
      stonesCost: l.stonesCost,
      vatRate,
      settlement: data.settlement,
    });
    return { input: l, karat, pricePerGram, vatRate, calc };
  });

  const given = data.lines.flatMap((l) => (l.barcode ? [l.barcode.toUpperCase()] : []));
  if (new Set(given).size !== given.length) throw new AppError("barcodeTaken", 409);
  const totals = sumPurchase(priced.map((p) => p.calc));

  try {
    const created = await db.$transaction(async (tx) => {
      if (given.length && (await tx.item.count({ where: { barcode: { in: given } } })) > 0)
        throw new AppError("barcodeTaken", 409);
      const auto = await nextBarcodes(tx, priced.length - given.length);
      const codes = priced.map((p) => p.input.barcode?.toUpperCase() || auto.shift()!);

      const items = await tx.item.createManyAndReturn({
        data: priced.map((p, i) => ({
          barcode: codes[i],
          name: p.input.name,
          categoryId: p.input.categoryId,
          karatId: p.karat.id,
          warehouseId: data.warehouseId,
          grossWeight: p.input.grossWeight,
          stoneWeight: p.input.stoneWeight,
          makingCharge: p.input.makingCharge,
          stonesValue: p.input.stonesValue ?? p.input.stonesCost,
          costPrice: p.calc.cost,
        })),
        select: { id: true, barcode: true },
      });
      const idOf = new Map(items.map((i) => [i.barcode, i.id]));

      const invoice = await tx.purchaseInvoice.create({
        data: {
          supplierId: supplier.id,
          supplierRef: data.supplierRef || null,
          warehouseId: data.warehouseId,
          settlement: data.settlement,
          goldValue: totals.goldValue,
          makingValue: totals.makingValue,
          stonesValue: totals.stonesValue,
          subtotal: totals.subtotal,
          vatAmount: totals.vat,
          total: totals.total,
          cashDue: totals.cashDue,
          goldDue: totals.goldDue,
          totalWeight: totals.totalWeight,
          notes: data.notes || null,
          createdById: actor.userId,
          lines: {
            createMany: {
              data: priced.map((p, i) => ({
                itemId: idOf.get(codes[i])!,
                barcode: codes[i],
                description: p.input.name,
                karatName: p.karat.name,
                purity: p.karat.purity,
                grossWeight: p.input.grossWeight,
                stoneWeight: p.input.stoneWeight,
                netWeight: p.calc.netWeight,
                pureWeight: p.calc.pureWeight,
                pricePerGram: p.pricePerGram,
                makingCost: p.input.makingCost,
                goldValue: p.calc.goldValue,
                makingValue: p.calc.makingValue,
                stonesValue: p.calc.stonesValue,
                vatRate: p.vatRate,
                vatAmount: p.calc.vat,
                total: p.calc.total,
              })),
            },
          },
        },
      });
      await post(tx, actor, {
        source: "PURCHASE",
        sourceId: invoice.id,
        reference: purchaseNo(invoice.number),
        description: `شراء ${purchaseNo(invoice.number)} - ${supplier.name}`,
        branchId: warehouse.branchId,
        lines: purchaseEntry({
          supplierId: supplier.id,
          subtotal: totals.subtotal,
          vat: totals.vat,
          cashDue: totals.cashDue,
          goldValue: round2(totals.total - totals.cashDue),
          goldDue: totals.goldDue,
        }),
      });
      await tx.stockMovement.createMany({
        data: items.map((i) => ({
          type: "RECEIPT" as const,
          itemId: i.id,
          toWarehouseId: data.warehouseId,
          note: purchaseNo(invoice.number),
          createdById: actor.userId,
        })),
      });
      await audit(tx, actor, "purchase.create", "PurchaseInvoice", invoice.id, {
        purchase: purchaseNo(invoice.number),
        supplier: supplier.name,
        total: totals.total,
        goldDue: totals.goldDue,
      });
      return invoice;
    });
    return getPurchase(actor, created.id);
  } catch (e) {
    // باركود تلقائي تكرر لأن فاتورتين حُفظتا في نفس اللحظة؛ إعادة المحاولة تكفي
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      throw new AppError("barcodeTaken", 409);
    throw e;
  }
}

export const PurchaseFilters = PageQuery.extend({
  supplierId: z.string().optional(),
  status: z.enum(["ACTIVE", "CANCELLED"]).optional(),
});

export async function listPurchases(actor: Actor, filters: z.input<typeof PurchaseFilters>) {
  assertCan(actor, "purchases.view");
  const f = parseInput(PurchaseFilters, filters);
  const rows = await db.purchaseInvoice.findMany({
    where: { ...(f.supplierId && { supplierId: f.supplierId }), ...(f.status && { status: f.status }) },
    include,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    ...cursorArgs(f),
  });
  const page = paginate(rows, f.limit);
  return { data: page.data.map(toPurchaseDTO), nextCursor: page.nextCursor };
}

export async function getPurchase(actor: Actor, idOrNumber: string) {
  assertCan(actor, "purchases.view");
  const num = /^(PUR-)?\d+$/i.test(idOrNumber) ? Number(idOrNumber.replace(/^PUR-/i, "")) : undefined;
  const p = await db.purchaseInvoice.findFirst({
    where: { OR: [{ id: idOrNumber }, ...(num ? [{ number: num }] : [])] },
    include,
  });
  if (!p) throw notFound();
  return toPurchaseDTO(p);
}

/** الإلغاء مسموح فقط إن كانت كل القطع ما زالت في المخزن؛ تخرج القطع بحالة "أُرجعت للمورد" */
export async function cancelPurchase(actor: Actor, id: string, reason?: string) {
  assertCan(actor, "purchases.cancel");
  const p = await getPurchase(actor, id);
  if (p.status === "CANCELLED") throw new AppError("invoiceCancelled", 409);
  if (p.returns.length > 0) throw new AppError("cannotCancelWithReturns", 409);
  const itemIds = p.lines.map((l) => l.itemId);
  await db.$transaction(async (tx) => {
    const updated = await tx.purchaseInvoice.updateMany({
      where: { id: p.id, status: "ACTIVE" },
      data: { status: "CANCELLED", cancelledAt: new Date(), cancelledById: actor.userId, cancelReason: reason || null },
    });
    if (updated.count !== 1) throw new AppError("invoiceCancelled", 409);
    const items = await tx.item.findMany({ where: { id: { in: itemIds } } });
    const removed = await tx.item.updateMany({
      where: { id: { in: itemIds }, status: "IN_STOCK" },
      data: { status: "RETURNED" },
    });
    if (removed.count !== itemIds.length) throw new AppError("purchaseItemsNotInStock", 409);
    await tx.stockMovement.createMany({
      data: items.map((i) => ({
        type: "CANCEL" as const,
        itemId: i.id,
        fromWarehouseId: i.warehouseId,
        note: p.purchaseNo,
        createdById: actor.userId,
      })),
    });
    await reverseSource(tx, actor, ["PURCHASE"], p.id, {
      source: "PURCHASE_CANCEL",
      description: `إلغاء ${p.purchaseNo}`,
    });
    await audit(tx, actor, "purchase.cancel", "PurchaseInvoice", p.id, {
      purchase: p.purchaseNo,
      total: p.total,
      reason: reason ?? null,
    });
  });
  return getPurchase(actor, p.id);
}

/**
 * مرتجع مشتريات جزئي: القطع المختارة تخرج من المخزن بحالة "أُرجعت للمورد"،
 * ويُخفَّض المستحق للمورد نقداً وذهباً بقيمة أسطرها، ويُعكس قيدها.
 */
export async function createPurchaseReturn(actor: Actor, id: string, lineIds: string[], reason?: string) {
  assertCan(actor, "purchases.return");
  if (lineIds.length === 0) throw new AppError("nothingSelected", 422);
  const p = await getPurchase(actor, id);
  if (p.status === "CANCELLED") throw new AppError("invoiceCancelled", 409);
  const lines = p.lines.filter((l) => lineIds.includes(l.id));
  if (lines.length !== lineIds.length || lines.some((l) => l.returned)) throw new AppError("alreadyReturned", 409);
  const t = purchaseReturnTotals(lines, p.settlement);
  try {
    await db.$transaction(async (tx) => {
      const itemIds = lines.map((l) => l.itemId);
      const removed = await tx.item.updateMany({
        where: { id: { in: itemIds }, status: "IN_STOCK" },
        data: { status: "RETURNED" },
      });
      if (removed.count !== itemIds.length) throw new AppError("purchaseItemsNotInStock", 409);
      const ret = await tx.purchaseReturn.create({
        data: {
          invoiceId: p.id,
          supplierId: p.supplier.id,
          reason: reason || null,
          subtotal: t.subtotal,
          vatAmount: t.vat,
          total: t.total,
          cashDue: t.cashDue,
          goldDue: t.goldDue,
          createdById: actor.userId,
          lines: { createMany: { data: lines.map((l) => ({ purchaseLineId: l.id, total: l.total })) } },
        },
      });
      await tx.stockMovement.createMany({
        data: lines.map((l) => ({
          type: "CANCEL" as const,
          itemId: l.itemId,
          fromWarehouseId: p.warehouse.id,
          note: purchaseReturnNo(ret.number),
          createdById: actor.userId,
        })),
      });
      const wh = await tx.warehouse.findUniqueOrThrow({ where: { id: p.warehouse.id } });
      await post(tx, actor, {
        source: "PURCHASE_RETURN",
        sourceId: p.id,
        reference: purchaseReturnNo(ret.number),
        description: `مرتجع ${purchaseReturnNo(ret.number)} من ${p.purchaseNo} - ${p.supplier.name}`,
        branchId: wh.branchId,
        lines: flip(
          purchaseEntry({
            supplierId: p.supplier.id,
            subtotal: t.subtotal,
            vat: t.vat,
            cashDue: t.cashDue,
            goldValue: t.goldValue,
            goldDue: t.goldDue,
          }),
        ),
      });
      await audit(tx, actor, "purchase.return", "PurchaseInvoice", p.id, {
        return: purchaseReturnNo(ret.number),
        total: t.total,
        goldDue: t.goldDue,
      });
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      throw new AppError("alreadyReturned", 409);
    throw e;
  }
  return getPurchase(actor, p.id);
}

/** جسم طلب مرتجع المشتريات عبر REST */
export const PurchaseReturnBody = z.object({
  lineIds: z.array(z.string().min(1)).min(1, "emptyLines"),
  reason: z.string().trim().max(300).optional(),
});
