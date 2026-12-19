import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { fmtInt, fmtMoney, fmtWeight } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requirePage } from "@/server/auth";
import { listSuppliers } from "@/server/services/suppliers";
import { Balance } from "./Balance";

export const dynamic = "force-dynamic";

export default async function SuppliersPage() {
  const actor = await requirePage("suppliers.view");
  const { t, locale } = await getI18n();
  const suppliers = await listSuppliers(actor);
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="page-title mb-0">{t.suppliers.title}</h1>
        {can(actor, "suppliers.manage") && (
          <Link href="/suppliers/new" className="btn">
            {t.suppliers.add}
          </Link>
        )}
      </div>
      <div className="card">
        <p className="mb-3 text-xs text-stone-500">{t.suppliers.balanceHint}</p>
        <table className="table">
          <thead>
            <tr>
              <th>{t.common.name}</th>
              <th>{t.suppliers.phone}</th>
              <th>{t.suppliers.vatNumber}</th>
              <th>{t.purchases.title}</th>
              <th>{t.suppliers.cashBalance}</th>
              <th>{t.suppliers.goldBalance}</th>
              <th>{t.common.status}</th>
            </tr>
          </thead>
          <tbody>
            {suppliers.map((s) => (
              <tr key={s.id} className="hover:bg-gold-50">
                <td>
                  <Link href={`/suppliers/${s.id}`} className="text-gold-700 font-semibold hover:underline">
                    {s.name}
                  </Link>
                </td>
                <td dir="ltr" className="text-start">
                  {s.phone ?? t.common.none}
                </td>
                <td>{s.vatNumber ?? t.common.none}</td>
                <td>{fmtInt(s.purchaseCount, locale)}</td>
                <td>
                  <Balance value={s.balance.cash} text={fmtMoney(s.balance.cash, locale)} />
                </td>
                <td>
                  <Balance value={s.balance.gold} text={`${fmtWeight(s.balance.gold, locale)} ${t.common.gram}`} />
                </td>
                <td>{s.active ? t.suppliers.active : <span className="text-red-600">{t.suppliers.inactive}</span>}</td>
              </tr>
            ))}
            {suppliers.length === 0 && (
              <tr>
                <td colSpan={7} className="py-8 text-center text-stone-400">
                  {t.common.noResults}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
