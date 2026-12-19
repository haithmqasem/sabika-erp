import Link from "next/link";
import { DocFooter, DocHeader, periodText, Signatures, SummaryCards } from "@/components/report/Document";
import { PrintButton } from "@/components/PrintButton";
import { dictionaries, fill } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { fmtMoney } from "@/lib/format";
import { round2 } from "@/lib/pricing";
import { requirePage } from "@/server/auth";
import { getCompany } from "@/server/services/company";
import { trialBalance } from "@/server/services/reports";
import { branchOptions } from "@/server/services/settings";
import { Filters, ReportHeader } from "../Filters";
import { accName, clean, exportHref, money, type SP } from "../shared";

export const dynamic = "force-dynamic";

type Pair = { debit: number; credit: number };

export default async function TrialBalancePage({ searchParams }: { searchParams: Promise<SP> }) {
  const actor = await requirePage("reports.financial");
  const { t, locale } = await getI18n();
  const sp = clean(await searchParams);
  const [tb, branches, company] = await Promise.all([
    trialBalance(actor, sp, { includeZero: sp.all === "1" }),
    branchOptions(),
    getCompany(),
  ]);
  const r = t.reportsUi;
  const f = t.finance;
  // المستوى: رقم = حتى هذا المستوى، "leaf" = الحسابات الفرعية فقط
  const level = sp.level ?? "";
  const rows = tb.rows.filter((row) => (level === "leaf" ? !row.isGroup : level ? row.level <= Number(level) : true));
  const maxLevel = Math.max(1, ...tb.rows.map((x) => x.level));
  const diff = round2(tb.totals.closing.debit - tb.totals.closing.credit);
  const cells = (v: Pair) => (
    <>
      <td className="num" dir="ltr">
        {money(v.debit, locale) || "—"}
      </td>
      <td className="num" dir="ltr">
        {money(v.credit, locale) || "—"}
      </td>
    </>
  );
  const totals = (v: Pair) => (
    <>
      <td className="num" dir="ltr">
        {fmtMoney(v.debit, locale)}
      </td>
      <td className="num" dir="ltr">
        {fmtMoney(v.credit, locale)}
      </td>
    </>
  );

  return (
    <div className="space-y-4">
      <div className="no-print space-y-4">
        <ReportHeader title={r.trialBalance} />
        <Filters
          t={t}
          values={sp}
          branches={branches.map((b) => ({ id: b.id, label: b.name }))}
          showZero
          exportHref={exportHref("trial-balance", sp)}
        >
          <div>
            <label className="label">{r.levels}</label>
            <select className="input" name="level" defaultValue={level}>
              <option value="">{r.allLevels}</option>
              {Array.from({ length: maxLevel }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>
                  {fill(r.levelN, { n })}
                </option>
              ))}
              <option value="leaf">{r.postableOnly}</option>
            </select>
          </div>
        </Filters>
      </div>

      <article className="sheet space-y-5" data-testid="trial-balance-doc">
        <DocHeader
          t={t}
          locale={locale}
          company={company}
          titleAr={dictionaries.ar.reportsUi.trialBalance}
          titleEn={dictionaries.en.reportsUi.trialBalance}
          period={periodText(t, locale, sp.from, sp.to)}
          meta={[
            { label: r.currency, value: r.currencyName },
            { label: f.branch, value: branches.find((b) => b.id === sp.branchId)?.name ?? f.allBranches },
          ]}
          printedBy={actor.name}
        />
        <div className="overflow-x-auto">
          <table className="doc-table" data-testid="trial-balance">
            <thead>
              <tr>
                <th rowSpan={2}>{r.serial}</th>
                <th rowSpan={2}>{r.accountNo}</th>
                <th rowSpan={2} className="w-1/4">
                  {r.accountName}
                </th>
                <th colSpan={2}>{r.openingBalance}</th>
                <th colSpan={2}>{f.movement}</th>
                <th colSpan={2}>{r.closingBalance}</th>
              </tr>
              <tr>{[0, 1, 2].map((i) => [<th key={`d${i}`}>{f.debit}</th>, <th key={`c${i}`}>{f.credit}</th>])}</tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr key={row.id} className={row.isGroup ? "font-semibold" : ""}>
                  <td className="text-center text-stone-500">{i + 1}</td>
                  <td className="font-mono">
                    <Link
                      href={`/reports/account-statement?${new URLSearchParams({ ...sp, accountId: row.id } as Record<string, string>)}`}
                      className="text-gold-700 hover:underline"
                    >
                      {row.code}
                    </Link>
                  </td>
                  <td style={{ paddingInlineStart: `${(row.level - 1) * 1.1 + 0.5}rem` }}>{accName(row, locale)}</td>
                  {cells(row.opening)}
                  {cells(row.movement)}
                  {cells(row.closing)}
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-stone-400">
                    {f.noEntries}
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3}>{f.total}</td>
                {totals(tb.totals.opening)}
                {totals(tb.totals.movement)}
                {totals(tb.totals.closing)}
              </tr>
            </tfoot>
          </table>
        </div>
        <SummaryCards
          items={[
            { label: r.totalDebit, value: fmtMoney(tb.totals.movement.debit, locale), hint: f.movement },
            { label: r.totalCredit, value: fmtMoney(tb.totals.movement.credit, locale), hint: f.movement },
            { label: f.account, value: fill(r.accountsCount, { n: rows.length }) },
            {
              label: diff === 0 ? r.balancedYes : fill(r.balancedNo, { diff: fmtMoney(Math.abs(diff), locale) }),
              value: fmtMoney(tb.totals.closing.debit, locale),
              hint: r.closingBalance,
              highlight: true,
            },
          ]}
        />
        <Signatures t={t} locale={locale} />
        <DocFooter company={company} locale={locale} />
        <div className="no-print flex justify-end">
          <PrintButton />
        </div>
      </article>
    </div>
  );
}
