import Link from "next/link";
import { fill } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { db } from "@/lib/db";
import { fmtInt, fmtWeight } from "@/lib/format";
import { categoryName } from "@/lib/labels";
import { can } from "@/lib/permissions";
import { requirePage } from "@/server/auth";
import { listItems } from "@/server/services/items";

export const dynamic = "force-dynamic";

type Search = { q?: string; warehouse?: string; karat?: string; status?: string; cursor?: string };

export default async function ItemsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const actor = await requirePage("items.view");
  const { t, locale } = await getI18n();
  const sp = await searchParams;
  const status = (sp.status ?? "IN_STOCK") as "IN_STOCK" | "ALL";

  const [result, warehouses, karats] = await Promise.all([
    listItems(actor, { q: sp.q, warehouseId: sp.warehouse, karatId: sp.karat, status, cursor: sp.cursor, limit: 100 }),
    db.warehouse.findMany({ orderBy: { code: "asc" } }),
    db.karat.findMany({ orderBy: { purity: "desc" } }),
  ]);
  const nextHref = result.nextCursor
    ? `/items?${new URLSearchParams({ ...sp, cursor: result.nextCursor } as Record<string, string>)}`
    : null;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="page-title mb-0">{t.items.title}</h1>
        {can(actor, "items.create") && (
          <Link href="/items/new" className="btn">
            {t.items.add}
          </Link>
        )}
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
            count: fmtInt(result.total, locale),
            weight: fmtWeight(result.totalGrossWeight, locale),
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
            {result.data.map((i) => (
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
            {result.data.length === 0 && (
              <tr>
                <td colSpan={7} className="py-8 text-center text-stone-400">
                  {t.common.noResults}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {nextHref && (
          <Link href={nextHref} className="btn-ghost mt-4">
            →
          </Link>
        )}
      </div>
    </div>
  );
}
