"use client";

import { useState, useTransition } from "react";
import type { PaymentMethod } from "@prisma/client";
import { FormError } from "@/components/FormError";
import { fill } from "@/i18n";
import { useI18n } from "@/i18n/client";
import { fmtMoney, fmtWeight } from "@/lib/format";
import { round2 } from "@/lib/pricing";
import { priceScrapLine, round3 } from "@/lib/purchases";
import type { ErrorCode } from "@/server/errors";
import { submitScrap } from "../actions";

type Karat = { id: string; name: string; purity: number; buyPricePerGram: number | null };
type Props = { warehouses: { id: string; name: string }[]; karats: Karat[]; canOverride: boolean };
type Line = {
  key: number;
  karatId: string;
  description: string;
  grossWeight: string;
  stoneWeight: string;
  price: string;
};

const METHODS: PaymentMethod[] = ["CASH", "CARD", "TRANSFER"];
const num = (v: string) => (v.trim() === "" ? 0 : Number(v));

export function ScrapClient({ warehouses, karats, canOverride }: Props) {
  const { t, locale } = useI18n();
  const blank = (key: number): Line => ({
    key,
    karatId: "",
    description: "",
    grossWeight: "",
    stoneWeight: "",
    price: "",
  });
  const [lines, setLines] = useState<Line[]>([blank(1)]);
  const [payment, setPayment] = useState<PaymentMethod>("CASH");
  const [error, setError] = useState<{ error: ErrorCode; vars?: Record<string, string> } | null>(null);
  const [saving, startSave] = useTransition();
  const money = (n: number) => fmtMoney(n, locale);

  const update = (i: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  // السعر المعتمد يُملأ تلقائياً عند اختيار العيار؛ ويُعدَّل فقط بصلاحية تغيير السعر
  const pickKarat = (i: number, karatId: string) => {
    const k = karats.find((x) => x.id === karatId);
    update(i, { karatId, price: k?.buyPricePerGram ? String(k.buyPricePerGram) : "" });
  };

  const priced = lines.map((l) => {
    const k = karats.find((x) => x.id === l.karatId);
    if (!k || num(l.grossWeight) <= 0 || num(l.price) <= 0 || num(l.stoneWeight) >= num(l.grossWeight)) return null;
    return priceScrapLine({
      grossWeight: num(l.grossWeight),
      stoneWeight: num(l.stoneWeight),
      purity: k.purity,
      pricePerGram: num(l.price),
    });
  });
  const total = round2(priced.reduce((a, p) => a + (p?.total ?? 0), 0));
  const weight = round3(priced.reduce((a, p) => a + (p?.netWeight ?? 0), 0));

  function save(form: FormData) {
    startSave(async () => {
      const res = await submitScrap({
        customerName: String(form.get("customerName") ?? ""),
        customerIdNumber: String(form.get("customerIdNumber") ?? ""),
        customerPhone: String(form.get("customerPhone") ?? "") || undefined,
        warehouseId: String(form.get("warehouseId") ?? ""),
        notes: String(form.get("notes") ?? "") || undefined,
        paymentMethod: payment,
        lines: lines.map((l) => {
          const k = karats.find((x) => x.id === l.karatId);
          const changed = canOverride && num(l.price) > 0 && num(l.price) !== k?.buyPricePerGram;
          return {
            karatId: l.karatId,
            description: l.description || undefined,
            grossWeight: num(l.grossWeight),
            stoneWeight: num(l.stoneWeight),
            ...(changed && { pricePerGram: num(l.price) }),
          };
        }),
      });
      if (res) setError(res);
    });
  }

  return (
    <form action={save} className="grid gap-6 xl:grid-cols-3">
      <div className="space-y-4 xl:col-span-2">
        <div className="card overflow-x-auto">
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
                <th />
              </tr>
            </thead>
            <tbody>
              {lines.map((l, i) => {
                const k = karats.find((x) => x.id === l.karatId);
                const changed = k && num(l.price) !== k.buyPricePerGram;
                return (
                  <tr key={l.key} data-testid="scrap-line">
                    <td>
                      <select
                        className="input min-w-20 px-2"
                        name={`karat_${i}`}
                        value={l.karatId}
                        onChange={(e) => pickKarat(i, e.target.value)}
                      >
                        <option value="">{t.common.choose}</option>
                        {karats.map((x) => (
                          <option key={x.id} value={x.id}>
                            {x.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input
                        className="input min-w-28 px-2"
                        value={l.description}
                        onChange={(e) => update(i, { description: e.target.value })}
                      />
                    </td>
                    <td>
                      <input
                        className="input min-w-20 px-2"
                        name={`gross_${i}`}
                        type="number"
                        step="0.001"
                        min="0"
                        value={l.grossWeight}
                        onChange={(e) => update(i, { grossWeight: e.target.value })}
                      />
                    </td>
                    <td>
                      <input
                        className="input min-w-20 px-2"
                        type="number"
                        step="0.001"
                        min="0"
                        value={l.stoneWeight}
                        onChange={(e) => update(i, { stoneWeight: e.target.value })}
                      />
                    </td>
                    <td className="whitespace-nowrap">
                      {priced[i] ? fmtWeight(priced[i].netWeight, locale) : t.common.none}
                    </td>
                    <td>
                      <input
                        className={`input min-w-24 px-2 disabled:bg-stone-100 ${changed ? "border-amber-500" : ""}`}
                        name={`price_${i}`}
                        type="number"
                        step="0.01"
                        min="0"
                        value={l.price}
                        disabled={!canOverride}
                        onChange={(e) => update(i, { price: e.target.value })}
                      />
                      {k && (
                        <div className="text-xs text-stone-500">
                          {k.buyPricePerGram
                            ? fill(t.scrap.listPrice, { price: money(k.buyPricePerGram) })
                            : fill(t.errors.noScrapPrice, { karat: k.name })}
                        </div>
                      )}
                    </td>
                    <td className="font-semibold whitespace-nowrap">
                      {priced[i] ? money(priced[i].total) : t.common.none}
                    </td>
                    <td>
                      {lines.length > 1 && (
                        <button
                          type="button"
                          className="text-red-600 hover:underline"
                          onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))}
                        >
                          {t.purchases.removeLine}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <button
            type="button"
            className="btn-ghost mt-3"
            onClick={() => setLines((ls) => [...ls, blank(Math.max(...ls.map((l) => l.key)) + 1)])}
          >
            {t.scrap.addLine}
          </button>
        </div>
        <p className="text-xs text-stone-500">{t.scrap.noVat}</p>
      </div>

      <SellerPanel
        warehouses={warehouses}
        payment={payment}
        onPayment={setPayment}
        weight={weight}
        total={total}
        error={error}
        saving={saving}
      />
    </form>
  );
}

function SellerPanel({
  warehouses,
  payment,
  onPayment: setPayment,
  weight,
  total,
  error,
  saving,
}: {
  warehouses: Props["warehouses"];
  payment: PaymentMethod;
  onPayment: (m: PaymentMethod) => void;
  weight: number;
  total: number;
  error: { error: ErrorCode; vars?: Record<string, string> } | null;
  saving: boolean;
}) {
  const { t, locale } = useI18n();
  const money = (n: number) => fmtMoney(n, locale);
  return (
    <div className="card h-fit space-y-3">
      <h2 className="font-semibold">{t.scrap.seller}</h2>
      <input className="input" name="customerName" placeholder={t.scrap.sellerName} required />
      <div>
        <input className="input" name="customerIdNumber" placeholder={t.scrap.idNumber} required dir="ltr" />
        <p className="mt-1 text-xs text-stone-500">{t.scrap.idHint}</p>
      </div>
      <input className="input" name="customerPhone" placeholder={t.scrap.phone} inputMode="tel" dir="ltr" />
      <div>
        <label className="label">{t.common.warehouse}</label>
        <select className="input" name="warehouseId" defaultValue={warehouses[0]?.id}>
          {warehouses.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <div className="label">{t.scrap.payment}</div>
        <div className="grid grid-cols-3 gap-2">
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
      <div className="flex justify-between border-t pt-3 text-sm">
        <span className="text-stone-500">{t.scrap.weight}</span>
        <span>
          {fmtWeight(weight, locale)} {t.common.gram}
        </span>
      </div>
      <div className="text-gold-700 flex justify-between text-xl font-bold">
        <span>{t.scrap.totalPaid}</span>
        <span data-testid="scrap-total">
          {money(total)} {t.common.sar}
        </span>
      </div>
      <FormError result={error} />
      <button className="btn w-full py-3 text-base" disabled={saving}>
        {saving ? t.common.saving : t.scrap.save}
      </button>
    </div>
  );
}
