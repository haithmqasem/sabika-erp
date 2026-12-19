import { notFound } from "next/navigation";
import { getI18n } from "@/i18n/server";
import { company } from "@/lib/company";
import { fmtDate, fmtMoney } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requirePage } from "@/server/auth";
import { AppError } from "@/server/errors";
import { getVoucher } from "@/server/services/vouchers";
import { ReasonForm } from "@/components/ReasonForm";
import { PrintButton } from "@/components/PrintButton";
import { cancelVoucherAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function VoucherPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePage("vouchers.view");
  const { t, locale } = await getI18n();
  const { id } = await params;
  const v = await getVoucher(actor, id).catch((e) => {
    if (e instanceof AppError && e.status === 404) notFound();
    throw e;
  });
  const receipt = v.type === "RECEIPT";
  const row = (label: string, value: React.ReactNode) => (
    <div className="flex gap-3 border-b border-dashed border-stone-200 py-2">
      <span className="w-40 shrink-0 text-stone-500">{label}</span>
      <span className="font-semibold">{value}</span>
    </div>
  );
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="no-print flex justify-end gap-2">
        <PrintButton />
      </div>
      <div className="card space-y-4" data-testid="voucher">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-lg font-bold">{locale === "en" ? company.nameEn : company.nameAr}</div>
            <div className="text-xs text-stone-500">{company.vatNumber}</div>
          </div>
          <div className="text-end">
            <div className="text-2xl font-bold">{t.vouchersUi[v.type]}</div>
            <div className="font-mono">{v.voucherNo}</div>
            <div className="text-sm text-stone-500">{fmtDate(v.date, locale)}</div>
          </div>
        </div>
        {v.status === "CANCELLED" && (
          <div className="rounded-lg bg-red-50 p-3 text-red-700">
            {t.finance.cancelled} · {v.cancelReason}
          </div>
        )}
        <div className="bg-gold-50 rounded-lg p-4 text-center text-3xl font-bold" dir="ltr">
          {fmtMoney(v.amount, locale)} {t.common.sar}
        </div>
        <div>
          {row(receipt ? t.vouchersUi.receivedFrom : t.vouchersUi.paidTo, v.partyName ?? t.common.none)}
          {v.account &&
            row(t.finance.account, `${v.account.code} · ${(locale === "en" && v.account.nameEn) || v.account.name}`)}
          {row(t.vouchersUi.forReason, v.description)}
          {row(t.vouchersUi.moneyFrom, v.cashBox?.name ?? v.bank?.name)}
          {v.reference && row(t.vouchersUi.reference, v.reference)}
          {v.branch && row(t.finance.branch, v.branch.name)}
        </div>
        <div className="grid grid-cols-2 gap-8 pt-10 text-center text-sm text-stone-500">
          <div className="border-t border-stone-300 pt-2">
            {t.vouchersUi.accountant}: {v.createdBy.name}
          </div>
          <div className="border-t border-stone-300 pt-2">
            {t.vouchersUi.receiver} / {t.vouchersUi.signature}
          </div>
        </div>
      </div>
      {v.status === "ACTIVE" && can(actor, "vouchers.cancel") && (
        <ReasonForm
          action={cancelVoucherAction.bind(null, v.id)}
          label={t.vouchersUi.cancelReason}
          button={t.vouchersUi.cancel}
          confirmText={`${t.vouchersUi.cancel} ${v.voucherNo}؟`}
        />
      )}
    </div>
  );
}
