import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { fmtDate, fmtMoney } from "@/lib/format";
import { requirePage } from "@/server/auth";
import { listAccounts } from "@/server/services/accounts";
import { accountStatement } from "@/server/services/reports";
import { branchOptions } from "@/server/services/settings";
import { Filters, ReportHeader } from "../Filters";
import { accName, clean, exportHref, money, periodLabel, type SP } from "../shared";

export const dynamic = "force-dynamic";

export default async function AccountStatementPage({ searchParams }: { searchParams: Promise<SP> }) {
  const actor = await requirePage("reports.financial");
  const { t, locale } = await getI18n();
  const sp = clean(await searchParams);
  const [accounts, branches] = await Promise.all([listAccounts(actor), branchOptions()]);
  const st = sp.accountId ? await accountStatement(actor, sp.accountId, sp) : null;
  return (
    <div className="space-y-4">
      <ReportHeader
        title={
          st
            ? `${t.reportsUi.accountStatement}: ${st.account.code} ${accName(st.account, locale)}`
            : t.reportsUi.accountStatement
        }
        subtitle={periodLabel(sp, locale, t.finance)}
      />
      <Filters
        t={t}
        values={sp}
        accounts={accounts.map((a) => ({ id: a.id, label: `${a.code} · ${accName(a, locale)}` }))}
        branches={branches.map((b) => ({ id: b.id, label: b.name }))}
        exportHref={st ? exportHref("account-statement", sp) : undefined}
      />
      {st && (
        <div className="card overflow-x-auto">
          <table className="table" data-testid="account-statement">
            <thead>
              <tr>
                <th>{t.common.date}</th>
                <th>{t.journalUi.number}</th>
                <th>{t.finance.description}</th>
                {st.account.isGroup && <th>{t.finance.account}</th>}
                <th className="num">{t.finance.debit}</th>
                <th className="num">{t.finance.credit}</th>
                <th className="num">{t.finance.balance}</th>
              </tr>
            </thead>
            <tbody>
              <tr className="bg-stone-50 text-stone-500">
                <td colSpan={st.account.isGroup ? 6 : 5}>{t.finance.opening}</td>
                <td className="num" dir="ltr">
                  {fmtMoney(st.opening, locale)}
                </td>
              </tr>
              {st.entries.map((e) => (
                <tr key={e.id}>
                  <td className="whitespace-nowrap">{fmtDate(e.date, locale)}</td>
                  <td>
                    <Link href={`/journal/${e.entryId}`} className="text-gold-700 font-mono hover:underline">
                      {e.number}
                    </Link>
                  </td>
                  <td>
                    <div>
                      {t.finance.sources[e.source]} <span className="font-mono">{e.ref}</span>
                      {e.party && <span className="text-stone-500"> · {e.party}</span>}
                    </div>
                    <div className="text-xs text-stone-500">{e.description}</div>
                  </td>
                  {st.account.isGroup && (
                    <td className="text-xs">
                      <span className="font-mono">{e.account.code}</span> {accName(e.account, locale)}
                    </td>
                  )}
                  <td className="num" dir="ltr">
                    {money(e.debit, locale)}
                  </td>
                  <td className="num" dir="ltr">
                    {money(e.credit, locale)}
                  </td>
                  <td className="num" dir="ltr">
                    {fmtMoney(e.balance, locale)}
                  </td>
                </tr>
              ))}
              {st.entries.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-stone-400">
                    {t.finance.noEntries}
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={st.account.isGroup ? 4 : 3}>{t.finance.closing}</td>
                <td className="num" dir="ltr">
                  {fmtMoney(st.totals.debit, locale)}
                </td>
                <td className="num" dir="ltr">
                  {fmtMoney(st.totals.credit, locale)}
                </td>
                <td className="num" dir="ltr">
                  {fmtMoney(st.closing, locale)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
