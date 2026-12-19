import { describe, expect, it } from "vitest";
import { checkBalanced, normalizeLines } from "./accounting";
import {
  averageCost,
  flip,
  goldBookValue,
  goldFixEntry,
  purchaseEntry,
  saleEntry,
  saleReturnEntry,
  scrapDisposalEntry,
  scrapPurchaseEntry,
  type PostLine,
} from "./postings";

const balanced = (lines: PostLine[]) => {
  const n = normalizeLines(lines.map((l) => ({ ...l, debit: l.debit ?? 0, credit: l.credit ?? 0 })));
  expect(() => checkBalanced(n)).not.toThrow();
  return n;
};
const cash = { account: "CASH_MAIN" as const, cashBoxId: "cb" };

describe("قواعد الترحيل", () => {
  it("البيع: مبيعات بالإجمالي، خصم مدين، ضريبة، وتكلفة", () => {
    const n = balanced(saleEntry({ money: cash, subtotal: 1000, discount: 50, vat: 142.5, total: 1092.5, cost: 700 }));
    expect(n.find((l) => l.account === "CASH_MAIN")?.debit).toBe(1092.5);
    expect(n.find((l) => l.account === "COGS")?.debit).toBe(700);
  });

  it("البيع بلا خصم ولا تكلفة يحذف الأسطر الصفرية", () => {
    const n = balanced(saleEntry({ money: cash, subtotal: 100, discount: 0, vat: 15, total: 115, cost: 0 }));
    expect(n).toHaveLength(3);
  });

  it("مرتجع البيع متوازن ويعيد التكلفة للمخزون", () => {
    const n = balanced(saleReturnEntry({ money: cash, taxable: 950, vat: 142.5, total: 1092.5, cost: 700 }));
    expect(n.find((l) => l.account === "INVENTORY")?.debit).toBe(700);
  });

  it("الشراء وزناً يقسم المستحق بين نقدي وذهبي", () => {
    const lines = purchaseEntry({
      supplierId: "s",
      subtotal: 10000,
      vat: 1500,
      cashDue: 3500,
      goldValue: 8000,
      goldDue: 30,
    });
    balanced(lines);
    balanced(flip(lines));
    expect(flip(lines).find((l) => l.account === "GOLD_PAYABLE")).toMatchObject({ debit: 8000, weight: 30 });
  });

  it("شراء الكسر", () => {
    balanced(scrapPurchaseEntry({ money: cash, total: 2300 }));
  });

  it("تصريف الكسر للمورد يُثبت فرق الذهب ربحاً أو خسارة", () => {
    const gain = balanced(scrapDisposalEntry({ cost: 900, supplierId: "s", bookValue: 1000 }));
    expect(gain.find((l) => l.account === "GOLD_DIFF")?.credit).toBe(100);
    const loss = balanced(scrapDisposalEntry({ cost: 1100, supplierId: "s", bookValue: 1000 }));
    expect(loss.find((l) => l.account === "GOLD_DIFF")?.debit).toBe(100);
    const zeroCost = balanced(scrapDisposalEntry({ cost: 0, supplierId: "s", bookValue: 0, pureWeight: 5 }));
    expect(zeroCost).toEqual([expect.objectContaining({ account: "GOLD_PAYABLE", weight: 5 })]);
    const melt = balanced(scrapDisposalEntry({ cost: 500 }));
    expect(melt.map((l) => l.account)).toEqual(["REFINERY", "SCRAP_INVENTORY"]);
  });

  it("التثبيت ينقل الذهب المستحق إلى ذمم نقدية", () => {
    const n = balanced(goldFixEntry({ supplierId: "s", grams: 10, bookValue: 2000, fixedAmount: 2100 }));
    expect(n.find((l) => l.account === "PAYABLES")?.credit).toBe(2100);
    expect(n.find((l) => l.account === "GOLD_DIFF")?.debit).toBe(100);
  });

  it("القيمة الدفترية ومتوسط التكلفة نسبياً", () => {
    expect(goldBookValue({ grams: 5, balanceGrams: 10, balanceValue: 2000, fallback: 999 })).toBe(1000);
    expect(goldBookValue({ grams: 15, balanceGrams: 10, balanceValue: 2000, fallback: 999 })).toBe(2000);
    expect(goldBookValue({ grams: 5, balanceGrams: 0, balanceValue: 0, fallback: 999 })).toBe(999);
    expect(averageCost({ weight: 3, stockWeight: 9, stockValue: 1000 })).toBe(333.33);
    expect(averageCost({ weight: 9, stockWeight: 9, stockValue: 1000 })).toBe(1000);
    expect(averageCost({ weight: 1, stockWeight: 0, stockValue: 0 })).toBe(0);
  });
});
