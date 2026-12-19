"use client";

import { useActionState, useState } from "react";
import { createItem } from "../actions";
import { fmtMoney, priceItem } from "@/lib/pricing";

type Opt = { id: string; name: string };
type Props = { categories: Opt[]; warehouses: Opt[]; karats: (Opt & { pricePerGram: number | null })[] };

export function ItemForm({ categories, warehouses, karats }: Props) {
  const [error, action, pending] = useActionState(createItem, undefined);
  const [v, setV] = useState({ karatId: "", grossWeight: "", stoneWeight: "", makingCharge: "", stonesValue: "" });
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setV({ ...v, [k]: e.target.value });

  const price = karats.find((k) => k.id === v.karatId)?.pricePerGram;
  const preview =
    price && Number(v.grossWeight) > 0
      ? priceItem({
          grossWeight: Number(v.grossWeight),
          stoneWeight: Number(v.stoneWeight) || 0,
          makingCharge: Number(v.makingCharge) || 0,
          stonesValue: Number(v.stonesValue) || 0,
          pricePerGram: price,
        })
      : null;

  return (
    <form action={action} className="grid gap-6 lg:grid-cols-3">
      <div className="card grid gap-4 md:grid-cols-2 lg:col-span-2">
        <div><label className="label">اسم القطعة *</label><input className="input" name="name" required /></div>
        <div><label className="label">الباركود (يُولَّد تلقائياً إن تُرك فارغاً)</label><input className="input font-mono" name="barcode" /></div>
        <Select label="التصنيف *" name="categoryId" options={categories} />
        <div>
          <label className="label">العيار *</label>
          <select className="input" name="karatId" required value={v.karatId} onChange={set("karatId")}>
            <option value="">اختر...</option>
            {karats.map((k) => <option key={k.id} value={k.id}>عيار {k.name}</option>)}
          </select>
        </div>
        <Select label="المستودع *" name="warehouseId" options={warehouses} defaultFirst />
        <Num label="الوزن القائم (جم) *" name="grossWeight" step="0.001" value={v.grossWeight} onChange={set("grossWeight")} required />
        <Num label="وزن الأحجار (جم)" name="stoneWeight" step="0.001" value={v.stoneWeight} onChange={set("stoneWeight")} />
        <Num label="المصنعية لكل جرام (ر.س)" name="makingCharge" step="0.01" value={v.makingCharge} onChange={set("makingCharge")} />
        <Num label="قيمة الأحجار (ر.س)" name="stonesValue" step="0.01" value={v.stonesValue} onChange={set("stonesValue")} />
        <Num label="سعر التكلفة (ر.س)" name="costPrice" step="0.01" />
        <div className="md:col-span-2"><label className="label">ملاحظات</label><textarea className="input" name="notes" rows={2} /></div>
        {error && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700 md:col-span-2">{error}</p>}
        <button className="btn md:col-span-2" disabled={pending}>{pending ? "جارٍ الحفظ..." : "حفظ القطعة"}</button>
      </div>

      <div className="card h-fit">
        <h2 className="mb-3 font-semibold">سعر البيع التقديري بسعر اليوم</h2>
        {preview ? (
          <dl className="space-y-2 text-sm">
            <Row k="صافي وزن الذهب" v={`${preview.netWeight.toFixed(3)} جم`} />
            <Row k="قيمة الذهب" v={fmtMoney(preview.goldValue)} />
            <Row k="المصنعية" v={fmtMoney(preview.making)} />
            <Row k="الأحجار" v={fmtMoney(preview.stonesValue)} />
            <div className="border-t pt-2"><Row k="الإجمالي قبل الضريبة" v={`${fmtMoney(preview.subtotal)} ر.س`} bold /></div>
          </dl>
        ) : (
          <p className="text-sm text-stone-400">{v.karatId && !price ? "لم يُحدَّد سعر لهذا العيار بعد" : "أدخل العيار والوزن"}</p>
        )}
      </div>
    </form>
  );
}

function Select({ label, name, options, defaultFirst }: { label: string; name: string; options: Opt[]; defaultFirst?: boolean }) {
  return (
    <div>
      <label className="label">{label}</label>
      <select className="input" name={name} required defaultValue={defaultFirst ? options[0]?.id : ""}>
        {!defaultFirst && <option value="">اختر...</option>}
        {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
      </select>
    </div>
  );
}

function Num({ label, ...p }: { label: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return <div><label className="label">{label}</label><input className="input" type="number" min="0" {...p} /></div>;
}

function Row({ k, v, bold }: { k: string; v: string; bold?: boolean }) {
  return <div className={`flex justify-between ${bold ? "font-bold text-gold-700" : ""}`}><dt>{k}</dt><dd>{v}</dd></div>;
}
