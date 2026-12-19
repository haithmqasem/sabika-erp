import Link from "next/link";
import { notFound } from "next/navigation";
import { getI18n } from "@/i18n/server";
import { fmtDate, fmtMoney } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requirePage } from "@/server/auth";
import { AppError } from "@/server/errors";
import { customerStatement, getCustomer } from "@/server/services/customers";
import { Balance } from "../../suppliers/Balance";
import { CustomerForm } from "../CustomerForm";

export const dynamic = "force-dynamic";

const DOC: Partial<Record<string, string>> = {
  SALE: "/sales/",
  SALE_RETURN: "/sales/",
  SALE_CANCEL: "/sales/",
  RECEIPT: "/vouchers/",
  PAYMENT: "/vouchers/",
  VOUCHER_CANCEL: "/vouchers/",
};

export default async function CustomerPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ from?: string; to?: string }>;
}) {
  const actor = await requirePage("customers.view");
  const { t, locale } = await getI18n();
  const { id } = await params;
  const range = await searchParams;
  const customer = await getCustomer(actor, id).catch((e) => {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  });
  const st = await customerStatement(actor, id, range);
  const money = (n: number) => fmtMoney(n, locale);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title mb-0">
          <span className="font-mono text-stone-400">{customer.code}</span> {customer.name}
        </h1>
        <div className="flex gap-2">
          {can(actor, "vouchers.receipt") && (
            <Link href={`/vouchers/new?type=RECEIPT&customerId=${customer.id}`} className="btn">
              {t.customers.receipt}
            </Link>
          )}
          <Link href="/customers" className="btn-ghost">
            {t.common.back}
          </Link>
        </div>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <div className="card">
          <div className="text-sm text-stone-500">{t.customers.balance}</div>
          <div className="mt-1 text-2xl" data-testid="customer-balance">
            <Balance value={customer.balance} text={`${money(customer.balance)} ${t.common.sar}`} />
          </div>
        </div>
        <div className="card">
          <div className="text-sm text-stone-500">{t.reportsUi.creditLimit}</div>
          <div className="mt-1 text-2xl">{customer.creditLimit ? money(customer.creditLimit) : t.common.none}</div>
        </div>
        <div className="card text-sm">
          <div dir="ltr" className="text-start">
            {customer.phone}
          </div>
          <div>{customer.idNumber}</div>
          <div>{customer.address}</div>
        </div>
      </div>

      <div className="card">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <h2 className="text-lg font-semibold">{t.customers.statement}</h2>
          <form className="flex flex-wrap items-end gap-2">
            <input
              className="input w-auto"
              type="date"
              name="from"
              defaultValue={range.from}
              aria-label={t.finance.from}
            />
            <input className="input w-auto" type="date" name="to" defaultValue={range.to} aria-label={t.finance.to} />
            <button className="btn-ghost">{t.finance.apply}</button>
          </form>
        </div>
        <table className="table" data-testid="customer-statement">
          <thead>
            <tr>
              <th>{t.common.date}</th>
              <th>{t.finance.description}</th>
              <th className="num">{t.finance.debit}</th>
              <th className="num">{t.finance.credit}</th>
              <th className="num">{t.finance.balance}</th>
            </tr>
          </thead>
          <tbody>
            <tr className="bg-stone-50 text-stone-500">
              <td />
              <td>{t.finance.opening}</td>
              <td />
              <td />
              <td className="num" dir="ltr">
                {money(st.opening)}
              </td>
            </tr>
            {st.entries.map((e) => (
              <tr key={e.id + e.debit + e.credit}>
                <td>{fmtDate(e.date, locale)}</td>
                <td>
                  {t.finance.sources[e.source]}{" "}
                  {e.sourceId && DOC[e.source] ? (
                    <Link href={`${DOC[e.source]}${e.sourceId}`} className="text-gold-700 font-mono hover:underline">
                      {e.ref}
                    </Link>
                  ) : (
                    <span className="font-mono">{e.ref}</span>
                  )}
                  <div className="text-xs text-stone-500">{e.description}</div>
                </td>
                <td className="num" dir="ltr">
                  {e.debit ? money(e.debit) : ""}
                </td>
                <td className="num" dir="ltr">
                  {e.credit ? money(e.credit) : ""}
                </td>
                <td className="num" dir="ltr">
                  {money(e.balance)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={4}>{t.finance.closing}</td>
              <td className="num" dir="ltr">
                {money(st.closing)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {can(actor, "customers.manage") && (
        <div>
          <h2 className="mb-3 text-lg font-semibold">{t.customers.editTitle}</h2>
          <CustomerForm customer={customer} />
        </div>
      )}
    </div>
  );
}
