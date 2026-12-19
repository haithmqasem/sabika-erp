import Link from "next/link";
import { notFound } from "next/navigation";
import QRCode from "qrcode";
import { fill } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { company } from "@/lib/company";
import { db } from "@/lib/db";
import { fmtDate, fmtMoney, fmtWeight } from "@/lib/format";
import { invoiceNo, returnNo } from "@/lib/sales";
import { requireSession } from "@/lib/session";
import { zatcaQrPayload } from "@/lib/zatca";
import { PrintButton } from "./PrintButton";
import { ReturnForm } from "./ReturnForm";

export const dynamic = "force-dynamic";

export default async function InvoicePage({ params }: { params: Promise<{ id: string }> }) {
  await requireSession(["SALES", "ACCOUNTANT"]);
  const { t, locale } = await getI18n();
  const { id } = await params;
  const invoice = await db.salesInvoice.findUnique({
    where: { id },
    include: {
      createdBy: true,
      lines: { include: { returnLine: true }, orderBy: { barcode: "asc" } },
      returns: { orderBy: { number: "asc" }, include: { createdBy: true } },
    },
  });
  if (!invoice) notFound();

  const sellerName = locale === "en" ? company.nameEn : company.nameAr;
  const qr = await QRCode.toDataURL(
    zatcaQrPayload({
      sellerName: company.nameAr,
      vatNumber: company.vatNumber,
      timestamp: invoice.createdAt,
      total: Number(invoice.total),
      vatAmount: Number(invoice.vatAmount),
    }),
    { margin: 1, width: 160 },
  );
  const money = (n: { toString(): string } | number) => fmtMoney(n, locale);
  const openLines = invoice.lines.filter((l) => !l.returnLine);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="no-print flex items-center justify-between">
        <Link href="/sales" className="btn-ghost">
          {t.common.back}
        </Link>
        <div className="flex gap-2">
          <Link href="/sales/new" className="btn-ghost">
            {t.sales.newSale}
          </Link>
          <PrintButton />
        </div>
      </div>

      <article className="card space-y-6">
        <header className="flex items-start justify-between gap-6 border-b pb-4">
          <div>
            <div className="text-gold-700 text-2xl font-bold">{sellerName}</div>
            {company.address && <div className="text-sm text-stone-500">{company.address}</div>}
            <div className="text-sm text-stone-500">
              {t.sales.vatNumber}: <span className="font-mono">{company.vatNumber}</span>
            </div>
          </div>
          <div className="text-end">
            <div className="text-lg font-semibold">{t.sales.invoice}</div>
            <div className="font-mono">{invoiceNo(invoice.number)}</div>
            <div className="text-sm text-stone-500">{fmtDate(invoice.createdAt, locale)}</div>
          </div>
        </header>

        <div className="grid grid-cols-2 gap-4 text-sm md:grid-cols-3">
          <Info k={t.sales.customer} v={invoice.customerName ?? t.common.none} />
          <Info k={t.sales.phone} v={invoice.customerPhone ?? t.common.none} />
          <Info k={t.sales.payment} v={t.sales.methods[invoice.paymentMethod]} />
        </div>

        <table className="table">
          <thead>
            <tr>
              <th>{t.sales.item}</th>
              <th>{t.common.karat}</th>
              <th>{t.sales.netWeight}</th>
              <th>{t.sales.pricePerGram}</th>
              <th>{t.items.goldValue}</th>
              <th>{t.sales.makingAndStones}</th>
              <th>{t.sales.discount}</th>
              <th>{t.sales.vat}</th>
              <th>{t.sales.lineTotal}</th>
            </tr>
          </thead>
          <tbody>
            {invoice.lines.map((l) => (
              <tr key={l.id} className={l.returnLine ? "text-stone-400 line-through" : ""}>
                <td>
                  {l.description}
                  <div className="font-mono text-xs text-stone-500">{l.barcode}</div>
                </td>
                <td>{l.karatName}</td>
                <td>{fmtWeight(l.netWeight, locale)}</td>
                <td>{money(l.pricePerGram)}</td>
                <td>{money(l.goldValue)}</td>
                <td>{money(Number(l.makingValue) + Number(l.stonesValue))}</td>
                <td>{money(l.discount)}</td>
                <td>{Number(l.vatRate) === 0 ? t.sales.zeroRated : money(l.vatAmount)}</td>
                <td className="font-semibold">{money(l.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <footer className="flex items-end justify-between gap-6">
          {/* eslint-disable-next-line @next/next/no-img-element -- صورة QR مولدة محلياً بصيغة data URL */}
          <img src={qr} alt="ZATCA QR" className="size-36" />
          <dl className="w-72 space-y-1 text-sm">
            <Row k={t.sales.subtotal} v={money(invoice.subtotal)} />
            <Row k={t.sales.discount} v={money(invoice.discount)} />
            <Row k={fill(t.sales.vatN, { rate: company.vatRate * 100 })} v={money(invoice.vatAmount)} />
            <div className="text-gold-700 flex justify-between border-t pt-2 text-lg font-bold">
              <dt>{t.sales.grandTotal}</dt>
              <dd>
                {money(invoice.total)} {t.common.sar}
              </dd>
            </div>
          </dl>
        </footer>
        <p className="text-center text-sm text-stone-500">{t.sales.thanks}</p>
      </article>

      {invoice.returns.length > 0 && (
        <div className="card no-print">
          <h2 className="mb-3 font-semibold">{t.sales.returnsTitle}</h2>
          <table className="table">
            <tbody>
              {invoice.returns.map((r) => (
                <tr key={r.id}>
                  <td className="font-mono">{returnNo(r.number)}</td>
                  <td>{fmtDate(r.createdAt, locale)}</td>
                  <td>{r.reason ?? t.common.none}</td>
                  <td className="font-semibold text-red-600">-{money(r.total)}</td>
                  <td>{r.createdBy.name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {openLines.length > 0 && (
        <ReturnForm
          invoiceId={invoice.id}
          lines={openLines.map((l) => ({
            id: l.id,
            barcode: l.barcode,
            description: l.description,
            total: l.total.toString(),
          }))}
        />
      )}
    </div>
  );
}

function Info({ k, v }: { k: string; v: string }) {
  return (
    <div>
      <div className="text-stone-500">{k}</div>
      <div className="font-semibold">{v}</div>
    </div>
  );
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between">
      <dt className="text-stone-500">{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}
