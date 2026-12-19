"use client";

import { useRef, useState, useTransition } from "react";
import type { PaymentMethod } from "@prisma/client";
import { fill } from "@/i18n";
import { useI18n } from "@/i18n/client";
import { fmtMoney, fmtWeight } from "@/lib/format";
import { finalizeLine, sumLines } from "@/lib/pricing";
import { FormError } from "@/components/FormError";
import type { ErrorCode } from "@/server/errors";
import { checkout as submitSale, lookupItem, type CartLine } from "../actions";

type SaleError = { error: ErrorCode; vars?: Record<string, string> };

const METHODS: PaymentMethod[] = ["CASH", "CARD", "TRANSFER", "CREDIT"];

export function PosClient({ maxDiscountPct }: { maxDiscountPct: number }) {
  const { t, locale } = useI18n();
  const [cart, setCart] = useState<(CartLine & { discount: string })[]>([]);
  const [error, setError] = useState<SaleError | null>(null);
  const [payment, setPayment] = useState<PaymentMethod>("CASH");
  const [looking, startLookup] = useTransition();
  const [saving, startSave] = useTransition();
  const scanRef = useRef<HTMLInputElement>(null);
  const money = (n: number) => fmtMoney(n, locale);
  const showError = (e: SaleError) => setError(e);

  // تسعير كل سطر مع خصمه (للعرض فقط، والخادم يعيد الحساب عند الحفظ)
  const priced = cart.map((l) => {
    try {
      return finalizeLine({
        goldValue: l.goldValue,
        making: l.making,
        stonesValue: l.stonesValue,
        discount: Number(l.discount) || 0,
        vatRate: l.vatRate,
      });
    } catch {
      return null; // خصم أكبر من المصنعية
    }
  });
  const invalid = priced.some((p) => p === null) || cart.some((l) => (Number(l.discount) || 0) > l.maxDiscount);
  const totals = sumLines(priced.filter((p) => p !== null));

  function scan(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const code = scanRef.current?.value.trim();
    if (!code) return;
    if (cart.some((l) => l.barcode.toUpperCase() === code.toUpperCase())) return showError({ error: "alreadyInCart" });
    startLookup(async () => {
      const res = await lookupItem(code);
      if (!res.ok) return showError(res);
      setError(null);
      setCart((c) => [...c, { ...res.data, discount: "" }]);
      if (scanRef.current) scanRef.current.value = "";
      scanRef.current?.focus();
    });
  }

  function checkout(form: FormData) {
    if (cart.length === 0) return showError({ error: "emptyCart" });
    if (invalid) return showError({ error: "discountOverLimit", vars: { max: String(maxDiscountPct) } });
    startSave(async () => {
      const res = await submitSale({
        lines: cart.map((l) => ({ itemId: l.itemId, discount: Number(l.discount) || 0 })),
        customerName: String(form.get("customerName") ?? ""),
        customerPhone: String(form.get("customerPhone") ?? ""),
        paymentMethod: payment,
        notes: String(form.get("notes") ?? ""),
      });
      if (res) showError(res);
    });
  }

  return (
    <div className="grid gap-6 xl:grid-cols-3">
      <div className="space-y-4 xl:col-span-2">
        <form onSubmit={scan} className="card flex gap-3">
          <input ref={scanRef} className="input font-mono text-lg" placeholder={t.sales.scanPlaceholder} autoFocus />
          <button className="btn" disabled={looking}>
            {t.sales.add}
          </button>
        </form>
        <FormError result={error} className="p-3" />

        <div className="card">
          <table className="table">
            <thead>
              <tr>
                <th>{t.sales.item}</th>
                <th>{t.common.karat}</th>
                <th>{t.sales.netWeight}</th>
                <th>{t.items.goldValue}</th>
                <th>{t.items.making}</th>
                <th>{t.sales.discount}</th>
                <th>{t.sales.vat}</th>
                <th>{t.sales.lineTotal}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {cart.map((l, i) => (
                <tr key={l.itemId}>
                  <td>
                    <div className="font-semibold">{l.name}</div>
                    <div className="font-mono text-xs text-stone-500">{l.barcode}</div>
                  </td>
                  <td>{l.karat}</td>
                  <td>{fmtWeight(l.netWeight, locale)}</td>
                  <td>{money(l.goldValue)}</td>
                  <td>{money(l.making)}</td>
                  <td>
                    <input
                      className={`input w-24 ${priced[i] && (Number(l.discount) || 0) <= l.maxDiscount ? "" : "border-red-500"}`}
                      max={l.maxDiscount}
                      disabled={l.maxDiscount === 0}
                      title={`≤ ${fmtMoney(l.maxDiscount, locale)}`}
                      type="number"
                      min="0"
                      step="0.01"
                      value={l.discount}
                      onChange={(e) =>
                        setCart((c) => c.map((x, j) => (j === i ? { ...x, discount: e.target.value } : x)))
                      }
                    />
                  </td>
                  <td>{priced[i] ? (l.vatRate === 0 ? t.sales.zeroRated : money(priced[i].vat)) : t.common.none}</td>
                  <td className="font-semibold">{priced[i] ? money(priced[i].total) : t.common.none}</td>
                  <td>
                    <button
                      type="button"
                      className="text-sm text-red-600 hover:underline"
                      onClick={() => setCart((c) => c.filter((_, j) => j !== i))}
                    >
                      {t.sales.remove}
                    </button>
                  </td>
                </tr>
              ))}
              {cart.length > 0 && maxDiscountPct > 0 && (
                <tr>
                  <td colSpan={9} className="text-xs text-stone-500">
                    {fill(t.sales.maxDiscount, { pct: maxDiscountPct })}
                  </td>
                </tr>
              )}
              {cart.length === 0 && (
                <tr>
                  <td colSpan={9} className="py-10 text-center text-stone-400">
                    {t.sales.cartEmpty}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <form action={checkout} className="card h-fit space-y-4">
        <h2 className="font-semibold">{t.sales.customer}</h2>
        <input className="input" name="customerName" placeholder={t.sales.customerName} />
        <input className="input" name="customerPhone" placeholder={t.sales.phone} inputMode="tel" />
        <div>
          <div className="label">{t.sales.payment}</div>
          <div className="grid grid-cols-2 gap-2">
            {METHODS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setPayment(m)}
                className={`rounded-lg border px-2 py-2 text-sm ${payment === m ? "border-gold-600 bg-gold-50 text-gold-700 font-semibold" : "border-stone-300"}`}
              >
                {t.sales.methods[m]}
              </button>
            ))}
          </div>
        </div>
        <textarea className="input" name="notes" rows={2} placeholder={t.common.notes} />
        <dl className="space-y-1 border-t pt-3 text-sm">
          <Row k={t.sales.subtotal} v={money(totals.subtotal)} />
          <Row k={t.sales.discount} v={money(totals.discount)} />
          <Row k={t.sales.vat} v={money(totals.vat)} />
          <div className="text-gold-700 flex justify-between pt-2 text-xl font-bold">
            <dt>{t.sales.grandTotal}</dt>
            <dd>
              {money(totals.total)} {t.common.sar}
            </dd>
          </div>
        </dl>
        <button className="btn w-full py-3 text-base" disabled={saving || cart.length === 0}>
          {saving ? t.sales.processing : t.sales.checkout}
        </button>
      </form>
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
