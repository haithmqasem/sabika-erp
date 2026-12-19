import "server-only";
import type { Dict, Locale } from "@/i18n";
import { AGING_BUCKETS } from "@/lib/accounting";
import type { Actor } from "./auth";
import type { Cell } from "./excel";
import {
  accountStatement,
  balanceSheet,
  cashFlowStatement,
  customersReport,
  incomeStatement,
  suppliersReport,
  trialBalance,
  vatReport,
} from "./services/reports";

type Sheet = { title: string; header: string[]; rows: Cell[][] };
type Q = Record<string, string | undefined>;

const nm = (a: { name: string; nameEn?: string | null }, l: Locale) => (l === "en" && a.nameEn) || a.name;

/** يحوّل كل تقرير إلى ورقة إكسل بنفس أرقامه المعروضة */
export const REPORT_EXPORTS: Record<string, (actor: Actor, q: Q, t: Dict, l: Locale) => Promise<Sheet>> = {
  "trial-balance": async (actor, q, t, l) => {
    const tb = await trialBalance(actor, q);
    const f = t.finance;
    return {
      title: t.reportsUi.trialBalance,
      header: [
        t.reportsUi.code,
        f.account,
        `${f.opening} ${f.debit}`,
        `${f.opening} ${f.credit}`,
        `${f.movement} ${f.debit}`,
        `${f.movement} ${f.credit}`,
        `${f.closing} ${f.debit}`,
        `${f.closing} ${f.credit}`,
      ],
      rows: [
        ...tb.rows.map((r) => [
          r.code,
          nm(r, l),
          r.opening.debit,
          r.opening.credit,
          r.movement.debit,
          r.movement.credit,
          r.closing.debit,
          r.closing.credit,
        ]),
        [
          "",
          f.total,
          tb.totals.opening.debit,
          tb.totals.opening.credit,
          tb.totals.movement.debit,
          tb.totals.movement.credit,
          tb.totals.closing.debit,
          tb.totals.closing.credit,
        ],
      ],
    };
  },
  "account-statement": async (actor, q, t, l) => {
    const st = await accountStatement(actor, q.accountId ?? "", q);
    return {
      title: `${st.account.code} ${nm(st.account, l)}`,
      header: [
        t.common.date,
        t.journalUi.number,
        t.journalUi.source,
        t.finance.reference,
        t.finance.description,
        t.reportsUi.party,
        t.finance.debit,
        t.finance.credit,
        t.finance.balance,
      ],
      rows: [
        ["", "", "", "", t.finance.opening, "", null, null, st.opening],
        ...st.entries.map((e) => [
          e.date,
          e.number,
          t.finance.sources[e.source],
          e.ref,
          e.description,
          e.party,
          e.debit,
          e.credit,
          e.balance,
        ]),
        ["", "", "", "", t.finance.closing, "", st.totals.debit, st.totals.credit, st.closing],
      ],
    };
  },
  income: async (actor, q, t, l) => {
    const is = await incomeStatement(actor, q);
    const r = t.reportsUi;
    return {
      title: r.income,
      header: [r.code, t.finance.account, t.finance.total],
      rows: [
        ["", r.revenue, null],
        ...is.revenue.map((a) => [a.code, nm(a, l), a.amount]),
        ["", r.totalRevenue, is.totalRevenue],
        ["", r.cogs, -is.cogs],
        ["", r.grossProfit, is.grossProfit],
        ["", r.expenses, null],
        ...is.expenses.filter((a) => a.systemKey !== "COGS").map((a) => [a.code, nm(a, l), a.amount]),
        ["", r.operatingExpenses, is.operatingExpenses],
        ["", r.netIncome, is.netIncome],
      ],
    };
  },
  "balance-sheet": async (actor, q, t, l) => {
    const bs = await balanceSheet(actor, { asOf: q.asOf, branchId: q.branchId });
    const r = t.reportsUi;
    const sec = (title: string, rows: typeof bs.assets, total: string, v: number): Cell[][] => [
      ["", title, null],
      ...rows.map((a) => [a.code, nm(a, l), a.amount]),
      ["", total, v],
    ];
    return {
      title: r.balanceSheet,
      header: [r.code, t.finance.account, t.finance.total],
      rows: [
        ...sec(r.assets, bs.assets, r.totalAssets, bs.totalAssets),
        ...sec(r.liabilities, bs.liabilities, r.totalLiabilities, bs.totalLiabilities),
        ...sec(r.equity, bs.equity, r.currentProfit, bs.profit),
        ["", r.totalEquity, bs.totalEquity],
        ["", r.totalLE, bs.totalLiabilitiesAndEquity],
      ],
    };
  },
  "cash-flow": async (actor, q, t, l) => {
    const cf = await cashFlowStatement(actor, q);
    const r = t.reportsUi;
    return {
      title: r.cashFlow,
      header: [r.code, t.finance.account, t.finance.total],
      rows: [
        ["", r.cashOpening, cf.opening],
        ...cf.sections.flatMap((s): Cell[][] => [
          ["", r.sections[s.category], null],
          ...s.items.map((i) => [i.account?.code ?? "", i.account ? nm(i.account, l) : r.unclassified, i.amount]),
          ["", t.finance.total, s.total],
        ]),
        ["", r.netChange, cf.netChange],
        ["", r.cashClosing, cf.closing],
      ],
    };
  },
  vat: async (actor, q, t) => {
    const v = await vatReport(actor, q);
    const r = t.reportsUi;
    return {
      title: r.vat,
      header: ["", r.taxable, r.vatAmount],
      rows: [
        [`${r.vatOutput} - ${r.invoices}`, v.output.taxable, v.output.vat],
        [`${r.vatOutput} - ${r.returns}`, -v.output.returnsTaxable, -v.output.returnsVat],
        [`${r.vatInput} - ${r.invoices}`, v.input.taxable, v.input.vat],
        [`${r.vatInput} - ${r.returns}`, -v.input.returnsTaxable, -v.input.returnsVat],
        [r.payable, null, v.payable],
      ],
    };
  },
  customers: async (actor, q, t) => {
    const rep = await customersReport(actor, { asOf: q.asOf, nonZero: q.all !== "1" });
    const r = t.reportsUi;
    return {
      title: r.customers,
      header: [
        t.customers.code,
        t.common.name,
        t.customers.phone,
        r.totalDebit,
        r.totalCredit,
        t.finance.closing,
        ...AGING_BUCKETS.map((b) => r.aging[b]),
        r.lastMove,
      ],
      rows: rep.rows.map((c) => [
        c.code,
        c.name,
        c.phone,
        c.debit,
        c.credit,
        c.balance,
        ...AGING_BUCKETS.map((b) => c.aging[b]),
        c.lastMove,
      ]),
    };
  },
  suppliers: async (actor, q, t) => {
    const rep = await suppliersReport(actor, { asOf: q.asOf, nonZero: q.all !== "1" });
    const r = t.reportsUi;
    return {
      title: r.suppliers,
      header: [
        t.customers.code,
        t.common.name,
        t.suppliers.cashBalance,
        ...AGING_BUCKETS.map((b) => r.aging[b]),
        t.suppliers.goldBalance,
        r.goldValue,
        r.lastMove,
      ],
      rows: rep.rows.map((s) => [
        s.code,
        s.name,
        s.balance,
        ...AGING_BUCKETS.map((b) => s.aging[b]),
        s.gold,
        s.goldValue,
        s.lastMove,
      ]),
    };
  },
};
