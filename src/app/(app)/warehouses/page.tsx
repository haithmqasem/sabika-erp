import { revalidatePath } from "next/cache";
import { getI18n } from "@/i18n/server";
import { db } from "@/lib/db";
import { fmtInt, fmtWeight } from "@/lib/format";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

async function addWarehouse(form: FormData) {
  "use server";
  await requireSession(["STOREKEEPER"]);
  const code = String(form.get("code") ?? "")
    .trim()
    .toUpperCase();
  const name = String(form.get("name") ?? "").trim();
  const location = String(form.get("location") ?? "").trim() || null;
  if (!code || !name) return;
  await db.warehouse.upsert({ where: { code }, update: { name, location }, create: { code, name, location } });
  revalidatePath("/warehouses");
}

export default async function WarehousesPage() {
  await requireSession(["STOREKEEPER"]);
  const { t, locale } = await getI18n();
  const [warehouses, totals] = await Promise.all([
    db.warehouse.findMany({ orderBy: { code: "asc" } }),
    db.item.groupBy({ by: ["warehouseId"], where: { status: "IN_STOCK" }, _count: true, _sum: { grossWeight: true } }),
  ]);
  const totalsById = new Map(totals.map((x) => [x.warehouseId, x]));

  return (
    <div className="space-y-6">
      <h1 className="page-title">{t.warehouses.title}</h1>
      <form action={addWarehouse} className="card grid gap-4 md:grid-cols-4 md:items-end">
        <div>
          <label className="label">{t.warehouses.code}</label>
          <input className="input" name="code" required placeholder="BR1" />
        </div>
        <div>
          <label className="label">{t.common.name}</label>
          <input className="input" name="name" required />
        </div>
        <div>
          <label className="label">{t.warehouses.location}</label>
          <input className="input" name="location" />
        </div>
        <button className="btn">{t.warehouses.addOrEdit}</button>
      </form>
      <div className="card">
        <table className="table">
          <thead>
            <tr>
              <th>{t.warehouses.code}</th>
              <th>{t.common.name}</th>
              <th>{t.warehouses.location}</th>
              <th>{t.warehouses.count}</th>
              <th>{t.warehouses.weight}</th>
            </tr>
          </thead>
          <tbody>
            {warehouses.map((w) => (
              <tr key={w.id}>
                <td className="font-mono">{w.code}</td>
                <td>{w.name}</td>
                <td>{w.location ?? t.common.none}</td>
                <td>{fmtInt(totalsById.get(w.id)?._count ?? 0, locale)}</td>
                <td>{fmtWeight(totalsById.get(w.id)?._sum.grossWeight ?? 0, locale)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
