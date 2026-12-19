import type { Account, AccountType, Prisma } from "@prisma/client";
import { z } from "zod";
import { agingFIFO, isDebitNature, rollup, splitCash, type Aging } from "@/lib/accounting";
import { db } from "@/lib/db";
import { round2 } from "@/lib/pricing";
import { round3 } from "@/lib/purchases";
import { assertCan, type Actor } from "../auth";
import { notFound } from "../errors";
import { parseInput } from "../validate";

const n = (d: { toString(): string } | null | undefined) => (d ? Number(d.toString()) : 0);

/** نهاية اليوم: تقرير "إلى 2026-12-31" يشمل حركات ذلك اليوم كله */
const endOfDay = (d: Date) => new Date(new Date(d).setUTCHours(23, 59, 59, 999));

export const Period = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce
    .date()
    .optional()
    .transform((d) => (d ? endOfDay(d) : undefined)),
  branchId: z.string().min(1).optional(),
});
export type PeriodT = z.input<typeof Period>;

type Sums = { debit: number; credit: number };
const zero = (): Sums => ({ debit: 0, credit: 0 });

/** مجاميع المدين والدائن لكل حساب ضمن شرط */
async function sumsByAccount(where: Prisma.JournalLineWhereInput) {
  const rows = await db.journalLine.groupBy({ by: ["accountId"], where, _sum: { debit: true, credit: true } });
  return new Map(rows.map((r) => [r.accountId, { debit: n(r._sum.debit), credit: n(r._sum.credit) }]));
}

/** الرصيد بطبيعة الحساب: الأصول والمصروفات مدينة، والباقي دائن */
const naturalOf = (type: AccountType, s: Sums) => round2(isDebitNature(type) ? s.debit - s.credit : s.credit - s.debit);

const accountRow = (a: Account) => ({
  id: a.id,
  code: a.code,
  name: a.name,
  nameEn: a.nameEn,
  type: a.type,
  level: a.level,
  isGroup: a.isGroup,
  parentId: a.parentId,
});

// ───── ميزان المراجعة ─────

/** ميزان المراجعة بالأرصدة: أول المدة، حركة الفترة، والختامي، مجمَّعاً على الشجرة */
export async function trialBalance(actor: Actor, period: PeriodT, opts: { includeZero?: boolean } = {}) {
  assertCan(actor, "reports.financial");
  const p = parseInput(Period, period);
  const branch = p.branchId ? { branchId: p.branchId } : {};
  const [accounts, before, during] = await Promise.all([
    db.account.findMany({ orderBy: { code: "asc" } }),
    p.from ? sumsByAccount({ ...branch, date: { lt: p.from } }) : new Map<string, Sums>(),
    sumsByAccount({ ...branch, date: { gte: p.from, lte: p.to } }),
  ]);
  const own = new Map(
    accounts.map((a) => {
      const o = before.get(a.id) ?? zero();
      const m = during.get(a.id) ?? zero();
      return [a.id, { od: o.debit, oc: o.credit, md: m.debit, mc: m.credit }];
    }),
  );
  const all = rollup(accounts, own, () => ({ od: 0, oc: 0, md: 0, mc: 0 }));
  // الرصيد يُعرض صافياً في جهة واحدة، والحركة إجمالية في الجهتين
  const side = (net: number) => ({ debit: net > 0 ? round2(net) : 0, credit: net < 0 ? round2(-net) : 0 });
  const rows = accounts.map((a) => {
    const v = all.get(a.id)!;
    return {
      ...accountRow(a),
      opening: side(v.od - v.oc),
      movement: { debit: round2(v.md), credit: round2(v.mc) },
      closing: side(v.od + v.md - v.oc - v.mc),
    };
  });
  const roots = rows.filter((r) => r.parentId === null);
  const total = (k: "opening" | "movement" | "closing") => ({
    debit: round2(roots.reduce((s, r) => s + r[k].debit, 0)),
    credit: round2(roots.reduce((s, r) => s + r[k].credit, 0)),
  });
  return {
    period: p,
    rows: opts.includeZero
      ? rows
      : rows.filter((r) => r.opening.debit || r.opening.credit || r.movement.debit || r.movement.credit),
    totals: { opening: total("opening"), movement: total("movement"), closing: total("closing") },
  };
}

// ───── كشف حساب ─────

async function descendants(rootId: string) {
  const accounts = await db.account.findMany({ select: { id: true, parentId: true } });
  const ids = new Set([rootId]);
  let grew = true;
  while (grew) {
    grew = false;
    for (const a of accounts)
      if (a.parentId && ids.has(a.parentId) && !ids.has(a.id)) {
        ids.add(a.id);
        grew = true;
      }
  }
  return [...ids];
}

export async function accountStatement(actor: Actor, accountId: string, period: PeriodT) {
  assertCan(actor, "reports.financial");
  const p = parseInput(Period, period);
  const account = await db.account.findUnique({ where: { id: accountId } });
  if (!account) throw notFound();
  const ids = await descendants(account.id);
  const where = { accountId: { in: ids }, ...(p.branchId && { branchId: p.branchId }) };
  const [before, lines] = await Promise.all([
    p.from
      ? db.journalLine.aggregate({ where: { ...where, date: { lt: p.from } }, _sum: { debit: true, credit: true } })
      : null,
    db.journalLine.findMany({
      where: { ...where, date: { gte: p.from, lte: p.to } },
      include: {
        entry: { select: { id: true, number: true, source: true, sourceId: true, reference: true, description: true } },
        account: { select: { code: true, name: true, nameEn: true } },
        customer: { select: { name: true } },
        supplier: { select: { name: true } },
      },
      orderBy: [{ date: "asc" }, { entry: { number: "asc" } }],
      take: 5000,
    }),
  ]);
  const opening = before ? naturalOf(account.type, { debit: n(before._sum.debit), credit: n(before._sum.credit) }) : 0;
  let balance = opening;
  const sign = isDebitNature(account.type) ? 1 : -1;
  const entries = lines.map((l) => {
    balance = round2(balance + sign * (n(l.debit) - n(l.credit)));
    return {
      id: l.id,
      entryId: l.entry.id,
      number: l.entry.number,
      date: l.date,
      source: l.entry.source,
      sourceId: l.entry.sourceId,
      ref: l.entry.reference,
      description: l.description ?? l.entry.description,
      account: l.account,
      party: l.customer?.name ?? l.supplier?.name ?? null,
      debit: n(l.debit),
      credit: n(l.credit),
      balance,
    };
  });
  return {
    account: accountRow(account),
    opening,
    entries,
    totals: {
      debit: round2(entries.reduce((a, e) => a + e.debit, 0)),
      credit: round2(entries.reduce((a, e) => a + e.credit, 0)),
    },
    closing: balance,
  };
}

// ───── القوائم المالية ─────

/** أرصدة شجرة نوع معيّن بطبيعته، مجمّعة، مع إسقاط الصفري */
async function typeTree(types: AccountType[], where: Prisma.JournalLineWhereInput) {
  const [accounts, sums] = await Promise.all([
    db.account.findMany({ where: { type: { in: types } }, orderBy: { code: "asc" } }),
    sumsByAccount(where),
  ]);
  const own = new Map(accounts.map((a) => [a.id, { v: naturalOf(a.type, sums.get(a.id) ?? zero()) }]));
  const all = rollup(accounts, own, () => ({ v: 0 }));
  return accounts
    .map((a) => ({ ...accountRow(a), systemKey: a.systemKey, amount: all.get(a.id)!.v }))
    .filter((r) => r.amount !== 0);
}

const rootTotal = (rows: { parentId: string | null; amount: number }[]) =>
  round2(rows.filter((r) => r.parentId === null).reduce((a, r) => a + r.amount, 0));

/** قائمة الدخل: الإيرادات − تكلفة المبيعات = مجمل الربح، − المصروفات = صافي الربح */
export async function incomeStatement(actor: Actor, period: PeriodT) {
  assertCan(actor, "reports.financial");
  const p = parseInput(Period, period);
  const where = { date: { gte: p.from, lte: p.to }, ...(p.branchId && { branchId: p.branchId }) };
  const [revenue, expenses] = await Promise.all([typeTree(["REVENUE"], where), typeTree(["EXPENSE"], where)]);
  const totalRevenue = rootTotal(revenue);
  const cogs = expenses.find((r) => r.systemKey === "COGS")?.amount ?? 0;
  const totalExpenses = rootTotal(expenses);
  return {
    period: p,
    revenue,
    expenses,
    totalRevenue,
    cogs,
    grossProfit: round2(totalRevenue - cogs),
    operatingExpenses: round2(totalExpenses - cogs),
    totalExpenses,
    netIncome: round2(totalRevenue - totalExpenses),
  };
}

/**
 * الميزانية العمومية في تاريخ: الأصول = الخصوم + حقوق الملكية.
 * الإيرادات والمصروفات غير المقفلة تظهر ضمن حقوق الملكية كصافي ربح (خسارة) متراكم.
 */
export async function balanceSheet(actor: Actor, opts: { asOf?: Date | string; branchId?: string }) {
  assertCan(actor, "reports.financial");
  const p = parseInput(Period, { to: opts.asOf, branchId: opts.branchId });
  const where = { date: { lte: p.to }, ...(p.branchId && { branchId: p.branchId }) };
  const [assets, liabilities, equity, pl] = await Promise.all([
    typeTree(["ASSET"], where),
    typeTree(["LIABILITY"], where),
    typeTree(["EQUITY"], where),
    db.journalLine.groupBy({
      by: ["accountId"],
      where: { ...where, account: { type: { in: ["REVENUE", "EXPENSE"] } } },
      _sum: { debit: true, credit: true },
    }),
  ]);
  const profit = round2(pl.reduce((a, r) => a + n(r._sum.credit) - n(r._sum.debit), 0));
  const totalAssets = rootTotal(assets);
  const totalLiabilities = rootTotal(liabilities);
  const totalEquity = round2(rootTotal(equity) + profit);
  return {
    asOf: p.to ?? new Date(),
    assets,
    liabilities,
    equity,
    profit,
    totalAssets,
    totalLiabilities,
    totalEquity,
    totalLiabilitiesAndEquity: round2(totalLiabilities + totalEquity),
    balanced: round2(totalAssets - totalLiabilities - totalEquity) === 0,
  };
}

/** حسابات النقدية: كل ما تحت مجموعتي الصناديق والبنوك */
async function cashAccountIds() {
  const groups = await db.account.findMany({ where: { systemKey: { in: ["CASH_GROUP", "BANK_GROUP"] } } });
  return new Set((await Promise.all(groups.map((g) => descendants(g.id)))).flat());
}

/**
 * قائمة التدفقات النقدية بالطريقة المباشرة: كل قيد يمس النقدية يُوزَّع صافيه
 * على حساباته المقابلة، ثم يُجمع حسب تصنيف الحساب (تشغيلي، استثماري، تمويلي).
 */
export async function cashFlowStatement(actor: Actor, period: PeriodT) {
  assertCan(actor, "reports.financial");
  const p = parseInput(Period, period);
  const cashIds = await cashAccountIds();
  const branch = p.branchId ? { branchId: p.branchId } : {};
  const [accounts, openingAgg, lines] = await Promise.all([
    db.account.findMany(),
    p.from
      ? db.journalLine.aggregate({
          where: { ...branch, accountId: { in: [...cashIds] }, date: { lt: p.from } },
          _sum: { debit: true, credit: true },
        })
      : null,
    db.journalLine.findMany({
      where: {
        ...branch,
        date: { gte: p.from, lte: p.to },
        entry: { lines: { some: { accountId: { in: [...cashIds] } } } },
      },
      select: { entryId: true, accountId: true, debit: true, credit: true },
    }),
  ]);
  const byEntry = new Map<string, typeof lines>();
  for (const l of lines) byEntry.set(l.entryId, [...(byEntry.get(l.entryId) ?? []), l]);
  const split = splitCash(
    [...byEntry.values()].map((ls) => ({
      cash: round2(ls.filter((l) => cashIds.has(l.accountId)).reduce((a, l) => a + n(l.debit) - n(l.credit), 0)),
      counter: ls
        .filter((l) => !cashIds.has(l.accountId))
        .map((l) => ({ key: l.accountId, amount: n(l.credit) - n(l.debit) })),
    })),
  );
  const byId = new Map(accounts.map((a) => [a.id, a]));
  const sections = (["OPERATING", "INVESTING", "FINANCING"] as const).map((category) => {
    const items = [...split.entries()]
      .filter(([k, v]) => v !== 0 && (byId.get(k)?.cashFlow ?? "OPERATING") === category)
      .map(([k, v]) => ({ account: byId.get(k) ? accountRow(byId.get(k)!) : null, amount: v }))
      .sort((a, b) => (a.account?.code ?? "").localeCompare(b.account?.code ?? ""));
    return { category, items, total: round2(items.reduce((a, i) => a + i.amount, 0)) };
  });
  const opening = openingAgg ? round2(n(openingAgg._sum.debit) - n(openingAgg._sum.credit)) : 0;
  const netChange = round2(sections.reduce((a, s) => a + s.total, 0));
  return { period: p, opening, sections, netChange, closing: round2(opening + netChange) };
}

/** إقرار ضريبة القيمة المضافة: المخرجات من المبيعات والمدخلات من المشتريات */
export async function vatReport(actor: Actor, period: PeriodT) {
  assertCan(actor, "reports.vat");
  const p = parseInput(Period, period);
  const date = { gte: p.from, lte: p.to };
  const [sales, salesReturns, purchases, purchaseReturns, gl] = await Promise.all([
    db.salesInvoice.aggregate({
      where: { status: "ACTIVE", createdAt: date },
      _sum: { subtotal: true, discount: true, vatAmount: true },
    }),
    db.salesReturn.aggregate({ where: { createdAt: date }, _sum: { taxable: true, vatAmount: true } }),
    db.purchaseInvoice.aggregate({
      where: { status: "ACTIVE", createdAt: date },
      _sum: { subtotal: true, vatAmount: true },
    }),
    db.purchaseReturn.aggregate({ where: { createdAt: date }, _sum: { subtotal: true, vatAmount: true } }),
    sumsByAccount({ date, account: { systemKey: { in: ["VAT_OUTPUT", "VAT_INPUT"] } } }),
  ]);
  const keys = await db.account.findMany({ where: { systemKey: { in: ["VAT_OUTPUT", "VAT_INPUT"] } } });
  const glOf = (k: string) => gl.get(keys.find((a) => a.systemKey === k)!.id) ?? zero();
  const output = {
    taxable: round2(n(sales._sum.subtotal) - n(sales._sum.discount)),
    vat: n(sales._sum.vatAmount),
    returnsTaxable: n(salesReturns._sum.taxable),
    returnsVat: n(salesReturns._sum.vatAmount),
  };
  const input = {
    taxable: n(purchases._sum.subtotal),
    vat: n(purchases._sum.vatAmount),
    returnsTaxable: n(purchaseReturns._sum.subtotal),
    returnsVat: n(purchaseReturns._sum.vatAmount),
  };
  const netOutput = round2(output.vat - output.returnsVat);
  const netInput = round2(input.vat - input.returnsVat);
  return {
    period: p,
    output,
    input,
    netOutput,
    netInput,
    payable: round2(netOutput - netInput),
    ledger: {
      output: round2(glOf("VAT_OUTPUT").credit - glOf("VAT_OUTPUT").debit),
      input: round2(glOf("VAT_INPUT").debit - glOf("VAT_INPUT").credit),
    },
  };
}

// ───── تقارير العملاء والموردين ─────

export const PartyReportInput = z.object({
  asOf: z.coerce
    .date()
    .optional()
    .transform((d) => (d ? endOfDay(d) : undefined)),
  nonZero: z.coerce.boolean().default(true),
});

type Move = { partyId: string; date: Date; debit: number; credit: number };

function agingRows<T extends { id: string }>(
  parties: T[],
  moves: Move[],
  asOf: Date,
  side: "debit" | "credit",
): (T & { debit: number; credit: number; lastMove: Date | null; aging: Aging })[] {
  const byParty = new Map<string, Move[]>();
  for (const m of moves) byParty.set(m.partyId, [...(byParty.get(m.partyId) ?? []), m]);
  return parties.map((p) => {
    const ms = byParty.get(p.id) ?? [];
    return {
      ...p,
      debit: round2(ms.reduce((a, m) => a + m.debit, 0)),
      credit: round2(ms.reduce((a, m) => a + m.credit, 0)),
      lastMove: ms.length ? ms.reduce((a, m) => (m.date > a ? m.date : a), ms[0].date) : null,
      aging: agingFIFO(ms, asOf, side),
    };
  });
}

const sumAging = (rows: { aging: Aging }[]) =>
  Object.fromEntries(
    (["d0_30", "d31_60", "d61_90", "d91_120", "over120", "total"] as const).map((k) => [
      k,
      round2(rows.reduce((a, r) => a + r.aging[k], 0)),
    ]),
  ) as Aging;

/** أرصدة العملاء الختامية وأعمار ذممهم في تاريخ */
export async function customersReport(actor: Actor, input: z.input<typeof PartyReportInput> = {}) {
  assertCan(actor, "reports.customers");
  const f = parseInput(PartyReportInput, input);
  const asOf = f.asOf ?? new Date();
  const [customers, lines] = await Promise.all([
    db.customer.findMany({
      orderBy: { code: "asc" },
      select: { id: true, code: true, name: true, phone: true, creditLimit: true },
    }),
    db.journalLine.findMany({
      where: { customerId: { not: null }, account: { systemKey: "RECEIVABLES" }, date: { lte: asOf } },
      select: { customerId: true, date: true, debit: true, credit: true },
    }),
  ]);
  const rows = agingRows(
    customers.map((c) => ({ ...c, creditLimit: n(c.creditLimit) })),
    lines.map((l) => ({ partyId: l.customerId!, date: l.date, debit: n(l.debit), credit: n(l.credit) })),
    asOf,
    "debit",
  ).map((r) => ({ ...r, balance: round2(r.debit - r.credit) }));
  const shown = f.nonZero ? rows.filter((r) => r.balance !== 0) : rows;
  return {
    asOf,
    rows: shown,
    totals: {
      debit: round2(shown.reduce((a, r) => a + r.debit, 0)),
      credit: round2(shown.reduce((a, r) => a + r.credit, 0)),
      balance: round2(shown.reduce((a, r) => a + r.balance, 0)),
      aging: sumAging(shown),
    },
  };
}

/** أرصدة الموردين الختامية (نقداً وذهباً) وأعمار الذمم النقدية في تاريخ */
export async function suppliersReport(actor: Actor, input: z.input<typeof PartyReportInput> = {}) {
  assertCan(actor, "reports.suppliers");
  const f = parseInput(PartyReportInput, input);
  const asOf = f.asOf ?? new Date();
  const [suppliers, lines] = await Promise.all([
    db.supplier.findMany({ orderBy: { code: "asc" }, select: { id: true, code: true, name: true, phone: true } }),
    db.journalLine.findMany({
      where: {
        supplierId: { not: null },
        account: { systemKey: { in: ["PAYABLES", "GOLD_PAYABLE"] } },
        date: { lte: asOf },
      },
      select: {
        supplierId: true,
        date: true,
        debit: true,
        credit: true,
        weight: true,
        account: { select: { systemKey: true } },
      },
    }),
  ]);
  const cash = lines.filter((l) => l.account.systemKey === "PAYABLES");
  const gold = lines.filter((l) => l.account.systemKey === "GOLD_PAYABLE");
  const goldOf = (id: string) => {
    const g = gold.filter((l) => l.supplierId === id);
    return {
      gold: round3(-g.reduce((a, l) => a + n(l.weight), 0)),
      goldValue: round2(g.reduce((a, l) => a + n(l.credit) - n(l.debit), 0)),
    };
  };
  const rows = agingRows(
    suppliers,
    cash.map((l) => ({ partyId: l.supplierId!, date: l.date, debit: n(l.debit), credit: n(l.credit) })),
    asOf,
    "credit",
  ).map((r) => ({ ...r, balance: round2(r.credit - r.debit), ...goldOf(r.id) }));
  const shown = f.nonZero ? rows.filter((r) => r.balance !== 0 || r.gold !== 0) : rows;
  return {
    asOf,
    rows: shown,
    totals: {
      debit: round2(shown.reduce((a, r) => a + r.debit, 0)),
      credit: round2(shown.reduce((a, r) => a + r.credit, 0)),
      balance: round2(shown.reduce((a, r) => a + r.balance, 0)),
      gold: round3(shown.reduce((a, r) => a + r.gold, 0)),
      goldValue: round2(shown.reduce((a, r) => a + r.goldValue, 0)),
      aging: sumAging(shown),
    },
  };
}

type ReportQuery = Record<string, string | undefined>;

/** التقارير المتاحة عبر REST بالاسم: /api/v1/reports/{name} */
export const API_REPORTS: Record<string, (actor: Actor, q: ReportQuery) => Promise<unknown>> = {
  "trial-balance": (actor, q) => trialBalance(actor, q),
  "income-statement": (actor, q) => incomeStatement(actor, q),
  "balance-sheet": (actor, q) => balanceSheet(actor, { asOf: q.asOf, branchId: q.branchId }),
  "cash-flow": (actor, q) => cashFlowStatement(actor, q),
  vat: (actor, q) => vatReport(actor, q),
  "account-statement": (actor, q) => accountStatement(actor, q.accountId ?? "", q),
  "customers-aging": (actor, q) => customersReport(actor, { asOf: q.asOf, nonZero: q.nonZero !== "false" }),
  "suppliers-aging": (actor, q) => suppliersReport(actor, { asOf: q.asOf, nonZero: q.nonZero !== "false" }),
};
