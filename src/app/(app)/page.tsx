import Link from "next/link";
import { db } from "@/lib/db";
import { latestPrices } from "@/lib/prices";
import { fmtMoney, fmtWeight } from "@/lib/pricing";

export const dynamic = "force-dynamic";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const { denied } = await searchParams;
  const [prices, inStock, warehouses, byKarat] = await Promise.all([
    latestPrices(),
    db.item.count({ where: { status: "IN_STOCK" } }),
    db.warehouse.count({ where: { active: true } }),
    db.item.groupBy({ by: ["karatId"], where: { status: "IN_STOCK" }, _sum: { grossWeight: true, stoneWeight: true }, _count: true }),
  ]);
  const weightByKarat = new Map(byKarat.map((g) => [g.karatId, g]));

  let stockValue = 0;
  for (const p of prices) {
    const g = weightByKarat.get(p.karatId);
    if (g && p.pricePerGram) stockValue += (Number(g._sum.grossWeight ?? 0) - Number(g._sum.stoneWeight ?? 0)) * p.pricePerGram;
  }

  return (
    <div>
      <h1 className="page-title">لوحة التحكم</h1>
      {denied && <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">ليست لديك صلاحية لفتح تلك الصفحة.</p>}

      <div className="mb-6 grid gap-4 md:grid-cols-3">
        <Stat label="قطع في المخزن" value={inStock.toLocaleString("ar-SA")} />
        <Stat label="قيمة الذهب بالمخزون (بسعر اليوم)" value={`${fmtMoney(stockValue)} ر.س`} />
        <Stat label="المستودعات النشطة" value={warehouses.toLocaleString("ar-SA")} />
      </div>

      <div className="card">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold">أسعار الذهب الحالية والمخزون حسب العيار</h2>
          <Link href="/gold-prices" className="btn-ghost">تحديث الأسعار</Link>
        </div>
        <table className="table">
          <thead>
            <tr><th>العيار</th><th>سعر الجرام</th><th>عدد القطع</th><th>صافي وزن الذهب (جم)</th><th>آخر تحديث</th></tr>
          </thead>
          <tbody>
            {prices.map((p) => {
              const g = weightByKarat.get(p.karatId);
              const net = g ? Number(g._sum.grossWeight ?? 0) - Number(g._sum.stoneWeight ?? 0) : 0;
              return (
                <tr key={p.karatId}>
                  <td className="font-semibold">عيار {p.karat}</td>
                  <td>{p.pricePerGram ? `${fmtMoney(p.pricePerGram)} ر.س` : <span className="text-red-600">لم يُحدَّد</span>}</td>
                  <td>{(g?._count ?? 0).toLocaleString("ar-SA")}</td>
                  <td>{fmtWeight(net)}</td>
                  <td className="text-stone-500">{p.effectiveAt?.toLocaleString("ar-SA") ?? "—"}</td>
                </tr>
              );
            })}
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
      <div className="mt-2 text-2xl font-bold text-gold-700">{value}</div>
    </div>
  );
}
