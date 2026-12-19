/**
 * حسابات المشتريات والذهب الكسر. دوال نقية بلا قاعدة بيانات.
 * "الذهب الصافي" = الوزن × النقاء، أي ما يعادله بعيار 24؛ وبه تُحسب أرصدة الموردين الذهبية.
 */
import { netGoldWeight, round2, roundTo } from "./pricing";

export type Settlement = "CASH" | "WEIGHT";

export const round3 = (n: number) => roundTo(n, 3);

/** الوزن الصافي من الذهب الخالص (عيار 24) */
export const pureWeight = (weight: number, purity: number) => round3(weight * purity);

export const purchaseNo = (n: number) => `PUR-${String(n).padStart(6, "0")}`;
export const scrapNo = (n: number) => `SCR-${String(n).padStart(6, "0")}`;
export const disposalNo = (n: number) => `SCD-${String(n).padStart(6, "0")}`;
export const paymentNo = (n: number) => `PAY-${String(n).padStart(6, "0")}`;

function assertNonNegative(values: number[]) {
  if (values.some((v) => v < 0 || !Number.isFinite(v))) throw new RangeError("negative or invalid value");
}

/**
 * تكلفة سطر شراء من المورد.
 * الضريبة على القيمة كاملة (ذهب + مصنعية + أحجار) حتى لو سُدِّد الذهب وزناً،
 * وفي هذه الحالة يُستبعد ثمن الذهب من المستحق النقدي ويُضاف وزنه الصافي للمستحق الذهبي.
 */
export function pricePurchaseLine(i: {
  grossWeight: number;
  stoneWeight: number;
  purity: number;
  pricePerGram: number;
  makingCost: number; // لكل جرام
  stonesCost: number;
  vatRate: number;
  settlement: Settlement;
}) {
  assertNonNegative([i.grossWeight, i.stoneWeight, i.pricePerGram, i.makingCost, i.stonesCost, i.vatRate]);
  const netWeight = round3(netGoldWeight(i.grossWeight, i.stoneWeight));
  const goldValue = round2(netWeight * i.pricePerGram);
  const makingValue = round2(netWeight * i.makingCost);
  const stonesValue = round2(i.stonesCost);
  const subtotal = round2(goldValue + makingValue + stonesValue);
  const vat = round2(subtotal * i.vatRate);
  const total = round2(subtotal + vat);
  const pure = pureWeight(netWeight, i.purity);
  const byWeight = i.settlement === "WEIGHT";
  return {
    netWeight,
    pureWeight: pure,
    goldValue,
    makingValue,
    stonesValue,
    subtotal,
    vat,
    total,
    /** تكلفة القطعة في المخزون: بدون الضريبة لأنها تُسترد */
    cost: subtotal,
    cashDue: byWeight ? round2(total - goldValue) : total,
    goldDue: byWeight ? pure : 0,
  };
}
export type PurchaseLine = ReturnType<typeof pricePurchaseLine>;

export function sumPurchase(lines: PurchaseLine[]) {
  const add = (k: keyof PurchaseLine, r: (n: number) => number) => r(lines.reduce((a, l) => a + l[k], 0));
  return {
    goldValue: add("goldValue", round2),
    makingValue: add("makingValue", round2),
    stonesValue: add("stonesValue", round2),
    subtotal: add("subtotal", round2),
    vat: add("vat", round2),
    total: add("total", round2),
    cashDue: add("cashDue", round2),
    goldDue: add("goldDue", round3),
    totalWeight: add("netWeight", round3),
  };
}

/** سطر شراء كسر من عميل: بلا ضريبة ولا مصنعية، الوزن الصافي × سعر الشراء */
export function priceScrapLine(i: { grossWeight: number; stoneWeight: number; purity: number; pricePerGram: number }) {
  assertNonNegative([i.grossWeight, i.stoneWeight, i.pricePerGram]);
  const netWeight = round3(netGoldWeight(i.grossWeight, i.stoneWeight));
  return { netWeight, pureWeight: pureWeight(netWeight, i.purity), total: round2(netWeight * i.pricePerGram) };
}

/**
 * رصيد المورد: موجب = مستحق له علينا، سالب = له رصيد مدفوع مقدماً.
 * الفواتير الملغاة لا تُحسب.
 */
export function supplierBalance(
  purchases: { status: string; cashDue: number; goldDue: number }[],
  payments: { amount: number; goldWeight: number }[],
) {
  const active = purchases.filter((p) => p.status === "ACTIVE");
  const cash = active.reduce((a, p) => a + p.cashDue, 0) - payments.reduce((a, p) => a + p.amount, 0);
  const gold = active.reduce((a, p) => a + p.goldDue, 0) - payments.reduce((a, p) => a + p.goldWeight, 0);
  return { cash: round2(cash), gold: round3(gold) };
}

export const purchaseReturnNo = (n: number) => `PRR-${String(n).padStart(6, "0")}`;

/**
 * إجماليات مرتجع مشتريات لأسطر مختارة: تعكس الفاتورة بنسبة الأسطر نفسها،
 * فيُخصم من المستحق النقدي والذهبي بالضبط ما أضافته هذه الأسطر.
 */
export function purchaseReturnTotals(
  lines: { goldValue: number; vatAmount: number; total: number; pureWeight: number }[],
  settlement: Settlement,
) {
  const sum = (f: (l: (typeof lines)[number]) => number) => lines.reduce((a, l) => a + f(l), 0);
  const total = round2(sum((l) => l.total));
  const vat = round2(sum((l) => l.vatAmount));
  const goldValue = settlement === "WEIGHT" ? round2(sum((l) => l.goldValue)) : 0;
  return {
    subtotal: round2(total - vat),
    vat,
    total,
    goldValue,
    cashDue: round2(total - goldValue),
    goldDue: settlement === "WEIGHT" ? round3(sum((l) => l.pureWeight)) : 0,
  };
}
