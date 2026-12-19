import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { fmtDate, fmtMoney } from "@/lib/format";
import { can, canAny } from "@/lib/permissions";
import { requirePage } from "@/server/auth";
import { listVouchers } from "@/server/services/vouchers";

export const dynamic = "force-dynamic";

type SP = { type?: string; from?: string; to?: string; status?: string; cursor?: string };

export default async function VouchersPage({ searchParams }: { searchParams: Promise<SP> }) {
  const actor = await requirePage("vouchers.view");
  const { t, locale } = await getI18n();
  const sp = await searchParams;
  const type = sp.type === "RECEIPT" || sp.type === "PAYMENT" ? sp.type : undefined;
  const status = sp.status === "ACTIVE" || sp.status === "CANCELLED" ? sp.status : undefined;
  const { data, nextCursor } = await listVouchers(actor, {
    type,
    status,
    from: sp.from,
    to: sp.to,
    cursor: sp.cursor,
    limit: 50,
  });
  const total = data.filter((v) => v.status === "ACTIVE").reduce((a, v) => a + v.amount, 0);
  const title =
    type === "RECEIPT" ? t.vouchersUi.receipts : type === "PAYMENT" ? t.vouchersUi.payments : t.vouchersUi.title;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title mb-0">{title}</h1>
        <div className="flex gap-2">
          {canAny(actor, ["vouchers.receipt"]) && (
            <Link href="/vouchers/new?type=RECEIPT" className="btn">
              {t.vouchersUi.newReceipt}
            </Link>
          )}
          {can(actor, "vouchers.payment") && (
            <Link href="/vouchers/new?type=PAYMENT" className="btn">
              {t.vouchersUi.newPayment}
            </Link>
          )}
        </div>
      </div>
      <form className="card flex flex-wrap items-end gap-3">
        <div>
          <label className="label">{t.vouchersUi.title}</label>
          <select className="input" name="type" defaultValue={type ?? ""}>
            <option value="">{t.common.all}</option>
            <option value="RECEIPT">{t.vouchersUi.RECEIPT}</option>
            <option value="PAYMENT">{t.vouchersUi.PAYMENT}</option>
          </select>
        </div>
        <div>
          <label className="label">{t.common.status}</label>
          <select className="input" name="status" defaultValue={status ?? ""}>
            <option value="">{t.common.all}</option>
            <option value="ACTIVE">{t.finance.active}</option>
            <option value="CANCELLED">{t.finance.cancelled}</option>
          </select>
        </div>
        <div>
          <label className="label">{t.finance.from}</label>
          <input className="input" type="date" name="from" defaultValue={sp.from} />
        </div>
        <div>
          <label className="label">{t.finance.to}</label>
          <input className="input" type="date" name="to" defaultValue={sp.to} />
        </div>
        <button className="btn-ghost">{t.common.filter}</button>
      </form>
      <div className="card">
        <table className="table">
          <thead>
            <tr>
              <th>{t.vouchersUi.number}</th>
              <th>{t.common.date}</th>
              <th>{t.vouchersUi.party}</th>
              <th>{t.finance.description}</th>
              <th>{t.vouchersUi.moneyFrom}</th>
              <th className="num">{t.vouchersUi.amount}</th>
              <th>{t.common.status}</th>
            </tr>
          </thead>
          <tbody>
            {data.map((v) => (
              <tr key={v.id} className={v.status === "CANCELLED" ? "text-stone-400 line-through" : ""}>
                <td>
                  <Link href={`/vouchers/${v.id}`} className="text-gold-700 font-mono font-semibold hover:underline">
                    {v.voucherNo}
                  </Link>
                </td>
                <td>{fmtDate(v.date, locale)}</td>
                <td>{v.partyName ?? t.common.none}</td>
                <td>{v.description}</td>
                <td>{v.cashBox?.name ?? v.bank?.name}</td>
                <td className="num" dir="ltr">
                  {fmtMoney(v.amount, locale)}
                </td>
                <td>{v.status === "ACTIVE" ? t.finance.active : t.finance.cancelled}</td>
              </tr>
            ))}
            {data.length === 0 && (
              <tr>
                <td colSpan={7} className="py-8 text-center text-stone-400">
                  {t.common.noResults}
                </td>
              </tr>
            )}
          </tbody>
          {type && data.length > 0 && (
            <tfoot>
              <tr>
                <td colSpan={5}>{t.finance.total}</td>
                <td className="num" dir="ltr">
                  {fmtMoney(total, locale)}
                </td>
                <td />
              </tr>
            </tfoot>
          )}
        </table>
        {nextCursor && (
          <Link
            href={`?${new URLSearchParams({ ...sp, cursor: nextCursor } as Record<string, string>)}`}
            className="btn-ghost mt-4"
          >
            {t.finance.more}
          </Link>
        )}
      </div>
    </div>
  );
}
