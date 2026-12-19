import { getI18n } from "@/i18n/server";
import { fmtDate } from "@/lib/format";
import { requirePage } from "@/server/auth";
import { balanceSheet } from "@/server/services/reports";
import { branchOptions } from "@/server/services/settings";
import { Filters, ReportHeader } from "../Filters";
import { clean, exportHref, money, type SP } from "../shared";
import { StatementSection } from "../Statement";

export const dynamic = "force-dynamic";

export default async function BalanceSheetPage({ searchParams }: { searchParams: Promise<SP> }) {
  const actor = await requirePage("reports.financial");
  const { t, locale } = await getI18n();
  const sp = clean(await searchParams);
  const [bs, branches] = await Promise.all([balanceSheet(actor, sp), branchOptions()]);
  const r = t.reportsUi;
  return (
    <div className="space-y-4">
      <ReportHeader title={r.balanceSheet} subtitle={`${t.finance.asOf} ${fmtDate(bs.asOf, locale).split(",")[0]}`} />
      <Filters
        t={t}
        values={sp}
        period={false}
        asOf
        branches={branches.map((b) => ({ id: b.id, label: b.name }))}
        exportHref={exportHref("balance-sheet", sp)}
      />
      <div
        className={`rounded-lg p-3 text-sm ${bs.balanced ? "bg-green-50 text-green-800" : "bg-red-50 text-red-700"}`}
      >
        {bs.balanced ? r.balanced : r.unbalanced}
      </div>
      <div className="grid gap-4 lg:grid-cols-2" data-testid="balance-sheet">
        <div className="card">
          <StatementSection
            title={r.assets}
            rows={bs.assets}
            total={bs.totalAssets}
            totalLabel={r.totalAssets}
            locale={locale}
          />
        </div>
        <div className="card space-y-4">
          <StatementSection
            title={r.liabilities}
            rows={bs.liabilities}
            total={bs.totalLiabilities}
            totalLabel={r.totalLiabilities}
            locale={locale}
          />
          <StatementSection
            title={r.equity}
            rows={bs.equity}
            total={bs.totalEquity}
            totalLabel={r.totalEquity}
            locale={locale}
            extra={[{ label: r.currentProfit, amount: bs.profit }]}
          />
          <div className="text-gold-700 flex justify-between border-t-2 pt-2 text-lg font-bold">
            <span>{r.totalLE}</span>
            <span dir="ltr">{money(bs.totalLiabilitiesAndEquity, locale) || "0.00"}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
