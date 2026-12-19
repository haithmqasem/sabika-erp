import { fill } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { fmtMoney } from "@/lib/format";
import { requirePage } from "@/server/auth";
import { vatReport } from "@/server/services/reports";
import { Filters, ReportHeader } from "../Filters";
import { clean, exportHref, periodLabel, type SP } from "../shared";

export const dynamic = "force-dynamic";

export default async function VatPage({ searchParams }: { searchParams: Promise<SP> }) {
  const actor = await requirePage("reports.vat");
  const { t, locale } = await getI18n();
  const sp = clean(await searchParams);
  const v = await vatReport(actor, sp);
  const r = t.reportsUi;
  const m = (n: number) => fmtMoney(n, locale);
  const block = (title: string, d: typeof v.output, net: number) => (
    <table className="table">
      <thead>
        <tr>
          <th>{title}</th>
          <th className="num">{r.taxable}</th>
          <th className="num">{r.vatAmount}</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td>{r.invoices}</td>
          <td className="num" dir="ltr">
            {m(d.taxable)}
          </td>
          <td className="num" dir="ltr">
            {m(d.vat)}
          </td>
        </tr>
        <tr>
          <td>{r.returns}</td>
          <td className="num" dir="ltr">
            {m(-d.returnsTaxable)}
          </td>
          <td className="num" dir="ltr">
            {m(-d.returnsVat)}
          </td>
        </tr>
      </tbody>
      <tfoot>
        <tr>
          <td>{r.net}</td>
          <td className="num" dir="ltr">
            {m(d.taxable - d.returnsTaxable)}
          </td>
          <td className="num" dir="ltr">
            {m(net)}
          </td>
        </tr>
      </tfoot>
    </table>
  );
  return (
    <div className="space-y-4">
      <ReportHeader title={r.vat} subtitle={periodLabel(sp, locale, t.finance)} />
      <Filters t={t} values={sp} exportHref={exportHref("vat", sp)} />
      <div className="card mx-auto max-w-3xl space-y-6" data-testid="vat">
        {block(r.vatOutput, v.output, v.netOutput)}
        {block(r.vatInput, v.input, v.netInput)}
        <div className="text-gold-700 flex justify-between border-t-2 pt-2 text-lg font-bold">
          <span>{r.payable}</span>
          <span dir="ltr">{m(v.payable)}</span>
        </div>
        <p className="text-xs text-stone-500">{fill(r.ledgerCheck, { o: m(v.ledger.output), i: m(v.ledger.input) })}</p>
      </div>
    </div>
  );
}
