import Link from "next/link";
import { notFound } from "next/navigation";
import { fill } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { fmtDate, fmtMoney, fmtWeight } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requirePage } from "@/server/auth";
import { AppError } from "@/server/errors";
import { getSupplier, supplierStatement } from "@/server/services/suppliers";
import { Balance } from "../Balance";
import { SupplierForm } from "../SupplierForm";
import { PaymentForm } from "./PaymentForm";

export const dynamic = "force-dynamic";

export default async function SupplierPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePage("suppliers.view");
  const { t, locale } = await getI18n();
  const { id } = await params;
  const supplier = await getSupplier(actor, id).catch((e) => {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  });
  const entries = await supplierStatement(actor, id);
  const money = (n: number) => fmtMoney(n, locale);
  const grams = (n: number) => `${fmtWeight(n, locale)} ${t.common.gram}`;
  const label = {
    purchase: t.suppliers.purchaseEntry,
    payment: t.suppliers.paymentEntry,
    disposal: t.suppliers.disposalEntry,
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="page-title mb-0">{supplier.name}</h1>
        <Link href="/suppliers" className="btn-ghost">
          {t.common.back}
        </Link>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="card">
          <div className="text-sm text-stone-500">{t.suppliers.cashBalance}</div>
          <div className="mt-1 text-2xl">
            <Balance value={supplier.balance.cash} text={`${money(supplier.balance.cash)} ${t.common.sar}`} />
          </div>
        </div>
        <div className="card">
          <div className="text-sm text-stone-500">{t.suppliers.goldBalance}</div>
          <div className="mt-1 text-2xl" data-testid="gold-balance">
            <Balance
              value={supplier.balance.gold}
              text={fill(t.suppliers.pureGrams, { n: fmtWeight(supplier.balance.gold, locale) })}
            />
          </div>
        </div>
      </div>
      <p className="text-xs text-stone-500">{t.suppliers.balanceHint}</p>

      {can(actor, "suppliers.pay") && <PaymentForm supplierId={supplier.id} />}

      <div className="card">
        <h2 className="mb-4 text-lg font-semibold">{t.suppliers.statement}</h2>
        <table className="table">
          <thead>
            <tr>
              <th>{t.common.date}</th>
              <th>{t.suppliers.entry}</th>
              <th>{t.suppliers.cashCol}</th>
              <th>{t.suppliers.goldCol}</th>
              <th>{t.suppliers.runningBalance}</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.kind + e.id}>
                <td>{fmtDate(e.date, locale)}</td>
                <td>
                  {e.kind === "purchase" && can(actor, "purchases.view") ? (
                    <Link href={`/purchases/${e.id}`} className="text-gold-700 hover:underline">
                      {fill(label[e.kind], { no: e.ref })}
                    </Link>
                  ) : (
                    fill(label[e.kind], { no: e.ref })
                  )}
                </td>
                <td dir="ltr" className="text-start">
                  {e.cash === 0 ? t.common.none : money(e.cash)}
                </td>
                <td dir="ltr" className="text-start">
                  {e.gold === 0 ? t.common.none : grams(e.gold)}
                </td>
                <td dir="ltr" className="text-start text-xs text-stone-500">
                  {money(e.balance.cash)} · {grams(e.balance.gold)}
                </td>
              </tr>
            ))}
            {entries.length === 0 && (
              <tr>
                <td colSpan={5} className="py-8 text-center text-stone-400">
                  {t.common.noResults}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {can(actor, "suppliers.manage") && (
        <div>
          <h2 className="mb-3 text-lg font-semibold">{t.suppliers.editTitle}</h2>
          <SupplierForm supplier={supplier} />
        </div>
      )}
    </div>
  );
}
