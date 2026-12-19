import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { fmtInt, fmtMoney } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requirePage } from "@/server/auth";
import { listCustomers } from "@/server/services/customers";
import { Balance } from "../suppliers/Balance";

export const dynamic = "force-dynamic";

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const actor = await requirePage("customers.view");
  const { t, locale } = await getI18n();
  const { q } = await searchParams;
  const customers = await listCustomers(actor, { q });
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="page-title mb-0">{t.customers.title}</h1>
        {can(actor, "customers.manage") && (
          <Link href="/customers/new" className="btn">
            {t.customers.add}
          </Link>
        )}
      </div>
      <form className="card flex gap-3">
        <input className="input" name="q" defaultValue={q} placeholder={t.customers.search} />
        <button className="btn-ghost">{t.common.filter}</button>
      </form>
      <div className="card">
        <p className="mb-3 text-xs text-stone-500">{t.customers.balanceHint}</p>
        <table className="table">
          <thead>
            <tr>
              <th>{t.customers.code}</th>
              <th>{t.common.name}</th>
              <th>{t.customers.phone}</th>
              <th>{t.customers.invoices}</th>
              <th>{t.customers.totalSpent}</th>
              <th>{t.customers.scrapSold}</th>
              <th>{t.customers.balance}</th>
            </tr>
          </thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c.id} className={c.active ? "hover:bg-gold-50" : "text-stone-400"}>
                <td className="font-mono">{c.code}</td>
                <td>
                  <Link href={`/customers/${c.id}`} className="text-gold-700 font-semibold hover:underline">
                    {c.name}
                  </Link>
                </td>
                <td dir="ltr" className="text-start">
                  {c.phone ?? t.common.none}
                </td>
                <td>{fmtInt(c.invoiceCount, locale)}</td>
                <td>{fmtMoney(c.totalSpent, locale)}</td>
                <td>{c.scrapSold ? fmtMoney(c.scrapSold, locale) : t.common.none}</td>
                <td>
                  <Balance value={c.balance} text={fmtMoney(c.balance, locale)} />
                </td>
              </tr>
            ))}
            {customers.length === 0 && (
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
