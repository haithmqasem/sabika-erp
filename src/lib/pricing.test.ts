import { describe, expect, it } from "vitest";
import { convertWeight, finalizeLine, PricingError, priceItem, sumLines } from "./pricing";

const ring = { grossWeight: 5.25, stoneWeight: 0.25, pricePerGram: 367.95, makingCharge: 35, stonesValue: 150 };

describe("priceItem", () => {
  it("يحسب سعر قطعة بأحجار بدون ضريبة", () => {
    const p = priceItem(ring);
    expect(p.netWeight).toBe(5);
    expect(p.goldValue).toBe(1839.75);
    expect(p.making).toBe(175);
    expect(p.subtotal).toBe(2164.75);
    expect(p.total).toBe(2164.75);
  });

  it("يطبق الخصم على المصنعية ثم ضريبة 15%", () => {
    const p = priceItem({ ...ring, discount: 75, vatRate: 0.15 });
    expect(p.taxable).toBe(2089.75);
    expect(p.vat).toBe(313.46);
    expect(p.total).toBe(2403.21);
  });

  it("يرفض خصماً أكبر من المصنعية", () => {
    expect(() => priceItem({ ...ring, discount: 175.01 })).toThrow(PricingError);
  });

  it("يرفض القيم السالبة", () => {
    expect(() => priceItem({ ...ring, grossWeight: -1 })).toThrow(PricingError);
  });

  it("يقرّب لأقرب هللة بدون أخطاء الفاصلة العائمة", () => {
    const p = priceItem({ grossWeight: 1.005, stoneWeight: 0, pricePerGram: 1, makingCharge: 0, stonesValue: 0 });
    expect(p.goldValue).toBe(1.01);
  });
});

describe("finalizeLine", () => {
  it("يطابق نتيجة priceItem بالهللة", () => {
    const full = priceItem({ ...ring, discount: 20, vatRate: 0.15 });
    const fin = finalizeLine({
      goldValue: full.goldValue,
      making: full.making,
      stonesValue: 150,
      discount: 20,
      vatRate: 0.15,
    });
    expect(fin.total).toBe(full.total);
  });

  it("الذهب الاستثماري بنسبة صفر لا ضريبة عليه", () => {
    const fin = finalizeLine({ goldValue: 4205, making: 50, stonesValue: 0, discount: 0, vatRate: 0 });
    expect(fin.vat).toBe(0);
    expect(fin.total).toBe(4255);
  });
});

describe("sumLines", () => {
  it("يجمع أسطر الفاتورة", () => {
    const a = priceItem({ ...ring, vatRate: 0.15 });
    const b = priceItem({ ...ring, discount: 10, vatRate: 0.15 });
    const s = sumLines([a, b]);
    expect(s.subtotal).toBe(4329.5);
    expect(s.discount).toBe(10);
    expect(s.total).toBe(Math.round((a.total + b.total) * 100) / 100);
  });
});

describe("convertWeight", () => {
  it("يحوّل 24 جرام عيار 21 إلى ما يعادلها بعيار 24", () => {
    expect(convertWeight(24, 0.875, 1)).toBe(21);
  });
});
