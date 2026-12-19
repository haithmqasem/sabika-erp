/** حسابات تسعير الذهب. كل الأوزان بالجرام. */

export type PricingInput = {
  grossWeight: number; // الوزن القائم
  stoneWeight: number; // وزن الأحجار
  pricePerGram: number; // سعر جرام العيار اليوم
  makingCharge: number; // المصنعية لكل جرام
  stonesValue: number; // قيمة الأحجار
  vatRate?: number; // نسبة الضريبة، مثلاً 0.15
};

const round2 = (n: number) => Math.round(n * 100) / 100;

export function netGoldWeight(gross: number, stone: number) {
  return Math.max(0, gross - stone);
}

export function priceItem(i: PricingInput) {
  const net = netGoldWeight(i.grossWeight, i.stoneWeight);
  const goldValue = round2(net * i.pricePerGram);
  const making = round2(net * i.makingCharge);
  const subtotal = round2(goldValue + making + i.stonesValue);
  const vat = round2(subtotal * (i.vatRate ?? 0));
  return { netWeight: net, goldValue, making, stonesValue: i.stonesValue, subtotal, vat, total: round2(subtotal + vat) };
}

/** تحويل وزن من عيار لآخر حسب النقاء (مثلاً لحساب ما يعادله بعيار 24) */
export function convertWeight(weight: number, fromPurity: number, toPurity: number) {
  return (weight * fromPurity) / toPurity;
}

export const fmtMoney = (n: number | string) =>
  Number(n).toLocaleString("ar-SA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const fmtWeight = (n: number | string) =>
  Number(n).toLocaleString("ar-SA", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
