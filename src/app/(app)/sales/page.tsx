import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { fmtDate, fmtInt, fmtMoney } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requirePage } from "@/server/auth";
import { listInvoices } from "@/server/services/sales";

export const dynamic = "force-dynamic";

export default async function InvoicesPage({ searchParams }: { searchParams: Promise<{ cursor?: string }> }) {
  const actor = await requirePage("sales.view_all", "sales.view_own");
  const { t, locale } = await getI18n();
  const { cursor } = await searchParams;
  const { data: invoices, nextCursor } = await listInvoices(actor, { cursor, limit: 100 });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="page-title mb-0">{t.sales.invoicesTitle}</h1>
        {can(actor, "sales.create") && (
          <Link href="/sales/new" className="btn">
            {t.sales.newSale}
          </Link>
        )}
      </div>
      <div className="card">
        <table className="table">
          <thead>
            <tr>
              <th>{t.sales.invoiceNo}</th>
              <th>{t.common.date}</th>
              <th>{t.sales.customer}</th>
              <th>{t.sales.items}</th>
              <th>{t.sales.payment}</th>
              <th>{t.sales.grandTotal}</th>
              <th>{t.common.status}</th>
              <th>{t.common.by}</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((inv) => {
              const returned = inv.returns.reduce((a, r) => a + r.total, 0);
              const status =
                inv.status === "CANCELLED"
                  ? t.sales.cancelled
                  : returned === 0
                    ? null
                    : returned >= inv.total
                      ? t.sales.returned
                      : t.sales.partiallyReturned;
              return (
                <tr key={inv.id} className="hover:bg-gold-50">
                  <td className="font-mono">
                    <Link href={`/sales/${inv.id}`} className="text-gold-700 hover:underline">
                      {inv.invoiceNo}
                    </Link>
                    {inv.source === "API" && (
                      <span className="ms-2 rounded bg-blue-50 px-1 text-xs text-blue-700">API</span>
                    )}
                  </td>
                  <td>{fmtDate(inv.createdAt, locale)}</td>
                  <td>{inv.customer.name ?? t.common.none}</td>
                  <td>{fmtInt(inv.lines.length, locale)}</td>
                  <td>{t.sales.methods[inv.paymentMethod]}</td>
                  <td className={`font-semibold ${inv.status === "CANCELLED" ? "text-stone-400 line-through" : ""}`}>
                    {fmtMoney(inv.total, locale)}
                  </td>
                  <td>{status ? <span className="text-red-600">{status}</span> : t.common.none}</td>
                  <td>{inv.createdBy.name}</td>
                </tr>
              );
            })}
            {invoices.length === 0 && (
              <tr>
                <td colSpan={8} className="py-8 text-center text-stone-400">
                  {t.common.noResults}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {nextCursor && (
          <Link href={`/sales?cursor=${nextCursor}`} className="btn-ghost mt-4">
            →
          </Link>
        )}
      </div>
    </div>
  );
}
