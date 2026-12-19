import { revalidatePath } from "next/cache";
import { getI18n } from "@/i18n/server";
import { fmtInt, fmtWeight } from "@/lib/format";
import { can } from "@/lib/permissions";
import { runAction } from "@/server/action";
import { requirePage } from "@/server/auth";
import { listWarehouses, upsertWarehouse } from "@/server/services/warehouses";

export const dynamic = "force-dynamic";

async function saveWarehouse(form: FormData) {
  "use server";
  await runAction((a) =>
    upsertWarehouse(a, {
      code: String(form.get("code") ?? ""),
      name: String(form.get("name") ?? ""),
      location: String(form.get("location") ?? ""),
    }),
  );
  revalidatePath("/warehouses");
}

export default async function WarehousesPage() {
  const actor = await requirePage("warehouses.view");
  const { t, locale } = await getI18n();
  const warehouses = await listWarehouses(actor);

  return (
    <div className="space-y-6">
      <h1 className="page-title">{t.warehouses.title}</h1>
      {can(actor, "warehouses.manage") && (
        <form action={saveWarehouse} className="card grid gap-4 md:grid-cols-4 md:items-end">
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
      )}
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
                <td>{fmtInt(w.itemCount, locale)}</td>
                <td>{fmtWeight(w.grossWeight, locale)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
