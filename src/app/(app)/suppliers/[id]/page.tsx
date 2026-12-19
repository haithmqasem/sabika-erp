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
import { FixForm } from "./FixForm";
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
  const { entries, opening } = await supplierStatement(actor, id);
  const money = (n: number) => fmtMoney(n, locale);
  const grams = (n: number) => `${fmtWeight(n, locale)} ${t.common.gram}`;
  const docLink = (e: (typeof entries)[number]) =>
    e.sourceId && (e.source === "PURCHASE" || e.source === "PURCHASE_RETURN") && can(actor, "purchases.view")
      ? `/purchases/${e.sourceId}`
      : e.sourceId && e.source === "PAYMENT" && can(actor, "vouchers.view")
        ? `/vouchers/${e.sourceId}`
        : null;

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
      <p className="text-xs text-stone-500">
        {t.suppliers.balanceHint} ·{" "}
        {fill(t.suppliers.goldValue, { v: `${money(supplier.balance.goldValue)} ${t.common.sar}` })}
      </p>

      {can(actor, "suppliers.pay") && (
        <div className="grid gap-4 lg:grid-cols-2">
          <PaymentForm supplierId={supplier.id} />
          <FixForm supplierId={supplier.id} available={supplier.balance.gold} />
        </div>
      )}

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
            <tr className="bg-stone-50 text-stone-500">
              <td />
              <td>{t.finance.opening}</td>
              <td />
              <td />
              <td dir="ltr" className="text-start text-xs">
                {money(opening.cash)} · {grams(opening.gold)}
              </td>
            </tr>
            {entries.map((e) => (
              <tr key={e.id}>
                <td>{fmtDate(e.date, locale)}</td>
                <td>
                  <div>
                    {t.finance.sources[e.source]}{" "}
                    {docLink(e) ? (
                      <Link href={docLink(e)!} className="text-gold-700 hover:underline">
                        {e.ref}
                      </Link>
                    ) : (
                      e.ref
                    )}
                  </div>
                  <div className="text-xs text-stone-500">{e.description}</div>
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
