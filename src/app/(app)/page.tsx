import Link from "next/link";
import { fill } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { db } from "@/lib/db";
import { fmtDate, fmtInt, fmtMoney, fmtWeight } from "@/lib/format";
import { can } from "@/lib/permissions";
import { latestPrices } from "@/lib/prices";
import { requirePage } from "@/server/auth";

export const dynamic = "force-dynamic";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const { denied } = await searchParams;
  const actor = await requirePage();
  const { t, locale } = await getI18n();
  const deniedBox = denied && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{t.common.denied}</p>;

  // لا نحوّل من لا يملك صلاحية اللوحة إلى صفحة أخرى، حتى لا تتكرر التحويلات
  if (!can(actor, "dashboard.view")) {
    return (
      <div>
        <h1 className="page-title">{fill(t.nav.hello, { name: actor.name })}</h1>
        {deniedBox}
      </div>
    );
  }

  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);
  const showSales = can(actor, "dashboard.view_sales");

  const [prices, inStock, warehouses, byKarat, todaySales, todayReturns] = await Promise.all([
    latestPrices(),
    db.item.count({ where: { status: "IN_STOCK" } }),
    db.warehouse.count({ where: { active: true } }),
    db.item.groupBy({
      by: ["karatId"],
      where: { status: "IN_STOCK" },
      _sum: { grossWeight: true, stoneWeight: true },
      _count: true,
    }),
    showSales
      ? db.salesInvoice.aggregate({
          where: { createdAt: { gte: startOfDay }, status: "ACTIVE" },
          _sum: { total: true },
        })
      : null,
    showSales ? db.salesReturn.aggregate({ where: { createdAt: { gte: startOfDay } }, _sum: { total: true } }) : null,
  ]);
  const weightByKarat = new Map(byKarat.map((g) => [g.karatId, g]));
  const netOf = (karatId: string) => {
    const g = weightByKarat.get(karatId);
    return g ? Number(g._sum.grossWeight ?? 0) - Number(g._sum.stoneWeight ?? 0) : 0;
  };
  const stockValue = prices.reduce((sum, p) => sum + netOf(p.karatId) * (p.pricePerGram ?? 0), 0);
  const netSales = Number(todaySales?._sum.total ?? 0) - Number(todayReturns?._sum.total ?? 0);

  return (
    <div>
      <h1 className="page-title">{t.nav.dashboard}</h1>
      {deniedBox}

      <div className="mb-6 grid gap-4 md:grid-cols-4">
        {showSales && <Stat label={t.dashboard.todaySales} value={`${fmtMoney(netSales, locale)} ${t.common.sar}`} />}
        <Stat label={t.dashboard.inStock} value={fmtInt(inStock, locale)} />
        <Stat label={t.dashboard.stockValue} value={`${fmtMoney(stockValue, locale)} ${t.common.sar}`} />
        <Stat label={t.dashboard.activeWarehouses} value={fmtInt(warehouses, locale)} />
      </div>

      <div className="card">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">{t.dashboard.pricesTitle}</h2>
          {can(actor, "prices.update") && (
            <Link href="/gold-prices" className="btn-ghost">
              {t.dashboard.updatePrices}
            </Link>
          )}
        </div>
        <table className="table">
          <thead>
            <tr>
              <th>{t.common.karat}</th>
              <th>{t.dashboard.pricePerGram}</th>
              <th>{t.dashboard.itemCount}</th>
              <th>{t.dashboard.netWeight}</th>
              <th>{t.dashboard.lastUpdate}</th>
            </tr>
          </thead>
          <tbody>
            {prices.map((p) => (
              <tr key={p.karatId}>
                <td className="font-semibold">{fill(t.common.karatN, { n: p.karat })}</td>
                <td>
                  {p.pricePerGram ? (
                    `${fmtMoney(p.pricePerGram, locale)} ${t.common.sar}`
                  ) : (
                    <span className="text-red-600">{t.dashboard.notSet}</span>
                  )}
                </td>
                <td>{fmtInt(weightByKarat.get(p.karatId)?._count ?? 0, locale)}</td>
                <td>{fmtWeight(netOf(p.karatId), locale)}</td>
                <td className="text-stone-500">{p.effectiveAt ? fmtDate(p.effectiveAt, locale) : t.common.none}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="card">
      <div className="text-sm text-stone-500">{label}</div>
      <div className="text-gold-700 mt-2 text-2xl font-bold">{value}</div>
    </div>
  );
}
