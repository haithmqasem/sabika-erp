import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { fmtDate, fmtMoney, fmtWeight } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requirePage } from "@/server/auth";
import { listScrapPurchases } from "@/server/services/scrap";

export const dynamic = "force-dynamic";

export default async function ScrapListPage({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string; id?: string }>;
}) {
  const actor = await requirePage("scrap.view", "scrap.buy");
  const { t, locale } = await getI18n();
  const { cursor, id } = await searchParams;
  const { data, nextCursor } = await listScrapPurchases(actor, { cursor, idNumber: id || undefined, limit: 100 });
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="page-title mb-0">{t.scrap.title}</h1>
        {can(actor, "scrap.buy") && (
          <Link href="/scrap/new" className="btn">
            {t.scrap.add}
          </Link>
        )}
      </div>
      <form className="card flex gap-3">
        <input className="input max-w-xs" name="id" defaultValue={id} placeholder={t.scrap.idNumber} dir="ltr" />
        <button className="btn-ghost">{t.common.filter}</button>
      </form>
      <div className="card">
        <table className="table">
          <thead>
            <tr>
              <th>{t.scrap.no}</th>
              <th>{t.common.date}</th>
              <th>{t.scrap.seller}</th>
              <th>{t.scrap.idNumber}</th>
              <th>{t.scrap.weight}</th>
              <th>{t.scrap.totalPaid}</th>
              <th>{t.common.by}</th>
            </tr>
          </thead>
          <tbody>
            {data.map((s) => (
              <tr key={s.id} className={`hover:bg-gold-50 ${s.status === "CANCELLED" ? "text-stone-400" : ""}`}>
                <td className="font-mono">
                  <Link href={`/scrap/${s.id}`} className="text-gold-700 hover:underline">
                    {s.scrapNo}
                  </Link>
                  {s.status === "CANCELLED" && <span className="ms-2 text-xs text-red-600">{t.scrap.cancelled}</span>}
                </td>
                <td>{fmtDate(s.createdAt, locale)}</td>
                <td>{s.customer.name}</td>
                <td className="font-mono">{s.customer.idNumber}</td>
                <td>
                  {fmtWeight(s.totalWeight, locale)} {t.common.gram}
                </td>
                <td className="font-semibold">{fmtMoney(s.total, locale)}</td>
                <td>{s.createdBy.name}</td>
              </tr>
            ))}
            {data.length === 0 && (
              <tr>
                <td colSpan={7} className="py-8 text-center text-stone-400">
                  {t.common.noResults}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {nextCursor && (
          <Link href={`/scrap?cursor=${nextCursor}`} className="btn-ghost mt-4">
            →
          </Link>
        )}
      </div>
    </div>
  );
}
