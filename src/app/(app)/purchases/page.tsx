import Link from "next/link";
import { fill } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { fmtDate, fmtInt, fmtMoney, fmtWeight } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requirePage } from "@/server/auth";
import { listPurchases } from "@/server/services/purchases";

export const dynamic = "force-dynamic";

export default async function PurchasesPage({ searchParams }: { searchParams: Promise<{ cursor?: string }> }) {
  const actor = await requirePage("purchases.view");
  const { t, locale } = await getI18n();
  const { cursor } = await searchParams;
  const { data, nextCursor } = await listPurchases(actor, { cursor, limit: 100 });
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="page-title mb-0">{t.purchases.title}</h1>
        {can(actor, "purchases.create") && (
          <Link href="/purchases/new" className="btn">
            {t.purchases.add}
          </Link>
        )}
      </div>
      <div className="card">
        <table className="table">
          <thead>
            <tr>
              <th>{t.purchases.invoiceNo}</th>
              <th>{t.common.date}</th>
              <th>{t.purchases.supplier}</th>
              <th>{t.purchases.pieces}</th>
              <th>{t.purchases.weight}</th>
              <th>{t.purchases.settlement}</th>
              <th>{t.purchases.cashDue}</th>
              <th>{t.purchases.goldDue}</th>
              <th>{t.common.by}</th>
            </tr>
          </thead>
          <tbody>
            {data.map((p) => (
              <tr key={p.id} className={`hover:bg-gold-50 ${p.status === "CANCELLED" ? "text-stone-400" : ""}`}>
                <td className="font-mono">
                  <Link href={`/purchases/${p.id}`} className="text-gold-700 hover:underline">
                    {p.purchaseNo}
                  </Link>
                  {p.status === "CANCELLED" && (
                    <span className="ms-2 text-xs text-red-600">{t.purchases.cancelled}</span>
                  )}
                </td>
                <td>{fmtDate(p.createdAt, locale)}</td>
                <td>{p.supplier.name}</td>
                <td>{fmtInt(p.lines.length, locale)}</td>
                <td>
                  {fmtWeight(p.totalWeight, locale)} {t.common.gram}
                </td>
                <td>{t.purchases.settlements[p.settlement]}</td>
                <td className="font-semibold">{fmtMoney(p.cashDue, locale)}</td>
                <td>{p.goldDue ? fill(t.suppliers.pureGrams, { n: fmtWeight(p.goldDue, locale) }) : t.common.none}</td>
                <td>{p.createdBy.name}</td>
              </tr>
            ))}
            {data.length === 0 && (
              <tr>
                <td colSpan={9} className="py-8 text-center text-stone-400">
                  {t.common.noResults}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {nextCursor && (
          <Link href={`/purchases?cursor=${nextCursor}`} className="btn-ghost mt-4">
            →
          </Link>
        )}
      </div>
    </div>
  );
}
