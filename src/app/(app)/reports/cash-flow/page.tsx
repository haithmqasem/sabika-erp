import { getI18n } from "@/i18n/server";
import { fmtMoney } from "@/lib/format";
import { requirePage } from "@/server/auth";
import { cashFlowStatement } from "@/server/services/reports";
import { branchOptions } from "@/server/services/settings";
import { Filters, ReportHeader } from "../Filters";
import { accName, clean, exportHref, periodLabel, type SP } from "../shared";

export const dynamic = "force-dynamic";

export default async function CashFlowPage({ searchParams }: { searchParams: Promise<SP> }) {
  const actor = await requirePage("reports.financial");
  const { t, locale } = await getI18n();
  const sp = clean(await searchParams);
  const [cf, branches] = await Promise.all([cashFlowStatement(actor, sp), branchOptions()]);
  const r = t.reportsUi;
  const m = (n: number) => fmtMoney(n, locale);
  return (
    <div className="space-y-4">
      <ReportHeader title={r.cashFlow} subtitle={periodLabel(sp, locale, t.finance)} />
      <Filters
        t={t}
        values={sp}
        branches={branches.map((b) => ({ id: b.id, label: b.name }))}
        exportHref={exportHref("cash-flow", sp)}
      />
      <div className="card mx-auto max-w-3xl space-y-4" data-testid="cash-flow">
        <div className="flex justify-between font-semibold">
          <span>{r.cashOpening}</span>
          <span dir="ltr">{m(cf.opening)}</span>
        </div>
        {cf.sections.map((s) => (
          <table key={s.category} className="table">
            <thead>
              <tr>
                <th colSpan={2}>{r.sections[s.category]}</th>
              </tr>
            </thead>
            <tbody>
              {s.items.map((i) => (
                <tr key={i.account?.id ?? "none"}>
                  <td>
                    {i.account ? (
                      <>
                        <span className="font-mono text-xs text-stone-400">{i.account.code}</span>{" "}
                        {accName(i.account, locale)}
                      </>
                    ) : (
                      r.unclassified
                    )}
                  </td>
                  <td className="num" dir="ltr">
                    {m(i.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td>{t.finance.total}</td>
                <td className="num" dir="ltr">
                  {m(s.total)}
                </td>
              </tr>
            </tfoot>
          </table>
        ))}
        <div className="flex justify-between font-semibold">
          <span>{r.netChange}</span>
          <span dir="ltr">{m(cf.netChange)}</span>
        </div>
        <div className="text-gold-700 flex justify-between border-t-2 pt-2 text-lg font-bold">
          <span>{r.cashClosing}</span>
          <span dir="ltr">{m(cf.closing)}</span>
        </div>
      </div>
    </div>
  );
}
