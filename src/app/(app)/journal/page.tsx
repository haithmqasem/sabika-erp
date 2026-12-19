import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { fmtDate, fmtMoney } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requirePage } from "@/server/auth";
import { JournalFilters, listJournal } from "@/server/services/journal";

export const dynamic = "force-dynamic";

type SP = { source?: string; from?: string; to?: string; q?: string; cursor?: string };

export default async function JournalPage({ searchParams }: { searchParams: Promise<SP> }) {
  const actor = await requirePage("journal.view");
  const { t, locale } = await getI18n();
  const sp = await searchParams;
  const source = JournalFilters.shape.source.safeParse(sp.source || undefined).data;
  const { data, nextCursor } = await listJournal(actor, { ...sp, source, limit: 50 });
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title mb-0">{t.journalUi.title}</h1>
        {can(actor, "journal.create") && (
          <div className="flex gap-2">
            <Link href="/journal/new" className="btn">
              {t.journalUi.newEntry}
            </Link>
            <Link href="/journal/new?kind=OPENING" className="btn-ghost">
              {t.journalUi.newOpening}
            </Link>
          </div>
        )}
      </div>
      <form className="card flex flex-wrap items-end gap-3">
        <div className="min-w-60 flex-1">
          <label className="label">{t.journalUi.search}</label>
          <input className="input" name="q" defaultValue={sp.q} />
        </div>
        <div>
          <label className="label">{t.journalUi.source}</label>
          <select className="input" name="source" defaultValue={source ?? ""}>
            <option value="">{t.common.all}</option>
            {Object.entries(t.finance.sources).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">{t.finance.from}</label>
          <input className="input" type="date" name="from" defaultValue={sp.from} />
        </div>
        <div>
          <label className="label">{t.finance.to}</label>
          <input className="input" type="date" name="to" defaultValue={sp.to} />
        </div>
        <button className="btn-ghost">{t.common.filter}</button>
      </form>
      <div className="card">
        <table className="table">
          <thead>
            <tr>
              <th>{t.journalUi.number}</th>
              <th>{t.common.date}</th>
              <th>{t.journalUi.source}</th>
              <th>{t.finance.reference}</th>
              <th>{t.finance.description}</th>
              <th className="num">{t.finance.total}</th>
            </tr>
          </thead>
          <tbody>
            {data.map((e) => (
              <tr key={e.id} className={e.reversedBy ? "text-stone-400" : ""}>
                <td>
                  <Link href={`/journal/${e.id}`} className="text-gold-700 font-mono font-semibold hover:underline">
                    {e.number}
                  </Link>
                </td>
                <td>{fmtDate(e.date, locale)}</td>
                <td>{t.finance.sources[e.source]}</td>
                <td className="font-mono text-xs">{e.reference ?? t.common.none}</td>
                <td>{e.description}</td>
                <td className="num" dir="ltr">
                  {fmtMoney(e.total, locale)}
                </td>
              </tr>
            ))}
            {data.length === 0 && (
              <tr>
                <td colSpan={6} className="py-8 text-center text-stone-400">
                  {t.common.noResults}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {nextCursor && (
          <Link
            href={`?${new URLSearchParams({ ...sp, cursor: nextCursor } as Record<string, string>)}`}
            className="btn-ghost mt-4"
          >
            {t.finance.more}
          </Link>
        )}
      </div>
    </div>
  );
}
