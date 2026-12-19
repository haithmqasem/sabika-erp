import { Prisma, type PaymentMethod, type SaleSource } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { latestPrices } from "@/lib/prices";
import { round2 } from "@/lib/pricing";
import { can } from "@/lib/permissions";
import { buildInvoiceLines, invoiceNo, PAYMENT_METHODS, quoteForSale, returnNo } from "@/lib/sales";
import { audit } from "../audit";
import { assertCan, assertCanAny, type Actor } from "../auth";
import { AppError, forbidden, notFound } from "../errors";
import { cursorArgs, PageQuery, paginate, parseInput } from "../validate";

type Tx = Prisma.TransactionClient;

const invoiceInclude = {
  createdBy: { select: { id: true, name: true } },
  cancelledBy: { select: { id: true, name: true } },
  lines: { include: { returnLine: true }, orderBy: { barcode: "asc" } },
  returns: { orderBy: { number: "asc" }, include: { createdBy: { select: { name: true } }, lines: true } },
} satisfies Prisma.SalesInvoiceInclude;
type FullInvoice = Prisma.SalesInvoiceGetPayload<{ include: typeof invoiceInclude }>;

const n = (d: { toString(): string }) => Number(d.toString());

export function toInvoiceDTO(i: FullInvoice) {
  return {
    id: i.id,
    number: i.number,
    invoiceNo: invoiceNo(i.number),
    uuid: i.uuid,
    status: i.status,
    source: i.source,
    createdAt: i.createdAt,
    createdBy: i.createdBy,
    customer: { id: i.customerId, name: i.customerName, phone: i.customerPhone },
    paymentMethod: i.paymentMethod,
    subtotal: n(i.subtotal),
    discount: n(i.discount),
    vatAmount: n(i.vatAmount),
    total: n(i.total),
    notes: i.notes,
    cancelledAt: i.cancelledAt,
    cancelledBy: i.cancelledBy,
    cancelReason: i.cancelReason,
    lines: i.lines.map((l) => ({
      id: l.id,
      itemId: l.itemId,
      barcode: l.barcode,
      description: l.description,
      karat: l.karatName,
      grossWeight: n(l.grossWeight),
      stoneWeight: n(l.stoneWeight),
      netWeight: n(l.netWeight),
      pricePerGram: n(l.pricePerGram),
      goldValue: n(l.goldValue),
      makingValue: n(l.makingValue),
      stonesValue: n(l.stonesValue),
      discount: n(l.discount),
      taxable: n(l.taxable),
      vatRate: n(l.vatRate),
      vatAmount: n(l.vatAmount),
      total: n(l.total),
      returned: Boolean(l.returnLine),
    })),
    returns: i.returns.map((r) => ({
      id: r.id,
      number: r.number,
      returnNo: returnNo(r.number),
      reason: r.reason,
      total: n(r.total),
      vatAmount: n(r.vatAmount),
      createdAt: r.createdAt,
      createdBy: r.createdBy.name,
      lineIds: r.lines.map((l) => l.invoiceLineId),
    })),
  };
}
export type InvoiceDTO = ReturnType<typeof toInvoiceDTO>;

/** من يرى الفاتورة: صاحب view_all، أو صاحب view_own إن كان هو من أنشأها */
function canSeeInvoice(actor: Actor, inv: { createdById: string }) {
  return can(actor, "sales.view_all") || (can(actor, "sales.view_own") && inv.createdById === actor.userId);
}

async function loadVisibleInvoice(actor: Actor, idOrNumber: string, tx: Tx = db) {
  const asNumber = /^(INV-)?\d+$/i.test(idOrNumber) ? Number(idOrNumber.replace(/^INV-/i, "")) : undefined;
  const inv = await tx.salesInvoice.findFirst({
    where: { OR: [{ id: idOrNumber }, ...(asNumber ? [{ number: asNumber }] : [])] },
    include: invoiceInclude,
  });
  if (!inv) throw notFound();
  if (!canSeeInvoice(actor, inv)) throw forbidden();
  return inv;
}

/** حد الخصم حسب الدور: نسبة من قيمة المصنعية */
function checkDiscount(actor: Actor, discount: number, making: number) {
  if (discount <= 0) return;
  if (!can(actor, "sales.discount")) throw new AppError("discountNotAllowed", 403);
  const max = round2((making * actor.maxDiscountPct) / 100);
  if (discount > max) throw new AppError("discountOverLimit", 422, { max: String(actor.maxDiscountPct) });
}

// ───── عرض سعر قطعة للبيع ─────

export async function quoteItem(actor: Actor, barcode: string) {
  assertCan(actor, "sales.create");
  const item = await db.item.findUnique({
    where: { barcode: barcode.trim().toUpperCase() },
    include: { karat: true, category: true },
  });
  if (!item) throw notFound();
  const price = (await latestPrices()).find((p) => p.karatId === item.karatId)?.pricePerGram;
  const q = quoteForSale(item, price);
  if (!q.ok) throw new AppError(q.error, 409, q.vars);
  return {
    itemId: item.id,
    barcode: item.barcode,
    name: item.name,
    karat: item.karat.name,
    netWeight: q.line.netWeight,
    pricePerGram: price!,
    goldValue: q.line.goldValue,
    making: q.line.making,
    stonesValue: q.line.stonesValue,
    vatRate: q.line.vatRate,
    subtotal: q.line.subtotal,
    vat: q.line.vat,
    total: q.line.total,
    maxDiscount: can(actor, "sales.discount") ? round2((q.line.making * actor.maxDiscountPct) / 100) : 0,
  };
}

// ───── إنشاء فاتورة ─────

export const CreateInvoiceInput = z.object({
  lines: z
    .array(
      z
        .object({
          itemId: z.string().optional(),
          barcode: z.string().optional(),
          discount: z.number().min(0).default(0),
        })
        .refine((l) => l.itemId || l.barcode, { message: "validation", path: ["barcode"] }),
    )
    .min(1, "emptyCart")
    .max(100),
  customerName: z.string().trim().max(120).optional(),
  customerPhone: z.string().trim().max(20).optional(),
  paymentMethod: z.enum(PAYMENT_METHODS as [PaymentMethod, ...PaymentMethod[]]).default("CASH"),
  notes: z.string().trim().max(500).optional(),
});

export async function createInvoice(
  actor: Actor,
  input: z.input<typeof CreateInvoiceInput>,
  opts: { idempotencyKey?: string; source?: SaleSource } = {},
) {
  assertCan(actor, "sales.create");
  const data = parseInput(CreateInvoiceInput, input);

  // نفس الطلب أُرسل من قبل؟ نُرجع نفس الفاتورة بدل إنشاء نسخة ثانية
  if (opts.idempotencyKey) {
    const existing = await db.salesInvoice.findUnique({
      where: { idempotencyKey: opts.idempotencyKey },
      include: invoiceInclude,
    });
    if (existing) {
      const sameItems =
        existing.lines.length === data.lines.length &&
        data.lines.every((l) =>
          existing.lines.some((x) => x.itemId === l.itemId || x.barcode === l.barcode?.toUpperCase()),
        );
      if (!sameItems || existing.createdById !== actor.userId) throw new AppError("idempotencyConflict", 409);
      return { invoice: toInvoiceDTO(existing), replayed: true };
    }
  }

  const prices = new Map((await latestPrices()).map((p) => [p.karatId, p.pricePerGram]));
  try {
    const invoice = await db.$transaction(async (tx) => {
      const items = await tx.item.findMany({
        where: {
          OR: [
            { id: { in: data.lines.flatMap((l) => l.itemId ?? []) } },
            { barcode: { in: data.lines.flatMap((l) => l.barcode?.toUpperCase() ?? []) } },
          ],
        },
        include: { karat: true, category: true },
      });
      const entries = data.lines.map((l) => {
        const item = items.find((i) => i.id === l.itemId || i.barcode === l.barcode?.toUpperCase());
        if (!item) throw new AppError("notFound", 404, { field: l.barcode ?? l.itemId ?? "" });
        const q = quoteForSale(item, prices.get(item.karatId), round2(l.discount));
        if (!q.ok) throw new AppError(q.error, 409, q.vars);
        checkDiscount(actor, q.line.discount, q.line.making);
        return { item, pricePerGram: prices.get(item.karatId)!, line: q.line };
      });
      const ids = entries.map((e) => e.item.id);
      if (new Set(ids).size !== ids.length) throw new AppError("alreadyInCart", 422);
      const { lines, totals } = buildInvoiceLines(entries);

      // حجز القطع: لا يُحدَّث إلا ما زال في المخزن، فلو باعها أحد في نفس اللحظة يختلف العدد
      const sold = await tx.item.updateMany({
        where: { id: { in: ids }, status: "IN_STOCK" },
        data: { status: "SOLD" },
      });
      if (sold.count !== ids.length) throw new AppError("soldMeanwhile", 409);

      const phone = data.customerPhone || undefined;
      const customer = phone
        ? await tx.customer.upsert({
            where: { phone },
            update: data.customerName ? { name: data.customerName } : {},
            create: { phone, name: data.customerName || phone },
          })
        : null;

      const created = await tx.salesInvoice.create({
        data: {
          customerId: customer?.id,
          customerName: data.customerName || customer?.name,
          customerPhone: phone,
          paymentMethod: data.paymentMethod,
          subtotal: totals.subtotal,
          discount: totals.discount,
          vatAmount: totals.vat,
          total: totals.total,
          notes: data.notes || null,
          source: opts.source ?? (actor.kind === "api" ? "API" : "POS"),
          idempotencyKey: opts.idempotencyKey,
          apiKeyId: actor.apiKeyId,
          createdById: actor.userId,
          lines: { createMany: { data: lines } },
        },
        include: invoiceInclude,
      });
      await tx.stockMovement.createMany({
        data: entries.map(({ item }) => ({
          type: "SALE" as const,
          itemId: item.id,
          fromWarehouseId: item.warehouseId,
          note: invoiceNo(created.number),
          createdById: actor.userId,
        })),
      });
      if (totals.discount > 0) {
        await audit(tx, actor, "invoice.discount", "SalesInvoice", created.id, { discount: totals.discount });
      }
      return created;
    });
    return { invoice: toInvoiceDTO(invoice), replayed: false };
  } catch (e) {
    // طلبان متزامنان بنفس مفتاح التكرار
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      throw new AppError("idempotencyConflict", 409);
    throw e;
  }
}

// ───── العرض ─────

export const InvoiceFilters = PageQuery.extend({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  status: z.enum(["ACTIVE", "CANCELLED"]).optional(),
});

export async function listInvoices(actor: Actor, filters: z.input<typeof InvoiceFilters>) {
  assertCanAny(actor, ["sales.view_all", "sales.view_own"]);
  const f = parseInput(InvoiceFilters, filters);
  const where: Prisma.SalesInvoiceWhereInput = {
    ...(!can(actor, "sales.view_all") && { createdById: actor.userId }),
    ...(f.status && { status: f.status }),
    ...((f.from || f.to) && { createdAt: { gte: f.from, lte: f.to } }),
  };
  const rows = await db.salesInvoice.findMany({
    where,
    include: invoiceInclude,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    ...cursorArgs(f),
  });
  const page = paginate(rows, f.limit);
  return { data: page.data.map(toInvoiceDTO), nextCursor: page.nextCursor };
}

export async function getInvoice(actor: Actor, idOrNumber: string) {
  assertCanAny(actor, ["sales.view_all", "sales.view_own"]);
  return toInvoiceDTO(await loadVisibleInvoice(actor, idOrNumber));
}

// ───── المرتجع والإلغاء ─────

export async function createReturn(actor: Actor, invoiceId: string, lineIds: string[], reason?: string) {
  assertCan(actor, "sales.return");
  if (lineIds.length === 0) throw new AppError("nothingSelected", 422);
  try {
    await db.$transaction(async (tx) => {
      const inv = await loadVisibleInvoice(actor, invoiceId, tx);
      if (inv.status === "CANCELLED") throw new AppError("invoiceCancelled", 409);
      const lines = inv.lines.filter((l) => lineIds.includes(l.id));
      if (lines.length !== lineIds.length || lines.some((l) => l.returnLine))
        throw new AppError("alreadyReturned", 409);

      const sum = (f: "taxable" | "vatAmount" | "total") => round2(lines.reduce((a, l) => a + n(l[f]), 0));
      const ret = await tx.salesReturn.create({
        data: {
          invoiceId: inv.id,
          reason: reason || null,
          taxable: sum("taxable"),
          vatAmount: sum("vatAmount"),
          total: sum("total"),
          createdById: actor.userId,
          lines: {
            createMany: {
              data: lines.map((l) => ({
                invoiceLineId: l.id,
                taxable: l.taxable,
                vatAmount: l.vatAmount,
                total: l.total,
              })),
            },
          },
        },
      });
      await restock(
        tx,
        actor,
        lines.map((l) => l.itemId),
        "RETURN",
        returnNo(ret.number),
      );
      await audit(tx, actor, "invoice.return", "SalesInvoice", inv.id, {
        return: returnNo(ret.number),
        total: sum("total"),
      });
    });
  } catch (e) {
    // قيد التفرد على سطر المرتجع يمنع إرجاع نفس القطعة مرتين في طلبين متزامنين
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      throw new AppError("alreadyReturned", 409);
    throw e;
  }
  return getInvoice(actor, invoiceId);
}

export async function cancelInvoice(actor: Actor, invoiceId: string, reason?: string) {
  assertCan(actor, "sales.cancel");
  await db.$transaction(async (tx) => {
    const inv = await loadVisibleInvoice(actor, invoiceId, tx);
    if (inv.status === "CANCELLED") throw new AppError("invoiceCancelled", 409);
    if (inv.returns.length > 0) throw new AppError("cannotCancelWithReturns", 409);
    // التحديث المشروط يمنع إلغاء نفس الفاتورة مرتين في نفس اللحظة
    const updated = await tx.salesInvoice.updateMany({
      where: { id: inv.id, status: "ACTIVE" },
      data: { status: "CANCELLED", cancelledAt: new Date(), cancelledById: actor.userId, cancelReason: reason || null },
    });
    if (updated.count !== 1) throw new AppError("invoiceCancelled", 409);
    await restock(
      tx,
      actor,
      inv.lines.map((l) => l.itemId),
      "CANCEL",
      invoiceNo(inv.number),
    );
    await audit(tx, actor, "invoice.cancel", "SalesInvoice", inv.id, { total: n(inv.total), reason: reason ?? null });
  });
  return getInvoice(actor, invoiceId);
}

async function restock(tx: Tx, actor: Actor, itemIds: string[], type: "RETURN" | "CANCEL", note: string) {
  const items = await tx.item.findMany({ where: { id: { in: itemIds } } });
  await tx.item.updateMany({ where: { id: { in: itemIds } }, data: { status: "IN_STOCK" } });
  await tx.stockMovement.createMany({
    data: items.map((i) => ({ type, itemId: i.id, toWarehouseId: i.warehouseId, note, createdById: actor.userId })),
  });
}
