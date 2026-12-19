"use client";

import { useActionState, useState } from "react";
import { fill } from "@/i18n";
import { useI18n } from "@/i18n/client";
import { fmtMoney, fmtWeight } from "@/lib/format";
import { priceItem } from "@/lib/pricing";
import { createItem } from "../actions";

type Opt = { id: string; name: string };
type Props = { categories: Opt[]; warehouses: Opt[]; karats: (Opt & { pricePerGram: number | null })[] };

export function ItemForm({ categories, warehouses, karats }: Props) {
  const { t, locale } = useI18n();
  const [error, action, pending] = useActionState(createItem, undefined);
  const [v, setV] = useState({ karatId: "", grossWeight: "", stoneWeight: "", makingCharge: "", stonesValue: "" });
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setV({ ...v, [k]: e.target.value });

  const price = karats.find((k) => k.id === v.karatId)?.pricePerGram;
  const gross = Number(v.grossWeight);
  const stone = Number(v.stoneWeight) || 0;
  const preview =
    price && gross > 0 && stone < gross
      ? priceItem({
          grossWeight: gross,
          stoneWeight: stone,
          makingCharge: Number(v.makingCharge) || 0,
          stonesValue: Number(v.stonesValue) || 0,
          pricePerGram: price,
        })
      : null;
  const money = (n: number) => fmtMoney(n, locale);

  return (
    <form action={action} className="grid gap-6 lg:grid-cols-3">
      <div className="card grid gap-4 md:grid-cols-2 lg:col-span-2">
        <Field label={t.items.itemName}>
          <input className="input" name="name" required />
        </Field>
        <Field label={t.items.barcodeAuto}>
          <input className="input font-mono" name="barcode" />
        </Field>
        <Field label={`${t.common.category} *`}>
          <select className="input" name="categoryId" required defaultValue="">
            <option value="">{t.common.choose}</option>
            {categories.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label={`${t.common.karat} *`}>
          <select className="input" name="karatId" required value={v.karatId} onChange={set("karatId")}>
            <option value="">{t.common.choose}</option>
            {karats.map((k) => (
              <option key={k.id} value={k.id}>
                {fill(t.common.karatN, { n: k.name })}
              </option>
            ))}
          </select>
        </Field>
        <Field label={`${t.common.warehouse} *`}>
          <select className="input" name="warehouseId" required defaultValue={warehouses[0]?.id}>
            {warehouses.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </Field>
        <Num
          label={`${t.common.grossWeight} (${t.common.gram}) *`}
          name="grossWeight"
          step="0.001"
          value={v.grossWeight}
          onChange={set("grossWeight")}
          required
        />
        <Num
          label={`${t.items.stoneWeight} (${t.common.gram})`}
          name="stoneWeight"
          step="0.001"
          value={v.stoneWeight}
          onChange={set("stoneWeight")}
        />
        <Num
          label={`${t.items.makingPerGram} (${t.common.sar})`}
          name="makingCharge"
          step="0.01"
          value={v.makingCharge}
          onChange={set("makingCharge")}
        />
        <Num
          label={`${t.items.stonesValue} (${t.common.sar})`}
          name="stonesValue"
          step="0.01"
          value={v.stonesValue}
          onChange={set("stonesValue")}
        />
        <Num label={`${t.items.cost} (${t.common.sar})`} name="costPrice" step="0.01" />
        <div className="md:col-span-2">
          <label className="label">{t.common.notes}</label>
          <textarea className="input" name="notes" rows={2} />
        </div>
        {error && (
          <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700 md:col-span-2">{t.items.errors[error]}</p>
        )}
        <button className="btn md:col-span-2" disabled={pending}>
          {pending ? t.common.saving : t.items.saveItem}
        </button>
      </div>

      <div className="card h-fit">
        <h2 className="mb-3 font-semibold">{t.items.estimate}</h2>
        {preview ? (
          <dl className="space-y-2 text-sm">
            <Row k={t.items.netGold} v={`${fmtWeight(preview.netWeight, locale)} ${t.common.gram}`} />
            <Row k={t.items.goldValue} v={money(preview.goldValue)} />
            <Row k={t.items.making} v={money(preview.making)} />
            <Row k={t.items.stones} v={money(preview.stonesValue)} />
            <div className="border-t pt-2">
              <Row k={t.items.beforeVat} v={`${money(preview.subtotal)} ${t.common.sar}`} bold />
            </div>
          </dl>
        ) : (
          <p className="text-sm text-stone-400">
            {v.karatId && !price ? t.items.noPriceForKarat : t.items.enterKaratWeight}
          </p>
        )}
      </div>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="label">{label}</label>
      {children}
    </div>
  );
}

function Num({ label, ...p }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <Field label={label}>
      <input className="input" type="number" min="0" {...p} />
    </Field>
  );
}

function Row({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  return (
    <div className={`flex justify-between ${bold ? "text-gold-700 font-bold" : ""}`}>
      <dt>{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}
