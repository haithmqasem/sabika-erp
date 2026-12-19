"use client";

import { useActionState } from "react";
import { FormError } from "@/components/FormError";
import { useI18n } from "@/i18n/client";
import { fmtMoney } from "@/lib/format";
import { returnPurchaseAction } from "../actions";

type Line = { id: string; barcode: string; description: string; total: number };

export function ReturnPurchaseForm({ id, lines }: { id: string; lines: Line[] }) {
  const { t, locale } = useI18n();
  const [result, action, pending] = useActionState(returnPurchaseAction.bind(null, id), undefined);
  return (
    <form action={action} className="card no-print space-y-3" data-testid="purchase-return">
      <h2 className="font-semibold">{t.suppliers.returnTitle}</h2>
      <p className="text-xs text-stone-500">{t.suppliers.returnHint}</p>
      {lines.map((l) => (
        <label key={l.id} className="flex items-center gap-3 text-sm">
          <input type="checkbox" name="lineId" value={l.id} className="accent-gold-600 size-4" />
          <span className="font-mono text-stone-500">{l.barcode}</span>
          <span>{l.description}</span>
          <span className="ms-auto">
            {fmtMoney(l.total, locale)} {t.common.sar}
          </span>
        </label>
      ))}
      <input className="input" name="reason" placeholder={t.sales.returnReason} />
      <FormError result={result} />
      <button className="btn-ghost border-red-300 text-red-700 hover:bg-red-50" disabled={pending}>
        {t.suppliers.returnSelected}
      </button>
    </form>
  );
}
