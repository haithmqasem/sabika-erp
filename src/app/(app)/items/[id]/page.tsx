import Link from "next/link";
import { notFound } from "next/navigation";
import type { MovementType } from "@prisma/client";
import { db } from "@/lib/db";
import { latestPrices } from "@/lib/prices";
import { fmtMoney, fmtWeight, priceItem } from "@/lib/pricing";
import { requireSession } from "@/lib/session";
import { transferItem } from "../actions";
import { STATUS_LABELS } from "@/lib/labels";

export const dynamic = "force-dynamic";

const MOVE_LABELS: Record<MovementType, string> = {
  RECEIPT: "استلام", TRANSFER: "تحويل", SALE: "بيع", RETURN: "مرتجع", ADJUSTMENT: "تسوية",
};

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSession();
  const { id } = await params;
  const item = await db.item.findUnique({
    where: { id },
    include: {
      karat: true, category: true, warehouse: true,
      movements: { orderBy: { createdAt: "desc" }, include: { fromWarehouse: true, toWarehouse: true, createdBy: true } },
    },
  });
  if (!item) notFound();

  const [prices, warehouses] = await Promise.all([latestPrices(), db.warehouse.findMany({ where: { active: true } })]);
  const pricePerGram = prices.find((p) => p.karatId === item.karatId)?.pricePerGram;
  const quote = pricePerGram
    ? priceItem({
        grossWeight: Number(item.grossWeight), stoneWeight: Number(item.stoneWeight),
        makingCharge: Number(item.makingCharge), stonesValue: Number(item.stonesValue), pricePerGram,
      })
    : null;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="page-title mb-0">{item.name} <span className="font-mono text-base text-stone-500">{item.barcode}</span></h1>
        <Link href="/items" className="btn-ghost">رجوع للقائمة</Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <dl className="grid grid-cols-2 gap-4 text-sm md:grid-cols-3">
            <Field k="التصنيف" v={item.category.name} />
            <Field k="العيار" v={item.karat.name} />
            <Field k="الحالة" v={STATUS_LABELS[item.status]} />
            <Field k="المستودع" v={item.warehouse.name} />
            <Field k="الوزن القائم" v={`${fmtWeight(item.grossWeight.toString())} جم`} />
            <Field k="وزن الأحجار" v={`${fmtWeight(item.stoneWeight.toString())} جم`} />
            <Field k="المصنعية / جم" v={fmtMoney(item.makingCharge.toString())} />
            <Field k="قيمة الأحجار" v={fmtMoney(item.stonesValue.toString())} />
            <Field k="التكلفة" v={fmtMoney(item.costPrice.toString())} />
          </dl>
          {item.notes && <p className="mt-4 rounded-lg bg-stone-50 p-3 text-sm">{item.notes}</p>}
        </div>

        <div className="card">
          <h2 className="mb-3 font-semibold">سعر البيع اليوم</h2>
          {quote ? (
            <div className="space-y-1 text-sm">
              <div className="flex justify-between"><span>قيمة الذهب</span><span>{fmtMoney(quote.goldValue)}</span></div>
              <div className="flex justify-between"><span>المصنعية</span><span>{fmtMoney(quote.making)}</span></div>
              <div className="flex justify-between"><span>الأحجار</span><span>{fmtMoney(quote.stonesValue)}</span></div>
              <div className="flex justify-between border-t pt-2 text-lg font-bold text-gold-700"><span>الإجمالي</span><span>{fmtMoney(quote.subtotal)} ر.س</span></div>
              <p className="text-xs text-stone-400">بسعر {fmtMoney(pricePerGram!)} للجرام، قبل الضريبة</p>
            </div>
          ) : <p className="text-sm text-red-600">لم يُحدَّد سعر لعيار {item.karat.name}</p>}
        </div>
      </div>

      {item.status === "IN_STOCK" && (
        <form action={transferItem.bind(null, item.id)} className="card grid gap-4 md:grid-cols-4 md:items-end">
          <h2 className="font-semibold md:col-span-4">تحويل إلى مستودع آخر</h2>
          <div>
            <label className="label">إلى</label>
            <select className="input" name="toWarehouseId" required>
              {warehouses.filter((w) => w.id !== item.warehouseId).map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
            </select>
          </div>
          <div className="md:col-span-2"><label className="label">ملاحظة</label><input className="input" name="note" /></div>
          <button className="btn">تحويل</button>
        </form>
      )}

      <div className="card">
        <h2 className="mb-3 font-semibold">حركة القطعة</h2>
        <table className="table">
          <thead><tr><th>التاريخ</th><th>النوع</th><th>من</th><th>إلى</th><th>ملاحظة</th><th>بواسطة</th></tr></thead>
          <tbody>
            {item.movements.map((m) => (
              <tr key={m.id}>
                <td>{m.createdAt.toLocaleString("ar-SA")}</td>
                <td>{MOVE_LABELS[m.type]}</td>
                <td>{m.fromWarehouse?.name ?? "—"}</td>
                <td>{m.toWarehouse?.name ?? "—"}</td>
                <td>{m.note ?? "—"}</td>
                <td>{m.createdBy?.name ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Field({ k, v }: { k: string; v: string }) {
  return <div><dt className="text-stone-500">{k}</dt><dd className="mt-1 font-semibold">{v}</dd></div>;
}
