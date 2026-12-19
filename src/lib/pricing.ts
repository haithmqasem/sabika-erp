/**
 * حسابات تسعير الذهب. دوال نقية بلا قاعدة بيانات، لتسهيل اختبارها.
 * كل الأوزان بالجرام وكل المبالغ بالريال.
 */

export type PricingInput = {
  grossWeight: number; // الوزن القائم
  stoneWeight: number; // وزن الأحجار
  pricePerGram: number; // سعر جرام العيار اليوم
  makingCharge: number; // المصنعية لكل جرام
  stonesValue: number; // قيمة الأحجار
  discount?: number; // خصم على المصنعية
  vatRate?: number; // نسبة الضريبة، مثلاً 0.15
};

/**
 * تقريب لأقرب خانة عشرية (النصف يُقرَّب للأعلى بعيداً عن الصفر).
 * الضرب في 100 مباشرة يخطئ في أنصاف مثل 581.925 لأن تمثيلها العشري الداخلي 581.92499…
 * لذلك نزيح الفاصلة نصياً ("581.925e2" = 58192.5 بالضبط) ثم نقرّب.
 */
export function roundTo(n: number, digits: number) {
  if (!Number.isFinite(n)) return n;
  const abs = Math.abs(n);
  const text = String(abs);
  const shifted = text.includes("e") ? abs * 10 ** digits : Number(`${text}e${digits}`);
  return Math.sign(n) * Number(`${Math.round(shifted)}e-${digits}`) || 0;
}

export const round2 = (n: number) => roundTo(n, 2);

export function netGoldWeight(gross: number, stone: number) {
  return Math.max(0, gross - stone);
}

export class PricingError extends Error {
  constructor(public code: "DISCOUNT_TOO_HIGH" | "NEGATIVE_VALUE") {
    super(code);
  }
}

export function priceItem(i: PricingInput) {
  const values = [i.grossWeight, i.stoneWeight, i.pricePerGram, i.makingCharge, i.stonesValue, i.discount ?? 0];
  if (values.some((v) => v < 0 || !Number.isFinite(v))) throw new PricingError("NEGATIVE_VALUE");

  const net = netGoldWeight(i.grossWeight, i.stoneWeight);
  const goldValue = round2(net * i.pricePerGram);
  const making = round2(net * i.makingCharge);
  // الخصم يكون على المصنعية فقط، ولا يُخصم من قيمة الذهب نفسه
  const discount = i.discount ?? 0;
  return {
    netWeight: net,
    ...finalizeLine({ goldValue, making, stonesValue: i.stonesValue, discount, vatRate: i.vatRate ?? 0 }),
  };
}

/**
 * الخطوة الأخيرة في التسعير: الخصم ثم الضريبة. مشتركة بين الخادم وشاشة البيع
 * حتى يطابق ما يراه البائع ما يُحفظ في الفاتورة بالهللة.
 */
export function finalizeLine(i: {
  goldValue: number;
  making: number;
  stonesValue: number;
  discount: number;
  vatRate: number;
}) {
  const discount = round2(i.discount);
  if (discount < 0) throw new PricingError("NEGATIVE_VALUE");
  if (discount > i.making) throw new PricingError("DISCOUNT_TOO_HIGH");
  const subtotal = round2(i.goldValue + i.making + i.stonesValue);
  const taxable = round2(subtotal - discount);
  const vat = round2(taxable * i.vatRate);
  return {
    goldValue: i.goldValue,
    making: i.making,
    stonesValue: round2(i.stonesValue),
    subtotal,
    discount,
    taxable,
    vatRate: i.vatRate,
    vat,
    total: round2(taxable + vat),
  };
}

export type PricedLine = ReturnType<typeof priceItem>;

/** مجاميع الفاتورة من أسطرها */
export function sumLines(lines: Pick<PricedLine, "subtotal" | "discount" | "vat" | "total">[]) {
  return lines.reduce(
    (a, l) => ({
      subtotal: round2(a.subtotal + l.subtotal),
      discount: round2(a.discount + l.discount),
      vat: round2(a.vat + l.vat),
      total: round2(a.total + l.total),
    }),
    { subtotal: 0, discount: 0, vat: 0, total: 0 },
  );
}

/** تحويل وزن من عيار لآخر حسب النقاء (مثلاً لحساب ما يعادله بعيار 24) */
export function convertWeight(weight: number, fromPurity: number, toPurity: number) {
  return (weight * fromPurity) / toPurity;
}
