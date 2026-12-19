import Link from "next/link";
import { notFound } from "next/navigation";
import { ReasonForm } from "@/components/ReasonForm";
import { fill } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { fmtDate, fmtMoney, fmtWeight } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requirePage } from "@/server/auth";
import { AppError } from "@/server/errors";
import { getJournal } from "@/server/services/journal";
import { reverseJournalAction } from "../actions";

export const dynamic = "force-dynamic";

const DOC_LINKS: Partial<Record<string, string>> = {
  SALE: "/sales/",
  SALE_RETURN: "/sales/",
  SALE_CANCEL: "/sales/",
  PURCHASE: "/purchases/",
  PURCHASE_RETURN: "/purchases/",
  PURCHASE_CANCEL: "/purchases/",
  SCRAP_PURCHASE: "/scrap/",
  SCRAP_CANCEL: "/scrap/",
  RECEIPT: "/vouchers/",
  PAYMENT: "/vouchers/",
  VOUCHER_CANCEL: "/vouchers/",
  REVERSAL: "/journal/",
};

export default async function JournalEntryPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePage("journal.view");
  const { t, locale } = await getI18n();
  const { id } = await params;
  const e = await getJournal(actor, id).catch((err) => {
    if (err instanceof AppError && err.status === 404) notFound();
    throw err;
  });
  const link = e.sourceId && DOC_LINKS[e.source] ? `${DOC_LINKS[e.source]}${e.sourceId}` : null;
  const name = (a: { name: string; nameEn: string | null }) => (locale === "en" && a.nameEn) || a.name;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="page-title mb-0">{fill(t.finance.entryNo, { n: e.number })}</h1>
        <Link href="/journal" className="btn-ghost">
          {t.common.back}
        </Link>
      </div>
      <div className="card grid gap-3 text-sm md:grid-cols-4">
        <div>
          <div className="text-stone-500">{t.common.date}</div>
          {fmtDate(e.date, locale)}
        </div>
        <div>
          <div className="text-stone-500">{t.journalUi.source}</div>
          {t.finance.sources[e.source]}{" "}
          {link ? (
            <Link href={link} className="text-gold-700 font-mono hover:underline">
              {e.reference}
            </Link>
          ) : (
            <span className="font-mono">{e.reference}</span>
          )}
        </div>
        <div>
          <div className="text-stone-500">{t.finance.branch}</div>
          {e.branch?.name ?? t.common.none}
        </div>
        <div>
          <div className="text-stone-500">{t.common.by}</div>
          {e.createdBy.name}
        </div>
        <div className="md:col-span-4">
          <div className="text-stone-500">{t.finance.description}</div>
          {e.description}
        </div>
        {e.reversedBy && (
          <div className="rounded bg-amber-50 p-2 text-amber-800 md:col-span-4">
            <Link href={`/journal/${e.reversedBy.id}`}>{fill(t.journalUi.reversedBy, { n: e.reversedBy.number })}</Link>
          </div>
        )}
        {e.reverses && (
          <div className="rounded bg-amber-50 p-2 text-amber-800 md:col-span-4">
            <Link href={`/journal/${e.reverses.id}`}>{fill(t.journalUi.reverses, { n: e.reverses.number })}</Link>
          </div>
        )}
      </div>
      <div className="card">
        <table className="table" data-testid="entry-lines">
          <thead>
            <tr>
              <th>{t.finance.account}</th>
              <th>{t.reportsUi.party}</th>
              <th>{t.finance.description}</th>
              <th className="num">{t.finance.debit}</th>
              <th className="num">{t.finance.credit}</th>
            </tr>
          </thead>
          <tbody>
            {e.lines.map((l) => (
              <tr key={l.id}>
                <td>
                  <span className="font-mono">{l.account.code}</span> {name(l.account)}
                </td>
                <td className="text-xs">
                  {[l.customer?.name, l.supplier?.name, l.cashBox?.name, l.bank?.name].filter(Boolean).join(" · ") ||
                    t.common.none}
                  {l.weight !== 0 && (
                    <span className="badge ms-2" dir="ltr">
                      {fmtWeight(Math.abs(l.weight), locale)} {t.common.gram}
                    </span>
                  )}
                </td>
                <td>{l.description ?? ""}</td>
                <td className="num" dir="ltr">
                  {l.debit ? fmtMoney(l.debit, locale) : ""}
                </td>
                <td className="num" dir="ltr">
                  {l.credit ? fmtMoney(l.credit, locale) : ""}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={3}>{t.finance.total}</td>
              <td className="num" dir="ltr">
                {fmtMoney(e.total, locale)}
              </td>
              <td className="num" dir="ltr">
                {fmtMoney(e.total, locale)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      {!e.reversedBy && (e.source === "MANUAL" || e.source === "OPENING") && can(actor, "journal.reverse") && (
        <ReasonForm
          action={reverseJournalAction.bind(null, e.id)}
          label={t.journalUi.reason}
          button={t.journalUi.reverse}
          confirmText={`${t.journalUi.reverse} ${e.number}?`}
        />
      )}
    </div>
  );
}
