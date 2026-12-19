import { describe, expect, it } from "vitest";
import { priceScrapLine, pricePurchaseLine, pureWeight, sumPurchase, supplierBalance } from "./purchases";

const base = {
  grossWeight: 10.5,
  stoneWeight: 0.5,
  purity: 0.875,
  pricePerGram: 300,
  makingCost: 20,
  stonesCost: 100,
  vatRate: 0.15,
};

describe("pricePurchaseLine", () => {
  it("cash settlement: everything is owed in money", () => {
    const l = pricePurchaseLine({ ...base, settlement: "CASH" });
    expect(l).toMatchObject({
      netWeight: 10,
      pureWeight: 8.75,
      goldValue: 3000,
      makingValue: 200,
      stonesValue: 100,
      subtotal: 3300,
      vat: 495,
      total: 3795,
      cost: 3300,
      cashDue: 3795,
      goldDue: 0,
    });
  });

  it("weight settlement: gold owed as pure grams, VAT on full value still paid in cash", () => {
    const l = pricePurchaseLine({ ...base, settlement: "WEIGHT" });
    expect(l.cashDue).toBe(795); // 200 مصنعية + 100 أحجار + 495 ضريبة
    expect(l.goldDue).toBe(8.75);
    expect(l.vat).toBe(495);
  });

  it("zero-rated (bullion) has no VAT", () => {
    const l = pricePurchaseLine({ ...base, vatRate: 0, settlement: "CASH" });
    expect(l.vat).toBe(0);
    expect(l.total).toBe(3300);
  });

  it("rejects negative input", () => {
    expect(() => pricePurchaseLine({ ...base, makingCost: -1, settlement: "CASH" })).toThrow(RangeError);
  });

  it("sums lines without floating drift", () => {
    const l = pricePurchaseLine({ ...base, grossWeight: 0.1, stoneWeight: 0, stonesCost: 0, settlement: "WEIGHT" });
    const s = sumPurchase([l, l, l]);
    expect(s.totalWeight).toBe(0.3);
    expect(s.goldDue).toBe(0.264); // 3 × 0.0875 مقرّبة لكل سطر = 0.088 × 3
    expect(s.subtotal).toBe(96); // 3 × (30 + 2)
  });
});

describe("priceScrapLine", () => {
  it("net weight × buy price, no VAT", () => {
    expect(priceScrapLine({ grossWeight: 12.34, stoneWeight: 0.34, purity: 0.75, pricePerGram: 200 })).toEqual({
      netWeight: 12,
      pureWeight: 9,
      total: 2400,
    });
  });

  it("rounds money to the halala", () => {
    expect(priceScrapLine({ grossWeight: 3.333, stoneWeight: 0, purity: 0.875, pricePerGram: 245.55 }).total).toBe(
      818.42,
    );
  });
});

describe("supplierBalance", () => {
  it("ignores cancelled invoices and subtracts payments", () => {
    const b = supplierBalance(
      [
        { status: "ACTIVE", cashDue: 795, goldDue: 8.75 },
        { status: "CANCELLED", cashDue: 1000, goldDue: 5 },
        { status: "ACTIVE", cashDue: 3795, goldDue: 0 },
      ],
      [
        { amount: 590, goldWeight: 0 },
        { amount: 0, goldWeight: 6.5 },
      ],
    );
    expect(b).toEqual({ cash: 4000, gold: 2.25 });
  });
});

it("pureWeight converts to 24k equivalent", () => {
  expect(pureWeight(10, 0.875)).toBe(8.75);
  expect(pureWeight(1, 0.9999)).toBe(1);
});
