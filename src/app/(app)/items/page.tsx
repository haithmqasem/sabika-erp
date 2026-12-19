import Link from "next/link";
import type { ItemStatus, Prisma } from "@prisma/client";
import { fill } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { db } from "@/lib/db";
import { fmtInt, fmtWeight } from "@/lib/format";
import { categoryName } from "@/lib/labels";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

type Search = { q?: string; warehouse?: string; karat?: string; status?: string };

export default async function ItemsPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requireSession();
  const { t, locale } = await getI18n();
  const sp = await searchParams;
  const status = (sp.status ?? "IN_STOCK") as ItemStatus | "ALL";

  const where: Prisma.ItemWhereInput = {
    ...(status !== "ALL" && { status }),
    ...(sp.warehouse && { warehouseId: sp.warehouse }),
    ...(sp.karat && { karatId: sp.karat }),
    ...(sp.q && {
      OR: [{ barcode: { contains: sp.q, mode: "insensitive" } }, { name: { contains: sp.q, mode: "insensitive" } }],
    }),
  };

  const [items, warehouses, karats, agg] = await Promise.all([
    db.item.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: 200,
      include: { karat: true, category: true, warehouse: true },
    }),
    db.warehouse.findMany({ orderBy: { code: "asc" } }),
    db.karat.findMany({ orderBy: { purity: "desc" } }),
    db.item.aggregate({ where, _count: true, _sum: { grossWeight: true } }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="page-title mb-0">{t.items.title}</h1>
        <Link href="/items/new" className="btn">
          {t.items.add}
        </Link>
      </div>

      <form className="card grid gap-3 md:grid-cols-5 md:items-end">
        <div className="md:col-span-2">
          <label className="label">{t.items.search}</label>
          <input className="input" name="q" defaultValue={sp.q} />
        </div>
        <div>
          <label className="label">{t.common.warehouse}</label>
          <select className="input" name="warehouse" defaultValue={sp.warehouse ?? ""}>
            <option value="">{t.common.all}</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">{t.common.karat}</label>
          <select className="input" name="karat" defaultValue={sp.karat ?? ""}>
            <option value="">{t.common.all}</option>
            {karats.map((k) => (
              <option key={k.id} value={k.id}>
                {fill(t.common.karatN, { n: k.name })}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">{t.common.status}</label>
          <select className="input" name="status" defaultValue={status}>
            <option value="ALL">{t.common.all}</option>
            {Object.entries(t.items.status).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </div>
        <button className="btn md:col-span-5 md:w-32">{t.common.filter}</button>
      </form>

      <div className="card">
        <div className="mb-3 text-sm text-stone-500">
          {fill(t.items.summary, {
            count: fmtInt(agg._count, locale),
            weight: fmtWeight(agg._sum.grossWeight ?? 0, locale),
          })}
        </div>
        <table className="table">
          <thead>
            <tr>
              <th>{t.common.barcode}</th>
              <th>{t.common.name}</th>
              <th>{t.common.category}</th>
              <th>{t.common.karat}</th>
              <th>{t.common.grossWeight}</th>
              <th>{t.common.warehouse}</th>
              <th>{t.common.status}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id} className="hover:bg-gold-50">
                <td className="font-mono">
                  <Link href={`/items/${i.id}`} className="text-gold-700 hover:underline">
                    {i.barcode}
                  </Link>
                </td>
                <td>{i.name}</td>
                <td>{categoryName(i.category, locale)}</td>
                <td>{i.karat.name}</td>
                <td>{fmtWeight(i.grossWeight, locale)}</td>
                <td>{i.warehouse.name}</td>
                <td>{t.items.status[i.status]}</td>
              </tr>
            ))}
            {items.length === 0 && (
              <tr>
                <td colSpan={7} className="py-8 text-center text-stone-400">
                  {t.common.noResults}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
