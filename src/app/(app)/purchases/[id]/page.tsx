import Link from "next/link";
import { notFound } from "next/navigation";
import { fill } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { fmtDate, fmtMoney, fmtWeight } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requirePage } from "@/server/auth";
import { AppError } from "@/server/errors";
import { getPurchase } from "@/server/services/purchases";
import { CancelPurchaseForm } from "./CancelPurchaseForm";
import { ReturnPurchaseForm } from "./ReturnPurchaseForm";

export const dynamic = "force-dynamic";

export default async function PurchasePage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePage("purchases.view");
  const { t, locale } = await getI18n();
  const { id } = await params;
  const p = await getPurchase(actor, id).catch((e) => {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  });
  const money = (n: number) => fmtMoney(n, locale);
  const grams = (n: number) => fmtWeight(n, locale);
  const cancellable = p.status === "ACTIVE" && p.returns.length === 0 && can(actor, "purchases.cancel");
  const returnable = p.lines.filter((l) => !l.returned && l.itemStatus === "IN_STOCK");

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="page-title mb-0">
          {t.purchases.invoiceNo} <span className="font-mono">{p.purchaseNo}</span>
        </h1>
        <Link href="/purchases" className="btn-ghost no-print">
          {t.common.back}
        </Link>
      </div>

      {p.status === "CANCELLED" && (
        <div className="rounded-lg bg-red-50 p-3 text-red-700">
          {t.purchases.cancelled} ·{" "}
          {fill(t.purchases.cancelledBy, { name: p.cancelledBy?.name ?? "", reason: p.cancelReason ?? "" })}
        </div>
      )}

      <div className="card grid gap-3 text-sm md:grid-cols-4">
        <Info k={t.purchases.supplier} v={p.supplier.name} />
        <Info k={t.purchases.supplierRef} v={p.supplierRef ?? t.common.none} />
        <Info k={t.common.warehouse} v={p.warehouse.name} />
        <Info k={t.purchases.settlement} v={t.purchases.settlements[p.settlement]} />
        <Info k={t.common.date} v={fmtDate(p.createdAt, locale)} />
        <Info k={t.common.by} v={p.createdBy.name} />
        {p.notes && <Info k={t.common.notes} v={p.notes} />}
      </div>

      <div className="card overflow-x-auto">
        <table className="table text-sm">
          <thead>
            <tr>
              <th>{t.common.barcode}</th>
              <th>{t.common.name}</th>
              <th>{t.common.karat}</th>
              <th>{t.purchases.net}</th>
              <th>{t.purchases.pure}</th>
              <th>{t.purchases.goldRate}</th>
              <th>{t.purchases.goldValue}</th>
              <th>{t.purchases.makingValue}</th>
              <th>{t.purchases.stonesValue}</th>
              <th>{t.purchases.vat}</th>
              <th>{t.purchases.total}</th>
              <th>{t.common.status}</th>
            </tr>
          </thead>
          <tbody>
            {p.lines.map((l) => (
              <tr key={l.id}>
                <td className="font-mono">
                  <Link href={`/items/${l.itemId}`} className="text-gold-700 hover:underline">
                    {l.barcode}
                  </Link>
                </td>
                <td>{l.description}</td>
                <td>{l.karat}</td>
                <td>{grams(l.netWeight)}</td>
                <td>{grams(l.pureWeight)}</td>
                <td>{money(l.pricePerGram)}</td>
                <td>{money(l.goldValue)}</td>
                <td>{money(l.makingValue)}</td>
                <td>{money(l.stonesValue)}</td>
                <td>{money(l.vatAmount)}</td>
                <td className="font-semibold">{money(l.total)}</td>
                <td>
                  {t.items.status[l.itemStatus]}
                  {l.returned && <span className="badge ms-1">{t.suppliers.purchaseReturn}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card ms-auto max-w-md space-y-1 text-sm">
        <Row k={t.purchases.subtotal} v={money(p.subtotal)} />
        <Row k={t.purchases.vat} v={money(p.vatAmount)} />
        <Row k={t.purchases.total} v={money(p.total)} />
        <div className="text-gold-700 flex justify-between border-t pt-2 text-lg font-bold">
          <dt>{t.purchases.cashDue}</dt>
          <dd>
            {money(p.cashDue)} {t.common.sar}
          </dd>
        </div>
        {p.goldDue > 0 && (
          <div className="text-gold-700 flex justify-between text-lg font-bold">
            <dt>{t.purchases.goldDue}</dt>
            <dd>{fill(t.suppliers.pureGrams, { n: grams(p.goldDue) })}</dd>
          </div>
        )}
      </div>

      {p.returns.length > 0 && (
        <div className="card">
          <h2 className="mb-3 font-semibold">{t.suppliers.returns}</h2>
          <table className="table text-sm">
            <tbody>
              {p.returns.map((r) => (
                <tr key={r.id}>
                  <td className="font-mono">{r.returnNo}</td>
                  <td>{fmtDate(r.createdAt, locale)}</td>
                  <td>{r.createdBy}</td>
                  <td>{r.reason ?? t.common.none}</td>
                  <td>
                    {money(r.total)} {t.common.sar}
                  </td>
                  <td>{r.goldDue > 0 ? fill(t.suppliers.pureGrams, { n: grams(r.goldDue) }) : ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {p.status === "ACTIVE" && returnable.length > 0 && can(actor, "purchases.return") && (
        <ReturnPurchaseForm id={p.id} lines={returnable} />
      )}
      {cancellable && <CancelPurchaseForm id={p.id} />}
    </div>
  );
}

function Info({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <div className="text-stone-500">{k}</div>
      <div className="font-semibold">{v}</div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-stone-500">{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}
