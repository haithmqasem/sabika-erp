import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { fmtDate, fmtMoney } from "@/lib/format";
import { requirePage } from "@/server/auth";
import { customersReport } from "@/server/services/reports";
import { AgingCells, AgingHead } from "../Aging";
import { Filters, ReportHeader } from "../Filters";
import { clean, exportHref, money, type SP } from "../shared";

export const dynamic = "force-dynamic";

export default async function CustomersReportPage({ searchParams }: { searchParams: Promise<SP> }) {
  const actor = await requirePage("reports.customers");
  const { t, locale } = await getI18n();
  const sp = clean(await searchParams);
  const rep = await customersReport(actor, { asOf: sp.asOf, nonZero: sp.all !== "1" });
  return (
    <div className="space-y-4">
      <ReportHeader
        title={t.reportsUi.customers}
        subtitle={`${t.finance.asOf} ${fmtDate(rep.asOf, locale).split(",")[0]}`}
      />
      <Filters t={t} values={sp} period={false} asOf showZero exportHref={exportHref("customers", sp)} />
      <div className="card overflow-x-auto">
        <table className="table" data-testid="customers-report">
          <thead>
            <tr>
              <th>{t.customers.code}</th>
              <th>{t.common.name}</th>
              <th className="num">{t.reportsUi.totalDebit}</th>
              <th className="num">{t.reportsUi.totalCredit}</th>
              <th className="num">{t.finance.closing}</th>
              <AgingHead t={t} />
              <th>{t.reportsUi.lastMove}</th>
            </tr>
          </thead>
          <tbody>
            {rep.rows.map((r) => (
              <tr key={r.id}>
                <td className="font-mono">{r.code}</td>
                <td>
                  <Link href={`/customers/${r.id}`} className="text-gold-700 hover:underline">
                    {r.name}
                  </Link>
                  {r.creditLimit > 0 && r.balance > r.creditLimit && <span className="badge ms-1">!</span>}
                </td>
                <td className="num" dir="ltr">
                  {money(r.debit, locale)}
                </td>
                <td className="num" dir="ltr">
                  {money(r.credit, locale)}
                </td>
                <td className="num font-semibold" dir="ltr">
                  {fmtMoney(r.balance, locale)}
                </td>
                <AgingCells a={r.aging} locale={locale} />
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
                {fmtMoney(rep.totals.debit, locale)}
              </td>
              <td className="num" dir="ltr">
                {fmtMoney(rep.totals.credit, locale)}
              </td>
              <td className="num" dir="ltr">
                {fmtMoney(rep.totals.balance, locale)}
              </td>
              <AgingCells a={rep.totals.aging} locale={locale} />
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
