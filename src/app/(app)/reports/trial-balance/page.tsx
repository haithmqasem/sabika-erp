import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { requirePage } from "@/server/auth";
import { trialBalance } from "@/server/services/reports";
import { branchOptions } from "@/server/services/settings";
import { Filters, ReportHeader } from "../Filters";
import { accName, clean, exportHref, money, periodLabel, type SP } from "../shared";

export const dynamic = "force-dynamic";

export default async function TrialBalancePage({ searchParams }: { searchParams: Promise<SP> }) {
  const actor = await requirePage("reports.financial");
  const { t, locale } = await getI18n();
  const sp = clean(await searchParams);
  const [tb, branches] = await Promise.all([trialBalance(actor, sp), branchOptions()]);
  const pair = (v: { debit: number; credit: number }) => (
    <>
      <td className="num" dir="ltr">
        {money(v.debit, locale)}
      </td>
      <td className="num" dir="ltr">
        {money(v.credit, locale)}
      </td>
    </>
  );
  return (
    <div className="space-y-4">
      <ReportHeader title={t.reportsUi.trialBalance} subtitle={periodLabel(sp, locale, t.finance)} />
      <Filters
        t={t}
        values={sp}
        branches={branches.map((b) => ({ id: b.id, label: b.name }))}
        exportHref={exportHref("trial-balance", sp)}
      />
      <div className="card overflow-x-auto">
        <table className="table" data-testid="trial-balance">
          <thead>
            <tr>
              <th rowSpan={2}>{t.reportsUi.code}</th>
              <th rowSpan={2}>{t.finance.account}</th>
              <th colSpan={2} className="text-center">
                {t.finance.opening}
              </th>
              <th colSpan={2} className="text-center">
                {t.finance.movement}
              </th>
              <th colSpan={2} className="text-center">
                {t.finance.closing}
              </th>
            </tr>
            <tr>
              {[0, 1, 2].map((i) => [
                <th key={`d${i}`} className="num">
                  {t.finance.debit}
                </th>,
                <th key={`c${i}`} className="num">
                  {t.finance.credit}
                </th>,
              ])}
            </tr>
          </thead>
          <tbody>
            {tb.rows.map((r) => (
              <tr key={r.id} className={r.isGroup ? "bg-stone-50 font-semibold" : ""}>
                <td className="font-mono">{r.code}</td>
                <td style={{ paddingInlineStart: `${(r.level - 1) * 1.25 + 0.75}rem` }}>
                  {r.isGroup ? (
                    accName(r, locale)
                  ) : (
                    <Link
                      href={`/reports/account-statement?${new URLSearchParams({ ...sp, accountId: r.id } as Record<string, string>)}`}
                      className="text-gold-700 hover:underline"
                    >
                      {accName(r, locale)}
                    </Link>
                  )}
                </td>
                {pair(r.opening)}
                {pair(r.movement)}
                {pair(r.closing)}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={2}>{t.finance.total}</td>
              {pair(tb.totals.opening)}
              {pair(tb.totals.movement)}
              {pair(tb.totals.closing)}
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
