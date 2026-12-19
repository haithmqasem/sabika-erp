import Link from "next/link";
import type { ItemStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { fmtWeight } from "@/lib/pricing";
import { requireSession } from "@/lib/session";
import { STATUS_LABELS } from "@/lib/labels";

export const dynamic = "force-dynamic";

type Search = { q?: string; warehouse?: string; karat?: string; status?: string };

export default async function ItemsPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requireSession();
  const sp = await searchParams;
  const status = (sp.status ?? "IN_STOCK") as ItemStatus | "ALL";

  const where: Prisma.ItemWhereInput = {
    ...(status !== "ALL" && { status }),
    ...(sp.warehouse && { warehouseId: sp.warehouse }),
    ...(sp.karat && { karatId: sp.karat }),
    ...(sp.q && { OR: [{ barcode: { contains: sp.q, mode: "insensitive" } }, { name: { contains: sp.q, mode: "insensitive" } }] }),
  };

  const [items, warehouses, karats, agg] = await Promise.all([
    db.item.findMany({ where, orderBy: { createdAt: "desc" }, take: 200, include: { karat: true, category: true, warehouse: true } }),
    db.warehouse.findMany({ orderBy: { code: "asc" } }),
    db.karat.findMany({ orderBy: { purity: "desc" } }),
    db.item.aggregate({ where, _count: true, _sum: { grossWeight: true } }),
  ]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="page-title mb-0">القطع والأصناف</h1>
        <Link href="/items/new" className="btn">+ إدخال قطعة</Link>
      </div>

      <form className="card grid gap-3 md:grid-cols-5 md:items-end">
        <div className="md:col-span-2"><label className="label">بحث بالباركود أو الاسم</label><input className="input" name="q" defaultValue={sp.q} /></div>
        <div>
          <label className="label">المستودع</label>
          <select className="input" name="warehouse" defaultValue={sp.warehouse ?? ""}>
            <option value="">الكل</option>
            {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label">العيار</label>
          <select className="input" name="karat" defaultValue={sp.karat ?? ""}>
            <option value="">الكل</option>
            {karats.map((k) => <option key={k.id} value={k.id}>عيار {k.name}</option>)}
          </select>
        </div>
        <div>
          <label className="label">الحالة</label>
          <select className="input" name="status" defaultValue={status}>
            <option value="ALL">الكل</option>
            {Object.entries(STATUS_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </div>
        <button className="btn md:col-span-5 md:w-32">تصفية</button>
      </form>

      <div className="card">
        <div className="mb-3 text-sm text-stone-500">
          {agg._count.toLocaleString("ar-SA")} قطعة · الوزن القائم {fmtWeight(agg._sum.grossWeight?.toString() ?? 0)} جم
        </div>
        <table className="table">
          <thead><tr><th>الباركود</th><th>الاسم</th><th>التصنيف</th><th>العيار</th><th>الوزن القائم</th><th>المستودع</th><th>الحالة</th></tr></thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.id} className="hover:bg-gold-50">
                <td className="font-mono"><Link href={`/items/${i.id}`} className="text-gold-700 hover:underline">{i.barcode}</Link></td>
                <td>{i.name}</td>
                <td>{i.category.name}</td>
                <td>{i.karat.name}</td>
                <td>{fmtWeight(i.grossWeight.toString())}</td>
                <td>{i.warehouse.name}</td>
                <td>{STATUS_LABELS[i.status]}</td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={7} className="py-8 text-center text-stone-400">لا توجد قطع</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
