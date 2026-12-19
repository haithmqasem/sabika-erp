"use client";

import { useState, useTransition } from "react";
import { FormError } from "@/components/FormError";
import { fill } from "@/i18n";
import { useI18n } from "@/i18n/client";
import { fmtMoney, fmtWeight } from "@/lib/format";
import { pricePurchaseLine, sumPurchase, type Settlement } from "@/lib/purchases";
import type { ErrorCode } from "@/server/errors";
import { submitPurchase } from "../actions";

type Option = { id: string; name: string };
type Karat = Option & { purity: number; pricePerGram: number | null };
type Props = {
  suppliers: Option[];
  warehouses: Option[];
  categories: (Option & { zeroRated: boolean })[];
  karats: Karat[];
  vatRate: number;
};

type NumField = "grossWeight" | "stoneWeight" | "pricePerGram" | "makingCost" | "stonesCost" | "makingCharge";
type Line = { key: number; name: string; categoryId: string; karatId: string; barcode: string } & Record<
  NumField,
  string
>;

const num = (v: string) => (v.trim() === "" ? 0 : Number(v));

export function PurchaseClient({ suppliers, warehouses, categories, karats, vatRate }: Props) {
  const { t, locale } = useI18n();
  const blank = (key: number): Line => ({
    key,
    name: "",
    categoryId: "", // بلا افتراضي: التصنيف يحدد الضريبة (السبائك معفاة)
    karatId: "",
    barcode: "",
    grossWeight: "",
    stoneWeight: "",
    pricePerGram: "",
    makingCost: "",
    stonesCost: "",
    makingCharge: "",
  });
  const [lines, setLines] = useState<Line[]>([blank(1)]);
  const [settlement, setSettlement] = useState<Settlement>("CASH");
  const [error, setError] = useState<{ error: ErrorCode; vars?: Record<string, string> } | null>(null);
  const [saving, startSave] = useTransition();
  const money = (n: number) => fmtMoney(n, locale);
  const grams = (n: number) => fmtWeight(n, locale);

  const update = (i: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  // اختيار العيار يملأ سعر الجرام بسعر اليوم، ويبقى قابلاً للتعديل
  const pickKarat = (i: number, karatId: string) => {
    const k = karats.find((x) => x.id === karatId);
    update(i, { karatId, pricePerGram: k?.pricePerGram ? String(k.pricePerGram) : "" });
  };

  const priced = lines.map((l) => {
    const karat = karats.find((k) => k.id === l.karatId);
    const category = categories.find((c) => c.id === l.categoryId);
    if (!karat || !category || num(l.grossWeight) <= 0 || num(l.pricePerGram) <= 0) return null;
    try {
      return pricePurchaseLine({
        grossWeight: num(l.grossWeight),
        stoneWeight: num(l.stoneWeight),
        purity: karat.purity,
        pricePerGram: num(l.pricePerGram),
        makingCost: num(l.makingCost),
        stonesCost: num(l.stonesCost),
        vatRate: category.zeroRated ? 0 : vatRate,
        settlement,
      });
    } catch {
      return null;
    }
  });
  const totals = sumPurchase(priced.filter((p) => p !== null));

  function save(form: FormData) {
    startSave(async () => {
      const res = await submitPurchase({
        supplierId: String(form.get("supplierId") ?? ""),
        supplierRef: String(form.get("supplierRef") ?? ""),
        warehouseId: String(form.get("warehouseId") ?? ""),
        notes: String(form.get("notes") ?? ""),
        settlement,
        lines: lines.map((l) => ({
          name: l.name,
          categoryId: l.categoryId,
          karatId: l.karatId,
          barcode: l.barcode || undefined,
          grossWeight: num(l.grossWeight),
          stoneWeight: num(l.stoneWeight),
          pricePerGram: num(l.pricePerGram) || undefined,
          makingCost: num(l.makingCost),
          stonesCost: num(l.stonesCost),
          makingCharge: num(l.makingCharge),
        })),
      });
      if (res) setError(res);
    });
  }

  const cell = (i: number, f: NumField, step = "0.01") => (
    <input
      className="input min-w-20 px-2"
      type="number"
      step={step}
      min="0"
      value={lines[i][f]}
      onChange={(e) => update(i, { [f]: e.target.value })}
    />
  );

  return (
    <form action={save} className="space-y-4">
      <Header suppliers={suppliers} warehouses={warehouses} settlement={settlement} onSettlement={setSettlement} />

      <div className="card overflow-x-auto">
        <h2 className="mb-3 font-semibold">{t.purchases.lines}</h2>
        <table className="table text-sm">
          <thead>
            <tr>
              <th>{t.common.name} *</th>
              <th>{t.common.category}</th>
              <th>{t.common.karat}</th>
              <th>{t.common.grossWeight}</th>
              <th>{t.items.stoneWeight}</th>
              <th>{t.purchases.goldRate}</th>
              <th>{t.purchases.makingCost}</th>
              <th>{t.purchases.stonesCost}</th>
              <th>{t.purchases.sellMaking}</th>
              <th>{t.common.barcode}</th>
              <th>{t.purchases.net}</th>
              <th>{t.purchases.total}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={l.key} data-testid="purchase-line">
                <td>
                  <input
                    className="input min-w-32 px-2"
                    name={`name_${i}`}
                    value={l.name}
                    onChange={(e) => update(i, { name: e.target.value })}
                  />
                </td>
                <td>
                  <select
                    className="input min-w-28 px-2"
                    name={`category_${i}`}
                    value={l.categoryId}
                    onChange={(e) => update(i, { categoryId: e.target.value })}
                  >
                    <option value="">{t.common.choose}</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td>
                  <select
                    className="input min-w-20 px-2"
                    name={`karat_${i}`}
                    value={l.karatId}
                    onChange={(e) => pickKarat(i, e.target.value)}
                  >
                    <option value="">{t.common.choose}</option>
                    {karats.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.name}
                      </option>
                    ))}
                  </select>
                </td>
                <td>{cell(i, "grossWeight", "0.001")}</td>
                <td>{cell(i, "stoneWeight", "0.001")}</td>
                <td>{cell(i, "pricePerGram")}</td>
                <td>{cell(i, "makingCost")}</td>
                <td>{cell(i, "stonesCost")}</td>
                <td>{cell(i, "makingCharge")}</td>
                <td>
                  <input
                    className="input min-w-28 px-2 font-mono"
                    value={l.barcode}
                    placeholder="auto"
                    onChange={(e) => update(i, { barcode: e.target.value })}
                  />
                </td>
                <td className="whitespace-nowrap">{priced[i] ? grams(priced[i].netWeight) : t.common.none}</td>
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
            ))}
          </tbody>
        </table>
        <button
          type="button"
          className="btn-ghost mt-3"
          onClick={() => setLines((ls) => [...ls, blank(Math.max(...ls.map((l) => l.key)) + 1)])}
        >
          {t.purchases.addLine}
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="card">
          <label className="label">{t.common.notes}</label>
          <textarea className="input" name="notes" rows={4} />
        </div>
        <Totals totals={totals} byWeight={settlement === "WEIGHT"} error={error} saving={saving} />
      </div>
    </form>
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

function Totals({
  totals,
  byWeight,
  error,
  saving,
}: {
  totals: ReturnType<typeof sumPurchase>;
  byWeight: boolean;
  error: { error: ErrorCode; vars?: Record<string, string> } | null;
  saving: boolean;
}) {
  const { t, locale } = useI18n();
  const money = (n: number) => fmtMoney(n, locale);
  const grams = (n: number) => fmtWeight(n, locale);
  const settlement = byWeight ? "WEIGHT" : "CASH";
  return (
    <div className="card space-y-1 text-sm">
      <Row k={t.purchases.goldValue} v={money(totals.goldValue)} />
      <Row k={t.purchases.makingValue} v={money(totals.makingValue)} />
      <Row k={t.purchases.stonesValue} v={money(totals.stonesValue)} />
      <Row k={t.purchases.vat} v={money(totals.vat)} />
      <Row k={t.purchases.total} v={money(totals.total)} />
      <div className="text-gold-700 flex justify-between border-t pt-2 text-lg font-bold">
        <dt>{t.purchases.cashDue}</dt>
        <dd>
          {money(totals.cashDue)} {t.common.sar}
        </dd>
      </div>
      {settlement === "WEIGHT" && (
        <div className="text-gold-700 flex justify-between text-lg font-bold">
          <dt>{t.purchases.goldDue}</dt>
          <dd>{fill(t.suppliers.pureGrams, { n: grams(totals.goldDue) })}</dd>
        </div>
      )}
      <FormError result={error} className="mt-2" />
      <button className="btn mt-3 w-full py-3 text-base" disabled={saving}>
        {saving ? t.common.saving : t.purchases.save}
      </button>
    </div>
  );
}

function Header({
  suppliers,
  warehouses,
  settlement,
  onSettlement: setSettlement,
}: {
  suppliers: Option[];
  warehouses: Option[];
  settlement: Settlement;
  onSettlement: (s: Settlement) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="card grid gap-4 md:grid-cols-4">
      <div>
        <label className="label">{t.purchases.supplier} *</label>
        <select className="input" name="supplierId" required defaultValue="">
          <option value="" disabled>
            {t.common.choose}
          </option>
          {suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">{t.purchases.supplierRef}</label>
        <input className="input" name="supplierRef" />
      </div>
      <div>
        <label className="label">{t.purchases.receiveTo}</label>
        <select className="input" name="warehouseId" defaultValue={warehouses[0]?.id}>
          {warehouses.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <div className="label">{t.purchases.settlement}</div>
        <div className="grid grid-cols-2 gap-2">
          {(["CASH", "WEIGHT"] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSettlement(s)}
              className={`rounded-lg border px-2 py-2 text-sm ${settlement === s ? "border-gold-600 bg-gold-50 text-gold-700 font-semibold" : "border-stone-300"}`}
            >
              {t.purchases.settlements[s]}
            </button>
          ))}
        </div>
      </div>
      {settlement === "WEIGHT" && <p className="text-xs text-stone-500 md:col-span-4">{t.purchases.settlementHint}</p>}
    </div>
  );
}
