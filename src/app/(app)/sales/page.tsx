import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { db } from "@/lib/db";
import { fmtDate, fmtInt, fmtMoney } from "@/lib/format";
import { invoiceNo } from "@/lib/sales";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function InvoicesPage() {
  await requireSession(["SALES", "ACCOUNTANT"]);
  const { t, locale } = await getI18n();
  const invoices = await db.salesInvoice.findMany({
    orderBy: { number: "desc" },
    take: 100,
    include: { createdBy: true, _count: { select: { lines: true } }, returns: { select: { total: true } } },
  });

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="page-title mb-0">{t.sales.invoicesTitle}</h1>
        <Link href="/sales/new" className="btn">
          {t.sales.newSale}
        </Link>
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
              const returned = inv.returns.reduce((a, r) => a + Number(r.total), 0);
              return (
                <tr key={inv.id} className="hover:bg-gold-50">
                  <td className="font-mono">
                    <Link href={`/sales/${inv.id}`} className="text-gold-700 hover:underline">
                      {invoiceNo(inv.number)}
                    </Link>
                  </td>
                  <td>{fmtDate(inv.createdAt, locale)}</td>
                  <td>{inv.customerName ?? t.common.none}</td>
                  <td>{fmtInt(inv._count.lines, locale)}</td>
                  <td>{t.sales.methods[inv.paymentMethod]}</td>
                  <td className="font-semibold">{fmtMoney(inv.total, locale)}</td>
                  <td>
                    {returned === 0 ? (
                      t.common.none
                    ) : (
                      <span className="text-red-600">
                        {returned >= Number(inv.total) ? t.sales.returned : t.sales.partiallyReturned}
                      </span>
                    )}
                  </td>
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
      </div>
    </div>
  );
}
