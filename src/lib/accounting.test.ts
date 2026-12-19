import { describe, expect, it } from "vitest";
import {
  agingFIFO,
  checkBalanced,
  classifyCashFlow,
  natural,
  normalizeLines,
  rollup,
  splitCash,
  UnbalancedEntryError,
} from "./accounting";

const d = (iso: string) => new Date(`${iso}T12:00:00Z`);

describe("checkBalanced", () => {
  it("accepts a balanced entry and rejects an unbalanced or empty one", () => {
    expect(
      checkBalanced([
        { debit: 115, credit: 0 },
        { debit: 0, credit: 100 },
        { debit: 0, credit: 15 },
      ]),
    ).toEqual({
      debit: 115,
      credit: 115,
    });
    expect(() =>
      checkBalanced([
        { debit: 100, credit: 0 },
        { debit: 0, credit: 99.99 },
      ]),
    ).toThrow(UnbalancedEntryError);
    expect(() => checkBalanced([])).toThrow(UnbalancedEntryError);
  });

  it("rejects a line with both sides or a negative amount", () => {
    expect(() => checkBalanced([{ debit: 1, credit: 1 }])).toThrow(RangeError);
    expect(() =>
      checkBalanced([
        { debit: -5, credit: 0 },
        { debit: 0, credit: -5 },
      ]),
    ).toThrow(RangeError);
  });

  it("tolerates float noise by comparing at the halala", () => {
    expect(() =>
      checkBalanced([
        { debit: 0.1 + 0.2, credit: 0 },
        { debit: 0, credit: 0.3 },
      ]),
    ).not.toThrow();
  });
});

it("normalizeLines drops zero lines and flips negatives to the other side", () => {
  expect(
    normalizeLines([
      { debit: 0, credit: 0 },
      { debit: -12.5, credit: 0 },
      { debit: 10, credit: 0 },
    ]),
  ).toEqual([
    { debit: 0, credit: 12.5 },
    { debit: 10, credit: 0 },
  ]);
});

it("natural balance follows the account type", () => {
  expect(natural("ASSET", 100, 30)).toBe(70);
  expect(natural("LIABILITY", 100, 30)).toBe(-70);
  expect(natural("REVENUE", 0, 500)).toBe(500);
  expect(natural("EXPENSE", 80, 0)).toBe(80);
});

describe("agingFIFO", () => {
  const asOf = d("2026-12-31");

  it("applies payments to the oldest invoices first", () => {
    const a = agingFIFO(
      [
        { date: d("2026-08-01"), debit: 1000, credit: 0 }, // 152 يوماً
        { date: d("2026-11-15"), debit: 500, credit: 0 }, // 46 يوماً
        { date: d("2026-12-20"), debit: 300, credit: 0 }, // 11 يوماً
        { date: d("2026-12-25"), debit: 0, credit: 1200 }, // تسدد الأولى كاملة و200 من الثانية
      ],
      asOf,
      "debit",
    );
    expect(a).toEqual({ d0_30: 300, d31_60: 300, d61_90: 0, d91_120: 0, over120: 0, total: 600 });
  });

  it("works for suppliers (invoices on the credit side) and reports advances as negative", () => {
    const a = agingFIFO(
      [
        { date: d("2026-12-01"), debit: 0, credit: 400 },
        { date: d("2026-12-10"), debit: 650, credit: 0 },
      ],
      asOf,
      "credit",
    );
    expect(a.total).toBe(-250);
    expect(a.d0_30).toBe(0);
  });

  it("puts boundaries in the right bucket", () => {
    const a = agingFIFO(
      [
        { date: d("2026-12-01"), debit: 1, credit: 0 }, // 30
        { date: d("2026-11-30"), debit: 2, credit: 0 }, // 31
        { date: d("2026-09-02"), debit: 4, credit: 0 }, // 120
        { date: d("2026-09-01"), debit: 8, credit: 0 }, // 121
      ],
      asOf,
      "debit",
    );
    expect(a).toMatchObject({ d0_30: 1, d31_60: 2, d91_120: 4, over120: 8, total: 15 });
  });
});

it("rollup sums children into every ancestor", () => {
  const accounts = [
    { id: "1", parentId: null, code: "1" },
    { id: "11", parentId: "1", code: "11" },
    { id: "1101", parentId: "11", code: "1101" },
    { id: "1102", parentId: "11", code: "1102" },
  ];
  const own = new Map([
    ["1101", { debit: 100, credit: 20 }],
    ["1102", { debit: 50.05, credit: 0 }],
  ]);
  const r = rollup(accounts, own, () => ({ debit: 0, credit: 0 }));
  expect(r.get("1")).toEqual({ debit: 150.05, credit: 20 });
  expect(r.get("11")).toEqual({ debit: 150.05, credit: 20 });
  expect(r.get("1101")).toEqual({ debit: 100, credit: 20 });
});

it("classifyCashFlow splits mixed entries by counter-account category", () => {
  const r = classifyCashFlow([
    { cash: 1150, counter: [{ category: "OPERATING", amount: 1150 }] }, // بيع نقدي
    { cash: -5000, counter: [{ category: "INVESTING", amount: 5000 }] }, // شراء أثاث
    { cash: 100000, counter: [{ category: "FINANCING", amount: 100000 }] }, // رأس مال
    {
      cash: -300,
      counter: [
        { category: "OPERATING", amount: 200 },
        { category: "INVESTING", amount: 100 },
      ],
    },
    { cash: 0, counter: [{ category: "OPERATING", amount: 1 }] },
  ]);
  expect(r).toEqual({ OPERATING: 950, INVESTING: -5100, FINANCING: 100000 });
});

describe("splitCash", () => {
  it("يوزع صافي النقدية على الحسابات المقابلة بالنسبة ويحفظ المجموع", () => {
    const m = splitCash([
      {
        cash: 115,
        counter: [
          { key: "sales", amount: 100 },
          { key: "vat", amount: 15 },
        ],
      },
      { cash: -100, counter: [{ key: "rent", amount: -100 }] },
      { cash: 10, counter: [] },
    ]);
    expect(m.get("sales")).toBe(100);
    expect(m.get("vat")).toBe(15);
    expect(m.get("rent")).toBe(-100);
    expect(m.get("")).toBe(10);
  });
});
