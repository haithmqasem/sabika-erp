import Link from "next/link";
import { notFound } from "next/navigation";
import { fill } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { company } from "@/lib/company";
import { fmtDate, fmtMoney, fmtWeight } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requirePage } from "@/server/auth";
import { AppError } from "@/server/errors";
import { getScrapPurchase } from "@/server/services/scrap";
import { PrintButton } from "../../sales/[id]/PrintButton";
import { CancelScrapForm } from "./CancelScrapForm";

export const dynamic = "force-dynamic";

export default async function ScrapReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePage("scrap.view", "scrap.buy");
  const { t, locale } = await getI18n();
  const { id } = await params;
  const s = await getScrapPurchase(actor, id).catch((e) => {
    if (e instanceof AppError && e.status === 404) notFound();
    if (e instanceof AppError && e.status === 403) notFound();
    throw e;
  });
  const money = (n: number) => fmtMoney(n, locale);
  const grams = (n: number) => fmtWeight(n, locale);

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="no-print flex justify-between">
        <Link href="/scrap" className="btn-ghost">
          {t.common.back}
        </Link>
        <PrintButton />
      </div>

      {s.status === "CANCELLED" && (
        <div className="rounded-lg bg-red-50 p-3 text-red-700">
          {t.scrap.cancelled} ·{" "}
          {fill(t.scrap.cancelledBy, { name: s.cancelledBy?.name ?? "", reason: s.cancelReason ?? "" })}
        </div>
      )}

      <div className="card space-y-5">
        <div className="flex items-start justify-between border-b pb-4">
          <div>
            <div className="text-xl font-bold">{locale === "ar" ? company.nameAr : company.nameEn}</div>
            {company.address && <div className="text-sm text-stone-500">{company.address}</div>}
          </div>
          <div className="text-end">
            <div className="text-lg font-semibold">{t.scrap.receipt}</div>
            <div className="font-mono">{s.scrapNo}</div>
            <div className="text-sm text-stone-500">{fmtDate(s.createdAt, locale)}</div>
          </div>
        </div>

        <div className="grid gap-3 text-sm md:grid-cols-3">
          <Info k={t.scrap.seller} v={s.customer.name} />
          <Info k={t.scrap.idNumber} v={s.customer.idNumber} mono />
          <Info k={t.scrap.phone} v={s.customer.phone ?? t.common.none} mono />
        </div>

        <table className="table text-sm">
          <thead>
            <tr>
              <th>{t.common.karat}</th>
              <th>{t.scrap.description}</th>
              <th>{t.common.grossWeight}</th>
              <th>{t.scrap.impurities}</th>
              <th>{t.scrap.net}</th>
              <th>{t.scrap.price}</th>
              <th>{t.scrap.lineTotal}</th>
            </tr>
          </thead>
          <tbody>
            {s.lines.map((l) => (
              <tr key={l.id}>
                <td>{l.karat}</td>
                <td>{l.description ?? t.common.none}</td>
                <td>{grams(l.grossWeight)}</td>
                <td>{grams(l.stoneWeight)}</td>
                <td>{grams(l.netWeight)}</td>
                <td>
                  {money(l.pricePerGram)}
                  {l.pricePerGram !== l.listPrice && (
                    <span className="no-print ms-1 text-xs text-amber-600">({t.scrap.priceChanged})</span>
                  )}
                </td>
                <td className="font-semibold">{money(l.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="flex items-center justify-between border-t pt-3">
          <span className="text-sm text-stone-500">
            {t.scrap.payment}: {t.sales.methods[s.paymentMethod]} · {grams(s.totalWeight)} {t.common.gram}
          </span>
          <span className="text-gold-700 text-2xl font-bold">
            {money(s.total)} {t.common.sar}
          </span>
        </div>
        <p className="text-xs text-stone-500">{t.scrap.noVat}</p>
        <p className="rounded-lg bg-stone-50 p-3 text-sm">{t.scrap.declaration}</p>
        <div className="grid grid-cols-2 gap-8 pt-8 text-sm">
          <div className="border-t pt-2 text-center">{t.scrap.sellerSign}</div>
          <div className="border-t pt-2 text-center">
            {t.scrap.cashierSign} · {s.createdBy.name}
          </div>
        </div>
      </div>

      {s.status === "ACTIVE" && can(actor, "scrap.cancel") && <CancelScrapForm id={s.id} />}
    </div>
  );
}

function Info({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  return (
    <div>
      <div className="text-stone-500">{k}</div>
      <div className={`font-semibold ${mono ? "font-mono" : ""}`} dir={mono ? "ltr" : undefined}>
        {v}
      </div>
    </div>
  );
}
