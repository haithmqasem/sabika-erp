import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { fmtDate, fmtMoney, fmtWeight } from "@/lib/format";
import { requirePage } from "@/server/auth";
import { suppliersReport } from "@/server/services/reports";
import { AgingCells, AgingHead } from "../Aging";
import { Filters, ReportHeader } from "../Filters";
import { clean, exportHref, type SP } from "../shared";

export const dynamic = "force-dynamic";

export default async function SuppliersReportPage({ searchParams }: { searchParams: Promise<SP> }) {
  const actor = await requirePage("reports.suppliers");
  const { t, locale } = await getI18n();
  const sp = clean(await searchParams);
  const rep = await suppliersReport(actor, { asOf: sp.asOf, nonZero: sp.all !== "1" });
  const m = (n: number) => fmtMoney(n, locale);
  return (
    <div className="space-y-4">
      <ReportHeader
        title={t.reportsUi.suppliers}
        subtitle={`${t.finance.asOf} ${fmtDate(rep.asOf, locale).split(",")[0]}`}
      />
      <Filters t={t} values={sp} period={false} asOf showZero exportHref={exportHref("suppliers", sp)} />
      <p className="text-xs text-stone-500">{t.suppliers.balanceHint}</p>
      <div className="card overflow-x-auto">
        <table className="table" data-testid="suppliers-report">
          <thead>
            <tr>
              <th>{t.customers.code}</th>
              <th>{t.common.name}</th>
              <th className="num">{t.suppliers.cashBalance}</th>
              <AgingHead t={t} />
              <th className="num">{t.suppliers.goldBalance}</th>
              <th className="num">{t.reportsUi.goldValue}</th>
              <th>{t.reportsUi.lastMove}</th>
            </tr>
          </thead>
          <tbody>
            {rep.rows.map((r) => (
              <tr key={r.id}>
                <td className="font-mono">{r.code}</td>
                <td>
                  <Link href={`/suppliers/${r.id}`} className="text-gold-700 hover:underline">
                    {r.name}
                  </Link>
                </td>
                <td className="num font-semibold" dir="ltr">
                  {m(r.balance)}
                </td>
                <AgingCells a={r.aging} locale={locale} />
                <td className="num" dir="ltr">
                  {fmtWeight(r.gold, locale)}
                </td>
                <td className="num" dir="ltr">
                  {m(r.goldValue)}
                </td>
                <td className="text-xs whitespace-nowrap">
                  {r.lastMove ? fmtDate(r.lastMove, locale).split(",")[0] : ""}
                </td>
              </tr>
            ))}
            {rep.rows.length === 0 && (
              <tr>
                <td colSpan={11} className="py-8 text-center text-stone-400">
                  {t.common.noResults}
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={2}>{t.finance.total}</td>
              <td className="num" dir="ltr">
                {m(rep.totals.balance)}
              </td>
              <AgingCells a={rep.totals.aging} locale={locale} />
              <td className="num" dir="ltr">
                {fmtWeight(rep.totals.gold, locale)}
              </td>
              <td className="num" dir="ltr">
                {m(rep.totals.goldValue)}
              </td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
