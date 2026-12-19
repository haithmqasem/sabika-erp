import type { Item, Category, Karat, Prisma } from "@prisma/client";
import type { ErrorCode } from "@/server/errors";
import { company } from "./company";
import { PricingError, priceItem, sumLines } from "./pricing";

export type SaleError = { error: ErrorCode; vars?: Record<string, string> };

/** طرق الدفع الفوري (النقدية تدخل صندوقاً أو بنكاً)؛ الآجل خاص بالبيع */
export const PAYMENT_METHODS = ["CASH", "CARD", "TRANSFER"] as const;
export type CashMethod = (typeof PAYMENT_METHODS)[number];

export const invoiceNo = (n: number) => `INV-${String(n).padStart(6, "0")}`;
export const returnNo = (n: number) => `RET-${String(n).padStart(6, "0")}`;

type ItemWithRefs = Item & { karat: Karat; category: Category };

/** الضريبة: الذهب الاستثماري بنسبة صفر، وغيره بالنسبة العامة */
export const vatRateFor = (category: Pick<Category, "zeroRated">) => (category.zeroRated ? 0 : company.vatRate);

/** تسعير قطعة للبيع بسعر اليوم؛ يُرجع خطأ بدل رمي استثناء ليُعرض للمستخدم */
export function quoteForSale(
  item: ItemWithRefs,
  pricePerGram: number | null | undefined,
  discount = 0,
): { ok: true; line: ReturnType<typeof priceItem> } | ({ ok: false } & SaleError) {
  if (item.status !== "IN_STOCK") return { ok: false, error: "notInStock", vars: { status: item.status } };
  if (!pricePerGram) return { ok: false, error: "noPrice", vars: { karat: item.karat.name } };
  try {
    const line = priceItem({
      grossWeight: Number(item.grossWeight),
      stoneWeight: Number(item.stoneWeight),
      makingCharge: Number(item.makingCharge),
      stonesValue: Number(item.stonesValue),
      pricePerGram,
      discount,
      vatRate: vatRateFor(item.category),
    });
    return { ok: true, line };
  } catch (e) {
    if (e instanceof PricingError) return { ok: false, error: "discountTooHigh" };
    throw e;
  }
}

/** يبني بيانات أسطر الفاتورة ومجاميعها جاهزة للحفظ */
export function buildInvoiceLines(
  entries: { item: ItemWithRefs; pricePerGram: number; line: ReturnType<typeof priceItem> }[],
) {
  const lines: Omit<Prisma.SalesInvoiceLineCreateManyInput, "invoiceId">[] = entries.map(
    ({ item, pricePerGram, line }) => ({
      itemId: item.id,
      barcode: item.barcode,
      description: item.name,
      karatName: item.karat.name,
      grossWeight: item.grossWeight,
      stoneWeight: item.stoneWeight,
      netWeight: line.netWeight,
      pricePerGram,
      goldValue: line.goldValue,
      makingValue: line.making,
      stonesValue: line.stonesValue,
      discount: line.discount,
      taxable: line.taxable,
      vatRate: line.vatRate,
      vatAmount: line.vat,
      total: line.total,
    }),
  );
  return { lines, totals: sumLines(entries.map((e) => e.line)) };
}
