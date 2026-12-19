import Link from "next/link";
import { notFound } from "next/navigation";
import { fill } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { db } from "@/lib/db";
import { fmtDate, fmtMoney, fmtWeight } from "@/lib/format";
import { categoryName } from "@/lib/labels";
import { can } from "@/lib/permissions";
import { latestPrices } from "@/lib/prices";
import { priceItem } from "@/lib/pricing";
import { requirePage } from "@/server/auth";
import { AppError } from "@/server/errors";
import { getItem, itemHistory } from "@/server/services/items";
import { moveItem } from "../actions";
import { DeleteItemButton } from "./DeleteItemButton";

export const dynamic = "force-dynamic";

export default async function ItemPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePage("items.view");
  const { t, locale } = await getI18n();
  const { id } = await params;
  const item = await getItem(actor, id).catch((e) => {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  });

  const [prices, warehouses, movements] = await Promise.all([
    latestPrices(),
    db.warehouse.findMany({ where: { active: true, id: { not: item.warehouse.id } } }),
    itemHistory(actor, id),
  ]);
  const pricePerGram = prices.find((p) => p.karatId === item.karat.id)?.pricePerGram;
  const quote = pricePerGram ? priceItem({ ...item, pricePerGram }) : null;
  const money = (n: number) => fmtMoney(n, locale);
  const g = t.common.gram;
  const inStock = item.status === "IN_STOCK";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title mb-0">
          {item.name} <span className="font-mono text-base text-stone-500">{item.barcode}</span>
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          {inStock && can(actor, "items.delete") && <DeleteItemButton itemId={item.id} />}
          {inStock && can(actor, "items.edit") && (
            <Link href={`/items/${item.id}/edit`} className="btn">
              {t.items.edit}
            </Link>
          )}
          <Link href="/items" className="btn-ghost">
            {t.items.backToList}
          </Link>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="card lg:col-span-2">
          <dl className="grid grid-cols-2 gap-4 text-sm md:grid-cols-3">
            <Field k={t.common.category} v={categoryName(item.category, locale)} />
            <Field k={t.common.karat} v={item.karat.name} />
            <Field k={t.common.status} v={t.items.status[item.status]} />
            <Field k={t.common.warehouse} v={item.warehouse.name} />
            <Field k={t.common.grossWeight} v={`${fmtWeight(item.grossWeight, locale)} ${g}`} />
            <Field k={t.items.stoneWeight} v={`${fmtWeight(item.stoneWeight, locale)} ${g}`} />
            <Field k={t.items.makingPerGram} v={money(item.makingCharge)} />
            <Field k={t.items.stonesValue} v={money(item.stonesValue)} />
            {item.costPrice !== null && <Field k={t.items.cost} v={money(item.costPrice)} />}
          </dl>
          {item.notes && <p className="mt-4 rounded-lg bg-stone-50 p-3 text-sm">{item.notes}</p>}
        </div>

        <div className="card">
          <h2 className="mb-3 font-semibold">{t.items.todayPrice}</h2>
          {quote && pricePerGram ? (
            <div className="space-y-1 text-sm">
              <Line k={t.items.goldValue} v={money(quote.goldValue)} />
              <Line k={t.items.making} v={money(quote.making)} />
              <Line k={t.items.stones} v={money(quote.stonesValue)} />
              <div className="text-gold-700 flex justify-between border-t pt-2 text-lg font-bold">
                <span>{t.common.total}</span>
                <span>
                  {money(quote.subtotal)} {t.common.sar}
                </span>
              </div>
              <p className="text-xs text-stone-400">{fill(t.items.atPrice, { price: money(pricePerGram) })}</p>
            </div>
          ) : (
            <p className="text-sm text-red-600">{t.items.noPriceForKarat}</p>
          )}
        </div>
      </div>

      {inStock && can(actor, "items.transfer") && warehouses.length > 0 && (
        <form action={moveItem.bind(null, item.id)} className="card grid gap-4 md:grid-cols-4 md:items-end">
          <h2 className="font-semibold md:col-span-4">{t.items.transferTitle}</h2>
          <div>
            <label className="label">{t.items.to}</label>
            <select className="input" name="toWarehouseId" required>
              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
          <div className="md:col-span-2">
            <label className="label">{t.common.note}</label>
            <input className="input" name="note" />
          </div>
          <button className="btn">{t.items.transfer}</button>
        </form>
      )}

      <div className="card">
        <h2 className="mb-3 font-semibold">{t.items.history}</h2>
        <table className="table">
          <thead>
            <tr>
              <th>{t.common.date}</th>
              <th>{t.items.type}</th>
              <th>{t.items.from}</th>
              <th>{t.items.to}</th>
              <th>{t.common.note}</th>
              <th>{t.common.by}</th>
            </tr>
          </thead>
          <tbody>
            {movements.map((m) => (
              <tr key={m.id}>
                <td>{fmtDate(m.createdAt, locale)}</td>
                <td>{t.items.move[m.type]}</td>
                <td>{m.fromWarehouse?.name ?? t.common.none}</td>
                <td>{m.toWarehouse?.name ?? t.common.none}</td>
                <td>{m.note ?? t.common.none}</td>
                <td>{m.createdBy?.name ?? t.common.none}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Field({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <dt className="text-stone-500">{k}</dt>
      <dd className="mt-1 font-semibold">{v}</dd>
    </div>
  );
}

function Line({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between">
      <span>{k}</span>
      <span>{v}</span>
    </div>
  );
}
