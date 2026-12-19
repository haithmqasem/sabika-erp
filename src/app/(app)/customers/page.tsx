import { getI18n } from "@/i18n/server";
import { fmtDate, fmtInt, fmtMoney } from "@/lib/format";
import { requirePage } from "@/server/auth";
import { listCustomers } from "@/server/services/customers";

export const dynamic = "force-dynamic";

export default async function CustomersPage() {
  const actor = await requirePage("customers.view");
  const { t, locale } = await getI18n();
  const customers = await listCustomers(actor);
  return (
    <div className="space-y-6">
      <h1 className="page-title">{t.customers.title}</h1>
      <div className="card">
        <table className="table">
          <thead>
            <tr>
              <th>{t.common.name}</th>
              <th>{t.sales.phone}</th>
              <th>{t.customers.invoices}</th>
              <th>{t.customers.totalSpent}</th>
              <th>{t.customers.scrapSold}</th>
              <th>{t.common.date}</th>
            </tr>
          </thead>
          <tbody>
            {customers.map((c) => (
              <tr key={c.id}>
                <td>{c.name}</td>
                <td className="font-mono">{c.phone ?? t.common.none}</td>
                <td>{fmtInt(c.invoiceCount, locale)}</td>
                <td>{fmtMoney(c.totalSpent, locale)}</td>
                <td>{c.scrapSold ? fmtMoney(c.scrapSold, locale) : t.common.none}</td>
                <td>{fmtDate(c.createdAt, locale)}</td>
              </tr>
            ))}
            {customers.length === 0 && (
              <tr>
                <td colSpan={6} className="py-8 text-center text-stone-400">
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
