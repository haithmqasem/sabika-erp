import { Prisma, type PaymentMethod, type SaleSource } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { latestPrices } from "@/lib/prices";
import { round2 } from "@/lib/pricing";
import { can } from "@/lib/permissions";
import { buildInvoiceLines, invoiceNo, quoteForSale, returnNo } from "@/lib/sales";
import { saleEntry, saleReturnEntry, type MoneySide } from "@/lib/postings";
import { audit } from "../audit";
import { assertCan, assertCanAny, type Actor } from "../auth";
import { AppError, forbidden, notFound } from "../errors";
import { actorBranch, branchById, moneyLine, netBalance, post, reverseSource } from "../ledger";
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
  customerId: z.string().min(1).optional(),
  paymentMethod: z.enum(["CASH", "CARD", "TRANSFER", "CREDIT"]).default("CASH"),
  notes: z.string().trim().max(500).optional(),
});

/** الحساب المقابل للنقدية حسب طريقة الدفع: صندوق، بنك، أو ذمة العميل في البيع الآجل */
function moneySide(
  branch: Awaited<ReturnType<typeof actorBranch>>,
  method: PaymentMethod,
  customerId: string | null,
): MoneySide {
  if (method !== "CREDIT") return moneyLine(branch, method);
  if (!customerId) throw new AppError("creditNeedsCustomer", 422);
  return { account: "RECEIVABLES", customerId };
}

async function resolveCustomer(tx: Tx, data: z.output<typeof CreateInvoiceInput>) {
  if (data.customerId) {
    const c = await tx.customer.findUnique({ where: { id: data.customerId } });
    if (!c) throw new AppError("notFound", 404, { field: "customerId" });
    return c;
  }
  const phone = data.customerPhone || undefined;
  if (!phone) return null;
  return tx.customer.upsert({
    where: { phone },
    update: data.customerName ? { name: data.customerName } : {},
    create: { phone, name: data.customerName || phone },
  });
}

/** العميل والفرع والحساب الذي تدخل إليه قيمة البيع */
async function saleParty(tx: Tx, actor: Actor, data: z.output<typeof CreateInvoiceInput>, total: number) {
  const customer = await resolveCustomer(tx, data);
  if (data.paymentMethod === "CREDIT" && customer) await checkCreditLimit(tx, customer, total);
  const branch = await actorBranch(tx, actor);
  return { customer, branch, money: moneySide(branch, data.paymentMethod, customer?.id ?? null) };
}

async function postSale(
  tx: Tx,
  actor: Actor,
  inv: { id: string; number: number; customerName: string | null; branchId: string | null },
  money: MoneySide,
  t: { subtotal: number; discount: number; vat: number; total: number; cost: number },
) {
  await post(tx, actor, {
    source: "SALE",
    sourceId: inv.id,
    reference: invoiceNo(inv.number),
    description: `بيع ${invoiceNo(inv.number)}${inv.customerName ? ` - ${inv.customerName}` : ""}`,
    branchId: inv.branchId,
    lines: saleEntry({ money, ...t }),
  });
}

/** البيع الآجل لا يتجاوز الحد الائتماني للعميل (صفر = بلا حد) */
async function checkCreditLimit(tx: Tx, customer: { id: string; creditLimit: Prisma.Decimal }, total: number) {
  const limit = n(customer.creditLimit);
  if (limit <= 0) return;
  const balance = await netBalance({ customerId: customer.id, account: { systemKey: "RECEIVABLES" } }, tx);
  if (round2(balance + total) > limit)
    throw new AppError("creditLimitExceeded", 422, { available: String(round2(limit - balance)) });
}

/** تحميل القطع وتسعيرها بسعر اليوم مع التحقق من حد الخصم */
async function priceLines(
  tx: Tx,
  actor: Actor,
  inputLines: z.output<typeof CreateInvoiceInput>["lines"],
  prices: Map<string, number | null>,
) {
  const items = await tx.item.findMany({
    where: {
      OR: [
        { id: { in: inputLines.flatMap((l) => l.itemId ?? []) } },
        { barcode: { in: inputLines.flatMap((l) => l.barcode?.toUpperCase() ?? []) } },
      ],
    },
    include: { karat: true, category: true },
  });
  return inputLines.map((l) => {
    const item = items.find((i) => i.id === l.itemId || i.barcode === l.barcode?.toUpperCase());
    if (!item) throw new AppError("notFound", 404, { field: l.barcode ?? l.itemId ?? "" });
    const q = quoteForSale(item, prices.get(item.karatId), round2(l.discount));
    if (!q.ok) throw new AppError(q.error, 409, q.vars);
    checkDiscount(actor, q.line.discount, q.line.making);
    return { item, pricePerGram: prices.get(item.karatId)!, line: q.line };
  });
}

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
      const entries = await priceLines(tx, actor, data.lines, prices);
      const ids = entries.map((e) => e.item.id);
      if (new Set(ids).size !== ids.length) throw new AppError("alreadyInCart", 422);
      const { lines, totals } = buildInvoiceLines(entries);

      // حجز القطع: لا يُحدَّث إلا ما زال في المخزن، فلو باعها أحد في نفس اللحظة يختلف العدد
      const sold = await tx.item.updateMany({
        where: { id: { in: ids }, status: "IN_STOCK" },
        data: { status: "SOLD" },
      });
      if (sold.count !== ids.length) throw new AppError("soldMeanwhile", 409);

      const { customer, branch, money } = await saleParty(tx, actor, data, totals.total);

      const created = await tx.salesInvoice.create({
        data: {
          customerId: customer?.id,
          customerName: data.customerName || customer?.name,
          customerPhone: data.customerPhone || customer?.phone,
          branchId: branch.id,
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
          lines: { createMany: { data: lines.map((l, i) => ({ ...l, cost: entries[i].item.costPrice })) } },
        },
        include: invoiceInclude,
      });
      const cost = round2(entries.reduce((a, e) => a + n(e.item.costPrice), 0));
      await postSale(tx, actor, created, money, { ...totals, cost });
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
      const branch = await branchById(tx, inv.branchId, actor);
      await post(tx, actor, {
        source: "SALE_RETURN",
        sourceId: inv.id,
        reference: returnNo(ret.number),
        description: `مرتجع ${returnNo(ret.number)} من ${invoiceNo(inv.number)}`,
        branchId: branch.id,
        lines: saleReturnEntry({
          money: moneySide(branch, inv.paymentMethod, inv.customerId),
          taxable: sum("taxable"),
          vat: sum("vatAmount"),
          total: sum("total"),
          cost: round2(lines.reduce((a, l) => a + n(l.cost), 0)),
        }),
      });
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
    await reverseSource(tx, actor, ["SALE"], inv.id, {
      source: "SALE_CANCEL",
      description: `إلغاء ${invoiceNo(inv.number)}`,
    });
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
