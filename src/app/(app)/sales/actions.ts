"use server";

import { Prisma, type PaymentMethod } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { latestPrices } from "@/lib/prices";
import { round2 } from "@/lib/pricing";
import { buildInvoiceLines, invoiceNo, PAYMENT_METHODS, returnNo, quoteForSale, type SaleError } from "@/lib/sales";
import { requireSession } from "@/lib/session";

const SELLERS = ["SALES", "ACCOUNTANT"] as const;

export type CartLine = {
  itemId: string;
  barcode: string;
  name: string;
  karat: string;
  netWeight: number;
  pricePerGram: number;
  goldValue: number;
  making: number;
  stonesValue: number;
  vatRate: number;
};

/** البحث عن قطعة بالباركود لإضافتها للسلة */
export async function lookupItem(barcode: string): Promise<({ ok: true } & CartLine) | ({ ok: false } & SaleError)> {
  await requireSession([...SELLERS]);
  const item = await db.item.findUnique({
    where: { barcode: barcode.trim().toUpperCase() },
    include: { karat: true, category: true },
  });
  if (!item) return { ok: false, error: "notFound" };
  const price = (await latestPrices()).find((p) => p.karatId === item.karatId)?.pricePerGram;
  const q = quoteForSale(item, price);
  if (!q.ok) return q;
  return {
    ok: true,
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
  };
}

const InvoiceInput = z.object({
  lines: z.array(z.object({ itemId: z.string().min(1), discount: z.number().min(0) })).min(1),
  customerName: z.string().trim().max(120).optional(),
  customerPhone: z.string().trim().max(20).optional(),
  paymentMethod: z.enum(PAYMENT_METHODS as [PaymentMethod, ...PaymentMethod[]]),
  notes: z.string().trim().max(500).optional(),
});

class SaleAbort extends Error {
  constructor(public detail: SaleError) {
    super(detail.error);
  }
}

/** إنشاء فاتورة بيع. الأسعار تُحسب من جديد على الخادم ولا يُعتمد على ما يرسله المتصفح. */
export async function createInvoice(input: z.input<typeof InvoiceInput>): Promise<SaleError | undefined> {
  const s = await requireSession([...SELLERS]);
  const parsed = InvoiceInput.safeParse(input);
  if (!parsed.success) return { error: "emptyCart" };
  const data = parsed.data;
  const ids = data.lines.map((l) => l.itemId);
  if (new Set(ids).size !== ids.length) return { error: "alreadyInCart" };

  const prices = new Map((await latestPrices()).map((p) => [p.karatId, p.pricePerGram]));

  let invoiceId: string;
  try {
    invoiceId = await db.$transaction(async (tx) => {
      const items = await tx.item.findMany({ where: { id: { in: ids } }, include: { karat: true, category: true } });
      if (items.length !== ids.length) throw new SaleAbort({ error: "notFound" });
      const byId = new Map(items.map((i) => [i.id, i]));

      const entries = data.lines.map(({ itemId, discount }) => {
        const item = byId.get(itemId)!;
        const q = quoteForSale(item, prices.get(item.karatId), round2(discount));
        if (!q.ok) throw new SaleAbort(q);
        return { item, pricePerGram: prices.get(item.karatId)!, line: q.line };
      });
      const { lines, totals } = buildInvoiceLines(entries);

      // حجز القطع: لا يُحدَّث إلا ما زال في المخزن، فلو باعها بائع آخر في نفس اللحظة يفشل العدد
      const sold = await tx.item.updateMany({
        where: { id: { in: ids }, status: "IN_STOCK" },
        data: { status: "SOLD" },
      });
      if (sold.count !== ids.length) throw new SaleAbort({ error: "soldMeanwhile" });

      const phone = data.customerPhone || undefined;
      const customer = phone
        ? await tx.customer.upsert({
            where: { phone },
            update: data.customerName ? { name: data.customerName } : {},
            create: { phone, name: data.customerName || phone },
          })
        : null;

      const invoice = await tx.salesInvoice.create({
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
          createdById: s.userId,
          lines: { createMany: { data: lines } },
        },
      });
      await tx.stockMovement.createMany({
        data: items.map((i) => ({
          type: "SALE" as const,
          itemId: i.id,
          fromWarehouseId: i.warehouseId,
          note: invoiceNo(invoice.number),
          createdById: s.userId,
        })),
      });
      return invoice.id;
    });
  } catch (e) {
    if (e instanceof SaleAbort) return e.detail;
    throw e;
  }
  revalidatePath("/", "layout");
  redirect(`/sales/${invoiceId}?new=1`);
}

/** مرتجع مبيعات لأسطر محددة من فاتورة */
export async function createReturn(
  invoiceId: string,
  _: SaleError | undefined,
  form: FormData,
): Promise<SaleError | undefined> {
  const s = await requireSession([...SELLERS]);
  const lineIds = form.getAll("lineId").map(String);
  const reason = String(form.get("reason") ?? "").trim() || null;
  if (lineIds.length === 0) return { error: "nothingSelected" };

  try {
    await db.$transaction(async (tx) => {
      const lines = await tx.salesInvoiceLine.findMany({
        where: { id: { in: lineIds }, invoiceId },
        include: { returnLine: true, item: true },
      });
      if (lines.length !== lineIds.length || lines.some((l) => l.returnLine)) {
        throw new SaleAbort({ error: "alreadyReturned" });
      }
      const sum = (f: "taxable" | "vatAmount" | "total") => round2(lines.reduce((a, l) => a + Number(l[f]), 0));
      const ret = await tx.salesReturn.create({
        data: {
          invoiceId,
          reason,
          taxable: sum("taxable"),
          vatAmount: sum("vatAmount"),
          total: sum("total"),
          createdById: s.userId,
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
      await tx.item.updateMany({ where: { id: { in: lines.map((l) => l.itemId) } }, data: { status: "IN_STOCK" } });
      await tx.stockMovement.createMany({
        data: lines.map((l) => ({
          type: "RETURN" as const,
          itemId: l.itemId,
          toWarehouseId: l.item.warehouseId,
          note: returnNo(ret.number),
          createdById: s.userId,
        })),
      });
    });
  } catch (e) {
    if (e instanceof SaleAbort) return e.detail;
    // قيد التفرد على سطر المرتجع يمنع إرجاع نفس القطعة مرتين في طلبين متزامنين
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { error: "alreadyReturned" };
    throw e;
  }
  revalidatePath("/", "layout");
}
