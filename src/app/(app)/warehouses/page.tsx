import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { fmtWeight } from "@/lib/pricing";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

async function addWarehouse(form: FormData) {
  "use server";
  await requireSession(["STOREKEEPER"]);
  const code = String(form.get("code") ?? "").trim().toUpperCase();
  const name = String(form.get("name") ?? "").trim();
  const location = String(form.get("location") ?? "").trim() || null;
  if (!code || !name) return;
  await db.warehouse.upsert({ where: { code }, update: { name, location }, create: { code, name, location } });
  revalidatePath("/warehouses");
}

export default async function WarehousesPage() {
  await requireSession(["STOREKEEPER"]);
  const [warehouses, totals] = await Promise.all([
    db.warehouse.findMany({ orderBy: { code: "asc" } }),
    db.item.groupBy({ by: ["warehouseId"], where: { status: "IN_STOCK" }, _count: true, _sum: { grossWeight: true } }),
  ]);
  const t = new Map(totals.map((x) => [x.warehouseId, x]));

  return (
    <div className="space-y-6">
      <h1 className="page-title">المستودعات والفروع</h1>
      <form action={addWarehouse} className="card grid gap-4 md:grid-cols-4 md:items-end">
        <div><label className="label">الرمز</label><input className="input" name="code" required placeholder="BR1" /></div>
        <div><label className="label">الاسم</label><input className="input" name="name" required placeholder="فرع العليا" /></div>
        <div><label className="label">الموقع</label><input className="input" name="location" /></div>
        <button className="btn">إضافة / تعديل</button>
      </form>
      <div className="card">
        <table className="table">
          <thead><tr><th>الرمز</th><th>الاسم</th><th>الموقع</th><th>عدد القطع</th><th>الوزن القائم (جم)</th></tr></thead>
          <tbody>
            {warehouses.map((w) => (
              <tr key={w.id}>
                <td className="font-mono">{w.code}</td>
                <td>{w.name}</td>
                <td>{w.location ?? "—"}</td>
                <td>{(t.get(w.id)?._count ?? 0).toLocaleString("ar-SA")}</td>
                <td>{fmtWeight(t.get(w.id)?._sum.grossWeight?.toString() ?? 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
