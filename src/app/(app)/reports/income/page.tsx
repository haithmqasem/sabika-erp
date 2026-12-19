import { getI18n } from "@/i18n/server";
import { fmtMoney } from "@/lib/format";
import { requirePage } from "@/server/auth";
import { incomeStatement } from "@/server/services/reports";
import { branchOptions } from "@/server/services/settings";
import { Filters, ReportHeader } from "../Filters";
import { clean, exportHref, periodLabel, type SP } from "../shared";
import { StatementSection } from "../Statement";

export const dynamic = "force-dynamic";

export default async function IncomePage({ searchParams }: { searchParams: Promise<SP> }) {
  const actor = await requirePage("reports.financial");
  const { t, locale } = await getI18n();
  const sp = clean(await searchParams);
  const [is, branches] = await Promise.all([incomeStatement(actor, sp), branchOptions()]);
  const r = t.reportsUi;
  const line = (label: string, v: number, strong = false) => (
    <div
      className={`flex justify-between py-2 ${strong ? "text-gold-700 border-t-2 text-lg font-bold" : "font-semibold"}`}
    >
      <span>{label}</span>
      <span dir="ltr">{fmtMoney(v, locale)}</span>
    </div>
  );
  return (
    <div className="space-y-4">
      <ReportHeader title={r.income} subtitle={periodLabel(sp, locale, t.finance)} />
      <Filters
        t={t}
        values={sp}
        branches={branches.map((b) => ({ id: b.id, label: b.name }))}
        exportHref={exportHref("income", sp)}
      />
      <div className="card mx-auto max-w-3xl space-y-4" data-testid="income">
        <StatementSection
          title={r.revenue}
          rows={is.revenue}
          total={is.totalRevenue}
          totalLabel={r.totalRevenue}
          locale={locale}
        />
        {line(r.cogs, -is.cogs)}
        {line(r.grossProfit, is.grossProfit)}
        <StatementSection
          title={r.expenses}
          rows={is.expenses.filter((e) => e.systemKey !== "COGS")}
          total={is.operatingExpenses}
          totalLabel={r.operatingExpenses}
          locale={locale}
        />
        {line(r.netIncome, is.netIncome, true)}
      </div>
    </div>
  );
}
