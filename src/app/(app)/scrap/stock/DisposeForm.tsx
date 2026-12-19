"use client";

import { useActionState, useState } from "react";
import { FormError } from "@/components/FormError";
import { useI18n } from "@/i18n/client";
import { fmtWeight } from "@/lib/format";
import { disposeAction } from "../actions";

type Row = { warehouse: { id: string; name: string }; karat: { id: string; name: string }; weight: number };

export function DisposeForm({ stock, suppliers }: { stock: Row[]; suppliers: { id: string; name: string }[] }) {
  const { t, locale } = useI18n();
  const [result, action, pending] = useActionState(disposeAction, undefined);
  const warehouses = [...new Map(stock.map((r) => [r.warehouse.id, r.warehouse])).values()];
  const [warehouseId, setWarehouseId] = useState(warehouses[0]?.id ?? "");
  const rows = stock.filter((r) => r.warehouse.id === warehouseId);
  if (stock.length === 0) return null;
  return (
    <form action={action} key={result?.ok ? Date.now() : "form"} className="card space-y-4">
      <h2 className="text-lg font-semibold">{t.scrap.disposeTitle}</h2>
      <div className="grid gap-3 md:grid-cols-3">
        <div>
          <label className="label">{t.common.warehouse}</label>
          <select
            className="input"
            name="warehouseId"
            value={warehouseId}
            onChange={(e) => setWarehouseId(e.target.value)}
          >
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">{t.scrap.disposeTo}</label>
          <select className="input" name="supplierId" defaultValue="">
            <option value="">{t.scrap.toMelt}</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {t.scrap.toSupplier}: {s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">{t.common.note}</label>
          <input className="input" name="note" />
        </div>
      </div>
      <div className="grid gap-3 md:grid-cols-4">
        {rows.map((r) => (
          <div key={r.karat.id}>
            <label className="label">
              {r.karat.name} · {t.scrap.available} {fmtWeight(r.weight, locale)}
            </label>
            <input className="input" name={`w_${r.karat.id}`} type="number" step="0.001" min="0" max={r.weight} />
          </div>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <button className="btn" disabled={pending}>
          {t.scrap.dispose}
        </button>
        {result?.ok && <span className="text-sm text-green-700">{t.scrap.done}</span>}
      </div>
      <FormError result={result} />
    </form>
  );
}
