import { beforeAll, describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import type { Actor } from "@/server/auth";
import { AppError } from "@/server/errors";
import { netBalance } from "@/server/ledger";
import { createAccount, updateAccount } from "@/server/services/accounts";
import { createCustomer, customerStatement } from "@/server/services/customers";
import { createJournal, reverseJournal } from "@/server/services/journal";
import { createPurchase, createPurchaseReturn } from "@/server/services/purchases";
import {
  accountStatement,
  balanceSheet,
  cashFlowStatement,
  customersReport,
  incomeStatement,
  suppliersReport,
  trialBalance,
} from "@/server/services/reports";
import { cancelInvoice, createInvoice, createReturn } from "@/server/services/sales";
import { saveBank, saveCashBox } from "@/server/services/settings";
import { createSupplier, fixGold, getSupplier } from "@/server/services/suppliers";
import { cancelVoucher, createVoucher } from "@/server/services/vouchers";
import { adminActor, makeItem } from "./helpers";

let admin: Actor;
const run = Date.now();
const acc = async (systemKey: string) => (await db.account.findUniqueOrThrow({ where: { systemKey } })).id;
const byCode = async (code: string) => (await db.account.findUniqueOrThrow({ where: { code } })).id;
const code = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    if (e instanceof AppError) return e.code;
    throw e;
  }
  return "ok";
};

/** دفتر الأستاذ كله متوازن دائماً، مهما تراكمت التشغيلات */
async function expectLedgerBalanced() {
  const agg = await db.journalLine.aggregate({ _sum: { debit: true, credit: true } });
  expect(Number(agg._sum.debit)).toBeCloseTo(Number(agg._sum.credit), 2);
}

beforeAll(async () => {
  admin = await adminActor();
});

describe("دليل الحسابات", () => {
  it("حساب جديد يأخذ النوع والرمز التالي من أبيه، ولا يُرحَّل إلى حساب تجميعي", async () => {
    const expenses = await byCode("52");
    const a = await createAccount(admin, { parentId: expenses, name: `مصروف اختبار ${run}` });
    expect(a).toMatchObject({ type: "EXPENSE", level: 3, isGroup: false });
    expect(a.code).toMatch(/^52\d{2}$/);
    expect(await code(createAccount(admin, { parentId: a.id, name: "x" }))).toBe("parentNotGroup");
    expect(await code(updateAccount(admin, await acc("SALES"), { active: false }))).toBe("systemAccount");
    const group = await byCode("1101");
    expect(
      await code(
        createJournal(admin, {
          description: "x",
          lines: [
            { accountId: group, debit: 10 },
            { accountId: a.id, credit: 10 },
          ],
        }),
      ),
    ).toBe("accountNotPostable");
  });
});

describe("الصناديق والبنوك", () => {
  it("البنك يُنشأ له حساب فرعي تحت الحساب الرئيسي، والصندوق يرتبط بحساب أصل", async () => {
    const bank = await saveBank(admin, null, { code: `B${run}`, name: `بنك ${run}`, iban: "SA00" });
    const account = await db.account.findUniqueOrThrow({ where: { id: bank.accountId }, include: { parent: true } });
    expect(account.parent?.systemKey).toBe("BANK_GROUP");
    expect(account.code).toMatch(/^1102\d{2}$/);
    const cb = await saveCashBox(admin, null, {
      code: `C${run}`,
      name: `صندوق ${run}`,
      branchId: "br_main",
      accountId: await acc("CASH_MAIN"),
    });
    expect(cb.accountId).toBe(await acc("CASH_MAIN"));
    expect(
      await code(
        saveCashBox(admin, null, { code: `X${run}`, name: "x", branchId: "br_main", accountId: await acc("SALES") }),
      ),
    ).toBe("accountTypeMismatch");
  });
});

describe("المبيعات في دفتر الأستاذ", () => {
  let customerId: string;

  it("البيع الآجل يتطلب عميلاً ويحترم الحد الائتماني", async () => {
    const item = await makeItem();
    expect(await code(createInvoice(admin, { lines: [{ itemId: item.id }], paymentMethod: "CREDIT" }))).toBe(
      "creditNeedsCustomer",
    );
    const c = await createCustomer(admin, {
      name: `عميل آجل ${run}`,
      phone: `05${String(run).slice(-8)}`,
      creditLimit: 100,
    });
    customerId = c.id;
    expect(
      await code(createInvoice(admin, { lines: [{ itemId: item.id }], paymentMethod: "CREDIT", customerId })),
    ).toBe("creditLimitExceeded");
    await db.customer.update({ where: { id: customerId }, data: { creditLimit: 0 } });
  });

  it("البيع الآجل: ذمة العميل بالإجمالي، والمبيعات والضريبة والتكلفة", async () => {
    const item = await makeItem();
    const cogsBefore = await netBalance({ account: { systemKey: "COGS" } });
    const { invoice } = await createInvoice(admin, {
      lines: [{ itemId: item.id }],
      paymentMethod: "CREDIT",
      customerId,
    });
    const entry = await db.journalEntry.findFirstOrThrow({
      where: { source: "SALE", sourceId: invoice.id },
      include: { lines: true },
    });
    const line = (key: string) => entry.lines.find((l) => l.accountId === key);
    const receivable = line(await acc("RECEIVABLES"))!;
    expect(Number(receivable.debit)).toBe(invoice.total);
    expect(receivable.customerId).toBe(customerId);
    expect(Number(line(await acc("SALES"))!.credit)).toBe(invoice.subtotal);
    expect(Number(line(await acc("VAT_OUTPUT"))!.credit)).toBe(invoice.vatAmount);
    expect(await netBalance({ account: { systemKey: "COGS" } })).toBeCloseTo(cogsBefore + 1500, 2);
    expect(entry.branchId).toBe("br_main");

    const st = await customerStatement(admin, customerId);
    expect(st.closing).toBe(invoice.total);

    // سند قبض من العميل يخفض ذمته، وإلغاؤه يعيدها
    const v = await createVoucher(admin, {
      type: "RECEIPT",
      amount: 500,
      method: "CASH",
      customerId,
      description: "دفعة من الحساب",
    });
    expect(v.voucherNo).toMatch(/^RV-\d{6}$/);
    expect((await customerStatement(admin, customerId)).closing).toBeCloseTo(invoice.total - 500, 2);
    await cancelVoucher(admin, v.id, "خطأ");
    expect((await customerStatement(admin, customerId)).closing).toBe(invoice.total);
    expect(await code(cancelVoucher(admin, v.id))).toBe("documentCancelled");

    // المرتجع يعكس البيع والتكلفة ويخفض الذمة
    const ret = await createReturn(admin, invoice.id, [invoice.lines[0].id], "مقاس");
    expect(ret.returns).toHaveLength(1);
    expect((await customerStatement(admin, customerId)).closing).toBe(0);
    expect(await netBalance({ account: { systemKey: "COGS" } })).toBeCloseTo(cogsBefore, 2);

    const report = await customersReport(admin, { nonZero: false });
    const row = report.rows.find((r) => r.id === customerId)!;
    // مدين: البيع + عكس السند الملغى، ودائن: السند + المرتجع
    expect(row).toMatchObject({ balance: 0, debit: invoice.total + 500, credit: invoice.total + 500 });
    await expectLedgerBalanced();
  });

  it("إلغاء فاتورة البيع يعكس قيدها كاملاً", async () => {
    const item = await makeItem();
    const cashBefore = await netBalance({ cashBoxId: "cb_main" });
    const { invoice } = await createInvoice(admin, { lines: [{ itemId: item.id }] });
    expect(await netBalance({ cashBoxId: "cb_main" })).toBeCloseTo(cashBefore + invoice.total, 2);
    await cancelInvoice(admin, invoice.id, "إلغاء");
    expect(await netBalance({ cashBoxId: "cb_main" })).toBeCloseTo(cashBefore, 2);
    const entries = await db.journalEntry.findMany({ where: { sourceId: invoice.id } });
    expect(entries.map((e) => e.source).sort()).toEqual(["SALE", "SALE_CANCEL"]);
    expect(entries.find((e) => e.source === "SALE")!.reversedById).toBe(
      entries.find((e) => e.source === "SALE_CANCEL")!.id,
    );
  });
});

describe("المشتريات والذهب المستحق", () => {
  it("مرتجع جزئي يخفض المستحق نقداً وذهباً، والتثبيت يحول الذهب لذمة نقدية", async () => {
    const supplier = await createSupplier(admin, { name: `مورد مالية ${run}` });
    const [k21, ring] = await Promise.all([
      db.karat.findUniqueOrThrow({ where: { name: "21" } }),
      db.category.findUniqueOrThrow({ where: { name: "خاتم" } }),
    ]);
    const wh = await db.warehouse.findUniqueOrThrow({ where: { code: "MAIN" } });
    const line = {
      name: "خاتم",
      categoryId: ring.id,
      karatId: k21.id,
      grossWeight: 10,
      pricePerGram: 300,
      makingCost: 20,
    };
    const p = await createPurchase(admin, {
      supplierId: supplier.id,
      warehouseId: wh.id,
      settlement: "WEIGHT",
      lines: [line, line],
    });
    // لكل سطر: ذهب 3000 + مصنعية 200 = 3200، ضريبة 480، نقدي 680، ذهب 8.75 جم
    expect(p).toMatchObject({ total: 7360, cashDue: 1360, goldDue: 17.5 });
    expect((await getSupplier(admin, supplier.id)).balance).toEqual({ cash: 1360, gold: 17.5, goldValue: 6000 });

    const after = await createPurchaseReturn(admin, p.id, [p.lines[0].id], "عيب");
    expect(after.returns[0]).toMatchObject({ total: 3680, cashDue: 680, goldDue: 8.75 });
    expect((await getSupplier(admin, supplier.id)).balance).toEqual({ cash: 680, gold: 8.75, goldValue: 3000 });
    expect(await code(createPurchaseReturn(admin, p.id, [p.lines[0].id]))).toBe("alreadyReturned");
    expect(await db.item.findUniqueOrThrow({ where: { id: p.lines[0].itemId } })).toMatchObject({ status: "RETURNED" });

    // تثبيت 4 جم بسعر 360: القيمة الدفترية 4 × (3000 / 8.75) = 1371.43، المبلغ 1440، الفرق خسارة 68.57
    expect(await code(fixGold(admin, supplier.id, { grams: 9, rate: 360 }))).toBe("goldExceedsBalance");
    const diffBefore = await netBalance({ account: { systemKey: "GOLD_DIFF" } });
    await fixGold(admin, supplier.id, { grams: 4, rate: 360 });
    expect((await getSupplier(admin, supplier.id)).balance).toEqual({ cash: 2120, gold: 4.75, goldValue: 1628.57 });
    expect(await netBalance({ account: { systemKey: "GOLD_DIFF" } })).toBeCloseTo(diffBefore + 68.57, 2);

    const report = await suppliersReport(admin);
    expect(report.rows.find((r) => r.id === supplier.id)).toMatchObject({ balance: 2120, gold: 4.75 });
    await expectLedgerBalanced();
  });
});

describe("القيود اليدوية والقوائم المالية", () => {
  it("القيد غير المتوازن مرفوض، والقيد اليدوي يُعكس مرة واحدة", async () => {
    const cash = await acc("CASH_MAIN");
    const capital = await acc("CAPITAL");
    expect(
      await code(
        createJournal(admin, {
          description: "x",
          lines: [
            { accountId: cash, debit: 10 },
            { accountId: capital, credit: 9 },
          ],
        }),
      ),
    ).toBe("unbalancedEntry");
    const e = await createJournal(admin, {
      kind: "OPENING",
      description: "رأس المال",
      lines: [
        { accountId: cash, debit: 50000, cashBoxId: "cb_main" },
        { accountId: capital, credit: 50000 },
      ],
    });
    expect(e.lines.find((l) => l.debit === 50000)!.cashBox?.id).toBe("cb_main");
    const r = await reverseJournal(admin, e.id, "تجربة");
    expect(r.source).toBe("REVERSAL");
    expect(await code(reverseJournal(admin, e.id))).toBe("entryReversed");
  });

  it("ميزان المراجعة متوازن، والميزانية متوازنة، وصافي الربح يطابق قائمة الدخل", async () => {
    const tb = await trialBalance(admin, {});
    expect(tb.totals.movement.debit).toBeCloseTo(tb.totals.movement.credit, 2);
    expect(tb.totals.closing.debit).toBeCloseTo(tb.totals.closing.credit, 2);

    const bs = await balanceSheet(admin, {});
    expect(bs.balanced).toBe(true);
    const is = await incomeStatement(admin, {});
    expect(is.netIncome).toBeCloseTo(bs.profit, 2);
    expect(is.grossProfit).toBeCloseTo(is.totalRevenue - is.cogs, 2);

    // آخر النقدية في قائمة التدفقات = رصيد حسابات الصناديق والبنوك
    const cf = await cashFlowStatement(admin, {});
    const cashGroups = bs.assets.filter((a) => a.code === "1101" || a.code === "1102");
    expect(cf.closing).toBeCloseTo(
      cashGroups.reduce((s, a) => s + a.amount, 0),
      2,
    );

    // فترة تبدأ غداً: لا حركة، والرصيد الافتتاحي = الختامي الحالي
    const tomorrow = new Date(Date.now() + 86_400_000);
    const later = await trialBalance(admin, { from: tomorrow });
    expect(later.totals.movement).toEqual({ debit: 0, credit: 0 });
    const st = await accountStatement(admin, await acc("CASH_MAIN"), { from: tomorrow });
    expect(st.entries).toHaveLength(0);
  });
});
