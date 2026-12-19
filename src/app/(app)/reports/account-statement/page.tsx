import Link from "next/link";
import {
  AmountInWords,
  DocFooter,
  DocHeader,
  InfoGrid,
  periodText,
  Signatures,
  SummaryCards,
} from "@/components/report/Document";
import { PrintButton } from "@/components/PrintButton";
import { dictionaries } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { isDebitNature } from "@/lib/accounting";
import { fmtDay, fmtMoney } from "@/lib/format";
import { amountInWords } from "@/lib/tafqeet";
import { requirePage } from "@/server/auth";
import { listAccounts } from "@/server/services/accounts";
import { getCompany } from "@/server/services/company";
import { accountStatement } from "@/server/services/reports";
import { branchOptions } from "@/server/services/settings";
import { Filters, ReportHeader } from "../Filters";
import { accName, clean, exportHref, money, type SP } from "../shared";

export const dynamic = "force-dynamic";

export default async function AccountStatementPage({ searchParams }: { searchParams: Promise<SP> }) {
  const actor = await requirePage("reports.financial");
  const { t, locale } = await getI18n();
  const sp = clean(await searchParams);
  const [accounts, branches, company] = await Promise.all([listAccounts(actor), branchOptions(), getCompany()]);
  const st = sp.accountId ? await accountStatement(actor, sp.accountId, sp) : null;
  const r = t.reportsUi;
  return (
    <div className="space-y-4">
      <div className="no-print space-y-4">
        <ReportHeader title={r.accountStatement} />
        <Filters
          t={t}
          values={sp}
          accounts={accounts.map((a) => ({ id: a.id, label: `${a.code} · ${accName(a, locale)}` }))}
          branches={branches.map((b) => ({ id: b.id, label: b.name }))}
          exportHref={st ? exportHref("account-statement", sp) : undefined}
        />
      </div>
      {st && (
        <StatementDocument
          st={st}
          sp={sp}
          t={t}
          locale={locale}
          company={company}
          printedBy={actor.name}
          parent={accounts.find((a) => a.id === st.account.parentId)}
          branch={branches.find((b) => b.id === sp.branchId)?.name}
        />
      )}
    </div>
  );
}

type Statement = Awaited<ReturnType<typeof accountStatement>>;
type Props = {
  st: Statement;
  sp: SP;
  t: Awaited<ReturnType<typeof getI18n>>["t"];
  locale: Awaited<ReturnType<typeof getI18n>>["locale"];
  company: Awaited<ReturnType<typeof getCompany>>;
  printedBy: string;
  parent?: { code: string; name: string; nameEn: string | null };
  branch?: string;
};

/** كشف الحساب كمستند رسمي قابل للطباعة */
function StatementDocument({ st, sp, t, locale, company, printedBy, parent, branch }: Props) {
  const r = t.reportsUi;
  const f = t.finance;
  const debitNature = isDebitNature(st.account.type);
  /** الرصيد الطبيعي يُعرض موجباً مع جهته (مدين/دائن) */
  const side = (natural: number) => (natural >= 0 === debitNature ? r.debitSide : r.creditSide);
  const balance = (natural: number) => (
    <>
      {fmtMoney(Math.abs(natural), locale)}{" "}
      <span className="text-[11px] text-stone-500">{natural ? side(natural) : ""}</span>
    </>
  );
  const net = st.closing - st.opening;
  const cols = st.account.isGroup ? 9 : 8;

  return (
    <article className="sheet space-y-5" data-testid="account-statement-doc">
      <DocHeader
        t={t}
        locale={locale}
        company={company}
        titleAr={dictionaries.ar.reportsUi.accountStatement}
        titleEn={dictionaries.en.reportsUi.accountStatement}
        period={periodText(t, locale, sp.from, sp.to)}
        meta={[
          { label: r.currency, value: r.currencyName },
          { label: f.branch, value: branch ?? f.allBranches },
        ]}
        printedBy={printedBy}
      />
      <InfoGrid
        items={[
          { label: r.accountName, value: accName(st.account, locale), wide: true },
          { label: r.accountNo, value: <span className="font-mono">{st.account.code}</span> },
          { label: r.accountType, value: f.types[st.account.type] },
          {
            label: r.parentAccount,
            value: parent ? `${parent.code} · ${accName(parent, locale)}` : "—",
            wide: true,
          },
          { label: r.nature, value: debitNature ? r.debitSide : r.creditSide },
          { label: f.movement, value: r.entriesCount.replace("{n}", String(st.entries.length)) },
        ]}
      />
      <div className="overflow-x-auto">
        <table className="doc-table" data-testid="account-statement">
          <thead>
            <tr>
              <th>{r.serial}</th>
              <th>{t.common.date}</th>
              <th>{r.docType}</th>
              <th>{r.docNo}</th>
              <th>{r.entryNo}</th>
              <th className="min-w-56 print:min-w-0">{f.description}</th>
              {st.account.isGroup && <th>{f.account}</th>}
              <th>{f.debit}</th>
              <th>{f.credit}</th>
              <th>{f.balance}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td />
              <td colSpan={cols - 3} className="font-semibold text-stone-600">
                {r.openingBalance}
              </td>
              <td />
              <td />
              <td className="num font-semibold" dir="ltr">
                {balance(st.opening)}
              </td>
            </tr>
            {st.entries.map((e, i) => (
              <tr key={e.id}>
                <td className="text-center text-stone-500">{i + 1}</td>
                <td className="whitespace-nowrap">{fmtDay(new Date(e.date), locale)}</td>
                <td className="whitespace-nowrap print:whitespace-normal">{f.sources[e.source]}</td>
                <td className="font-mono text-xs whitespace-nowrap print:text-[7pt]">{e.ref ?? "—"}</td>
                <td>
                  <Link href={`/journal/${e.entryId}`} className="text-gold-700 font-mono hover:underline">
                    {e.number}
                  </Link>
                </td>
                <td>
                  <div>{e.description}</div>
                  {e.party && <div className="text-xs text-stone-500">{e.party}</div>}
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
                  {balance(e.balance)}
                </td>
              </tr>
            ))}
            {st.entries.length === 0 && (
              <tr>
                <td colSpan={cols + 1} className="py-10 text-center text-stone-400">
                  {f.noEntries}
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={cols - 2}>{f.total}</td>
              <td className="num" dir="ltr">
                {fmtMoney(st.totals.debit, locale)}
              </td>
              <td className="num" dir="ltr">
                {fmtMoney(st.totals.credit, locale)}
              </td>
              <td className="num" dir="ltr">
                {balance(st.closing)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      <SummaryCards
        items={[
          {
            label: r.openingBalance,
            value: fmtMoney(Math.abs(st.opening), locale),
            hint: st.opening ? side(st.opening) : "",
          },
          { label: r.totalDebit, value: fmtMoney(st.totals.debit, locale) },
          { label: r.totalCredit, value: fmtMoney(st.totals.credit, locale) },
          {
            label: r.closingBalance,
            value: fmtMoney(Math.abs(st.closing), locale),
            hint: `${st.closing ? side(st.closing) : ""} · ${r.periodNet}: ${fmtMoney(net, locale)}`,
            highlight: true,
          },
        ]}
      />
      <AmountInWords label={r.amountInWords} words={amountInWords(Math.abs(st.closing), locale)} />
      <Signatures t={t} locale={locale} />
      <DocFooter company={company} locale={locale} />
      <div className="no-print flex justify-end">
        <PrintButton />
      </div>
    </article>
  );
}
