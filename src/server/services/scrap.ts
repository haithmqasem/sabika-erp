import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { can } from "@/lib/permissions";
import { latestPrices } from "@/lib/prices";
import { round2 } from "@/lib/pricing";
import { disposalNo, priceScrapLine, pureWeight, round3, scrapNo } from "@/lib/purchases";
import { PAYMENT_METHODS } from "@/lib/sales";
import { averageCost, goldBookValue, scrapDisposalEntry, scrapPurchaseEntry } from "@/lib/postings";
import { audit } from "../audit";
import { assertCan, assertCanAny, type Actor } from "../auth";
import { AppError, forbidden, notFound } from "../errors";
import { branchById, goldPosition, moneyLine, post, reverseSource } from "../ledger";
import { cursorArgs, PageQuery, paginate, parseInput } from "../validate";

type Tx = Prisma.TransactionClient;
const n = (d: { toString(): string }) => Number(d.toString());

// ───── الرصيد والأقفال ─────

/**
 * قفل لكل (مستودع، عيار) حتى نهاية المعاملة: عمليتا سحب متزامنتان من نفس الرصيد
 * تُنفَّذان بالتتابع، فلا يصير الرصيد سالباً. الترتيب يمنع الجمود (deadlock).
 */
async function lockScrap(tx: Tx, warehouseId: string, karatIds: string[]) {
  for (const k of [...new Set(karatIds)].sort()) {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`scrap:${warehouseId}:${k}`}))`;
  }
}

async function balancesFor(tx: Tx, warehouseId: string, karatIds: string[]) {
  const rows = await tx.scrapMovement.groupBy({
    by: ["karatId"],
    where: { warehouseId, karatId: { in: karatIds } },
    _sum: { weight: true, value: true },
  });
  return new Map(rows.map((r) => [r.karatId, { weight: n(r._sum.weight ?? 0), value: n(r._sum.value ?? 0) }]));
}

/**
 * يسحب أوزاناً من رصيد الكسر بعد التأكد من كفايته، ويُرجع تكلفتها:
 * القيمة المحددة في السطر (إلغاء شراء بعينه) أو متوسط تكلفة الرصيد.
 */
async function withdraw(
  tx: Tx,
  actor: Actor,
  warehouseId: string,
  lines: { karatId: string; karatName: string; weight: number; value?: number }[],
  ref: { type: "CANCEL" | "DISPOSAL"; purchaseId?: string; disposalId?: string },
) {
  const karatIds = lines.map((l) => l.karatId);
  await lockScrap(tx, warehouseId, karatIds);
  const balance = await balancesFor(tx, warehouseId, karatIds);
  const need = new Map<string, number>();
  for (const l of lines) need.set(l.karatId, round3((need.get(l.karatId) ?? 0) + l.weight));
  for (const l of lines) {
    const available = round3(balance.get(l.karatId)?.weight ?? 0);
    if (need.get(l.karatId)! > available)
      throw new AppError("insufficientScrap", 409, { karat: l.karatName, available: String(available) });
  }
  // لا يتكرر العيار في السحب الواحد (التصريف يرفض التكرار، والإلغاء يمر بأسطر الشراء)، فالمتوسط يُحسب من الرصيد قبل السحب
  const costs = lines.map((l) => {
    const b = balance.get(l.karatId) ?? { weight: 0, value: 0 };
    return l.value ?? averageCost({ weight: l.weight, stockWeight: b.weight, stockValue: b.value });
  });
  await tx.scrapMovement.createMany({
    data: lines.map((l, i) => ({
      type: ref.type,
      warehouseId,
      karatId: l.karatId,
      weight: -l.weight,
      value: -costs[i],
      purchaseId: ref.purchaseId,
      disposalId: ref.disposalId,
      createdById: actor.userId,
    })),
  });
  return round2(costs.reduce((a, c) => a + c, 0));
}

export async function scrapStock(actor: Actor) {
  assertCanAny(actor, ["scrap.view", "scrap.dispose"]);
  const [rows, karats, warehouses] = await Promise.all([
    db.scrapMovement.groupBy({ by: ["warehouseId", "karatId"], _sum: { weight: true } }),
    db.karat.findMany(),
    db.warehouse.findMany(),
  ]);
  return rows
    .map((r) => {
      const karat = karats.find((k) => k.id === r.karatId)!;
      const warehouse = warehouses.find((w) => w.id === r.warehouseId)!;
      const weight = round3(n(r._sum.weight ?? 0));
      return {
        warehouse: { id: warehouse.id, code: warehouse.code, name: warehouse.name },
        karat: { id: karat.id, name: karat.name, purity: n(karat.purity) },
        weight,
        pureWeight: pureWeight(weight, n(karat.purity)),
      };
    })
    .filter((r) => r.weight > 0)
    .sort((a, b) => a.warehouse.code.localeCompare(b.warehouse.code) || b.karat.purity - a.karat.purity);
}

// ───── شراء الكسر من العملاء ─────

export const CreateScrapInput = z.object({
  customerName: z.string().trim().min(1, "sellerNameRequired").max(120),
  customerPhone: z.string().trim().max(20).optional(),
  customerIdNumber: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9]{5,20}$/, "idNumberRequired"),
  warehouseId: z.string().min(1, "warehouseRequired"),
  paymentMethod: z.enum(PAYMENT_METHODS).default("CASH"),
  notes: z.string().trim().max(500).optional(),
  lines: z
    .array(
      z
        .object({
          karatId: z.string().min(1, "karatRequired"),
          description: z.string().trim().max(200).optional(),
          grossWeight: z.coerce.number().positive("weightPositive"),
          stoneWeight: z.coerce.number().min(0).default(0),
          /** يُرسل فقط لتغيير السعر المعتمد، ويحتاج صلاحية scrap.price_override */
          pricePerGram: z.coerce.number().positive().optional(),
        })
        .refine((l) => l.stoneWeight < l.grossWeight, { message: "stoneTooHeavy", path: ["stoneWeight"] }),
    )
    .min(1, "emptyLines")
    .max(50),
});

const include = {
  warehouse: { select: { id: true, code: true, name: true } },
  createdBy: { select: { id: true, name: true } },
  cancelledBy: { select: { id: true, name: true } },
  lines: true,
} satisfies Prisma.ScrapPurchaseInclude;
type FullScrap = Prisma.ScrapPurchaseGetPayload<{ include: typeof include }>;

export function toScrapDTO(s: FullScrap) {
  return {
    id: s.id,
    number: s.number,
    scrapNo: scrapNo(s.number),
    status: s.status,
    customer: { id: s.customerId, name: s.customerName, phone: s.customerPhone, idNumber: s.customerIdNumber },
    warehouse: s.warehouse,
    paymentMethod: s.paymentMethod,
    totalWeight: n(s.totalWeight),
    total: n(s.total),
    notes: s.notes,
    createdAt: s.createdAt,
    createdBy: s.createdBy,
    cancelledAt: s.cancelledAt,
    cancelledBy: s.cancelledBy,
    cancelReason: s.cancelReason,
    lines: s.lines.map((l) => ({
      id: l.id,
      karatId: l.karatId,
      karat: l.karatName,
      description: l.description,
      grossWeight: n(l.grossWeight),
      stoneWeight: n(l.stoneWeight),
      netWeight: n(l.netWeight),
      pureWeight: n(l.pureWeight),
      pricePerGram: n(l.pricePerGram),
      listPrice: n(l.listPrice),
      total: n(l.total),
    })),
  };
}
export type ScrapDTO = ReturnType<typeof toScrapDTO>;

/** أسعار شراء الكسر المعتمدة اليوم لكل عيار */
export async function scrapPrices(actor: Actor) {
  assertCanAny(actor, ["scrap.buy", "scrap.view"]);
  return (await latestPrices()).map((p) => ({
    karatId: p.karatId,
    karat: p.karat,
    purity: p.purity,
    buyPricePerGram: p.buyPricePerGram,
  }));
}

export async function createScrapPurchase(actor: Actor, input: z.input<typeof CreateScrapInput>) {
  assertCan(actor, "scrap.buy");
  const data = parseInput(CreateScrapInput, input);
  const [prices, warehouse] = await Promise.all([
    latestPrices(),
    db.warehouse.findUnique({ where: { id: data.warehouseId } }),
  ]);
  if (!warehouse) throw new AppError("warehouseRequired", 422, { field: "warehouseId" });

  let overridden = false;
  const lines = data.lines.map((l, i) => {
    const karat = prices.find((p) => p.karatId === l.karatId);
    if (!karat) throw new AppError("karatRequired", 422, { field: `lines.${i}.karatId` });
    const listPrice = karat.buyPricePerGram;
    if (l.pricePerGram !== undefined && l.pricePerGram !== listPrice) {
      if (!can(actor, "scrap.price_override")) throw new AppError("priceOverrideNotAllowed", 403);
      overridden = true;
    }
    const price = l.pricePerGram ?? listPrice;
    if (!price) throw new AppError("noScrapPrice", 422, { karat: karat.karat });
    const calc = priceScrapLine({ ...l, purity: karat.purity, pricePerGram: price });
    return {
      karatId: karat.karatId,
      karatName: karat.karat,
      description: l.description || null,
      grossWeight: l.grossWeight,
      stoneWeight: l.stoneWeight,
      netWeight: calc.netWeight,
      pureWeight: calc.pureWeight,
      pricePerGram: price,
      listPrice: listPrice ?? price,
      total: calc.total,
    };
  });
  const total = round2(lines.reduce((a, l) => a + l.total, 0));
  const totalWeight = round3(lines.reduce((a, l) => a + l.netWeight, 0));

  const created = await db.$transaction(async (tx) => {
    const phone = data.customerPhone || undefined;
    const customer = phone
      ? await tx.customer.upsert({
          where: { phone },
          update: {},
          create: { phone, name: data.customerName },
        })
      : null;
    const money = moneyLine(await branchById(tx, warehouse.branchId, actor), data.paymentMethod);
    const purchase = await tx.scrapPurchase.create({
      data: {
        branchId: warehouse.branchId,
        customerId: customer?.id,
        customerName: data.customerName,
        customerPhone: phone,
        customerIdNumber: data.customerIdNumber.toUpperCase(),
        warehouseId: warehouse.id,
        paymentMethod: data.paymentMethod,
        totalWeight,
        total,
        notes: data.notes || null,
        createdById: actor.userId,
        lines: { createMany: { data: lines } },
      },
    });
    await tx.scrapMovement.createMany({
      data: lines.map((l) => ({
        type: "PURCHASE" as const,
        warehouseId: warehouse.id,
        karatId: l.karatId,
        weight: l.netWeight,
        value: l.total,
        purchaseId: purchase.id,
        createdById: actor.userId,
      })),
    });
    await post(tx, actor, {
      source: "SCRAP_PURCHASE",
      sourceId: purchase.id,
      reference: scrapNo(purchase.number),
      description: `شراء كسر ${scrapNo(purchase.number)} - ${data.customerName}`,
      branchId: warehouse.branchId,
      lines: scrapPurchaseEntry({ money, total }),
    });
    await audit(tx, actor, overridden ? "scrap.buy_price_override" : "scrap.buy", "ScrapPurchase", purchase.id, {
      scrap: scrapNo(purchase.number),
      total,
      weight: totalWeight,
      ...(overridden && {
        prices: lines.map((l) => ({ karat: l.karatName, list: l.listPrice, paid: l.pricePerGram })),
      }),
    });
    return purchase;
  });
  return getScrapPurchase(actor, created.id);
}

/** صاحب scrap.view يرى الكل، ومن يملك الشراء فقط يرى سنداته */
const canSeeScrap = (actor: Actor, s: { createdById: string }) =>
  can(actor, "scrap.view") || (can(actor, "scrap.buy") && s.createdById === actor.userId);

export async function getScrapPurchase(actor: Actor, idOrNumber: string) {
  assertCanAny(actor, ["scrap.view", "scrap.buy"]);
  const num = /^(SCR-)?\d+$/i.test(idOrNumber) ? Number(idOrNumber.replace(/^SCR-/i, "")) : undefined;
  const s = await db.scrapPurchase.findFirst({
    where: { OR: [{ id: idOrNumber }, ...(num ? [{ number: num }] : [])] },
    include,
  });
  if (!s) throw notFound();
  if (!canSeeScrap(actor, s)) throw forbidden();
  return toScrapDTO(s);
}

export const ScrapFilters = PageQuery.extend({
  idNumber: z.string().trim().optional(),
  status: z.enum(["ACTIVE", "CANCELLED"]).optional(),
});

export async function listScrapPurchases(actor: Actor, filters: z.input<typeof ScrapFilters>) {
  assertCanAny(actor, ["scrap.view", "scrap.buy"]);
  const f = parseInput(ScrapFilters, filters);
  const rows = await db.scrapPurchase.findMany({
    where: {
      ...(!can(actor, "scrap.view") && { createdById: actor.userId }),
      ...(f.idNumber && { customerIdNumber: f.idNumber.toUpperCase() }),
      ...(f.status && { status: f.status }),
    },
    include,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    ...cursorArgs(f),
  });
  const page = paginate(rows, f.limit);
  return { data: page.data.map(toScrapDTO), nextCursor: page.nextCursor };
}

/** إلغاء سند شراء كسر: يُخرج وزنه من الرصيد، ويُرفض إن كان الكسر قد صُرِّف */
export async function cancelScrapPurchase(actor: Actor, id: string, reason?: string) {
  assertCan(actor, "scrap.cancel");
  const s = await getScrapPurchase(actor, id);
  if (s.status === "CANCELLED") throw new AppError("documentCancelled", 409);
  await db.$transaction(async (tx) => {
    const updated = await tx.scrapPurchase.updateMany({
      where: { id: s.id, status: "ACTIVE" },
      data: { status: "CANCELLED", cancelledAt: new Date(), cancelledById: actor.userId, cancelReason: reason || null },
    });
    if (updated.count !== 1) throw new AppError("documentCancelled", 409);
    await withdraw(
      tx,
      actor,
      s.warehouse.id,
      s.lines.map((l) => ({ karatId: l.karatId, karatName: l.karat, weight: l.netWeight, value: l.total })),
      { type: "CANCEL", purchaseId: s.id },
    );
    await reverseSource(tx, actor, ["SCRAP_PURCHASE"], s.id, {
      source: "SCRAP_CANCEL",
      description: `إلغاء ${s.scrapNo}`,
    });
    await audit(tx, actor, "scrap.cancel", "ScrapPurchase", s.id, {
      scrap: s.scrapNo,
      total: s.total,
      reason: reason ?? null,
    });
  });
  return getScrapPurchase(actor, s.id);
}

// ───── تصريف الكسر ─────

export const DisposeInput = z.object({
  warehouseId: z.string().min(1, "warehouseRequired"),
  /** إن حُدِّد مورد يُخصم الذهب الصافي من رصيده الذهبي */
  supplierId: z.string().optional(),
  note: z.string().trim().max(300).optional(),
  lines: z
    .array(z.object({ karatId: z.string().min(1, "karatRequired"), weight: z.coerce.number().positive() }))
    .min(1, "emptyLines")
    .max(20)
    .refine((ls) => new Set(ls.map((l) => l.karatId)).size === ls.length, { message: "duplicateKarat" }),
});

export async function disposeScrap(actor: Actor, input: z.input<typeof DisposeInput>) {
  assertCan(actor, "scrap.dispose");
  const data = parseInput(DisposeInput, input);
  const [karats, warehouse, supplier] = await Promise.all([
    db.karat.findMany({ where: { id: { in: data.lines.map((l) => l.karatId) } } }),
    db.warehouse.findUnique({ where: { id: data.warehouseId } }),
    data.supplierId ? db.supplier.findUnique({ where: { id: data.supplierId } }) : null,
  ]);
  if (!warehouse) throw new AppError("warehouseRequired", 422, { field: "warehouseId" });
  if (data.supplierId && !supplier) throw new AppError("supplierRequired", 422, { field: "supplierId" });
  const lines = data.lines.map((l, i) => {
    const karat = karats.find((k) => k.id === l.karatId);
    if (!karat) throw new AppError("karatRequired", 422, { field: `lines.${i}.karatId` });
    const weight = round3(l.weight);
    return { karatId: karat.id, karatName: karat.name, weight, pureWeight: pureWeight(weight, n(karat.purity)) };
  });
  const totalWeight = round3(lines.reduce((a, l) => a + l.weight, 0));
  const totalPure = round3(lines.reduce((a, l) => a + l.pureWeight, 0));

  const disposal = await db.$transaction(async (tx) => {
    const d = await tx.scrapDisposal.create({
      data: {
        warehouseId: warehouse.id,
        supplierId: supplier?.id,
        totalWeight,
        pureWeight: totalPure,
        note: data.note || null,
        createdById: actor.userId,
        lines: {
          createMany: {
            data: lines.map((l) => ({ karatId: l.karatId, weight: l.weight, pureWeight: l.pureWeight })),
          },
        },
      },
    });
    const cost = await withdraw(tx, actor, warehouse.id, lines, { type: "DISPOSAL", disposalId: d.id });
    // يُسقط من الذهب المستحق للمورد بمتوسط قيمته الدفترية، والفرق عن تكلفة الكسر ربح أو خسارة
    const pos = supplier ? await goldPosition(tx, supplier.id) : null;
    const bookValue = pos
      ? goldBookValue({ grams: totalPure, balanceGrams: pos.grams, balanceValue: pos.value, fallback: cost })
      : cost;
    await post(tx, actor, {
      source: "SCRAP_DISPOSAL",
      sourceId: d.id,
      reference: disposalNo(d.number),
      description: `تصريف كسر ${disposalNo(d.number)}${supplier ? ` - ${supplier.name}` : ""}`,
      branchId: warehouse.branchId,
      lines: scrapDisposalEntry({ cost, supplierId: supplier?.id, bookValue, pureWeight: totalPure }),
    });
    if (supplier) {
      await tx.supplierPayment.create({
        data: {
          kind: "SCRAP",
          supplierId: supplier.id,
          amount: bookValue,
          goldWeight: totalPure,
          disposalId: d.id,
          note: disposalNo(d.number),
          createdById: actor.userId,
        },
      });
    }
    await audit(tx, actor, "scrap.dispose", "ScrapDisposal", d.id, {
      disposal: disposalNo(d.number),
      supplier: supplier?.name ?? null,
      weight: totalWeight,
      pureWeight: totalPure,
      cost,
    });
    return d;
  });
  return getDisposal(actor, disposal.id);
}

const disposalInclude = {
  warehouse: { select: { id: true, code: true, name: true } },
  supplier: { select: { id: true, name: true } },
  createdBy: { select: { id: true, name: true } },
  lines: { include: { karat: { select: { name: true } } } },
} satisfies Prisma.ScrapDisposalInclude;

function toDisposalDTO(d: Prisma.ScrapDisposalGetPayload<{ include: typeof disposalInclude }>) {
  return {
    id: d.id,
    number: d.number,
    disposalNo: disposalNo(d.number),
    warehouse: d.warehouse,
    supplier: d.supplier,
    totalWeight: n(d.totalWeight),
    pureWeight: n(d.pureWeight),
    note: d.note,
    createdAt: d.createdAt,
    createdBy: d.createdBy,
    lines: d.lines.map((l) => ({ karat: l.karat.name, weight: n(l.weight), pureWeight: n(l.pureWeight) })),
  };
}

async function getDisposal(actor: Actor, id: string) {
  const d = await db.scrapDisposal.findUnique({ where: { id }, include: disposalInclude });
  if (!d) throw notFound();
  return toDisposalDTO(d);
}

export async function listDisposals(actor: Actor, limit = 50) {
  assertCanAny(actor, ["scrap.view", "scrap.dispose"]);
  const rows = await db.scrapDisposal.findMany({
    include: disposalInclude,
    orderBy: { createdAt: "desc" },
    take: limit,
  });
  return rows.map(toDisposalDTO);
}
