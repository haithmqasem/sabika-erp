"use client";

import { useActionState } from "react";
import { fill } from "@/i18n";
import { useI18n } from "@/i18n/client";
import { fmtMoney } from "@/lib/format";
import { createReturn } from "../actions";

type Line = { id: string; barcode: string; description: string; total: string };

export function ReturnForm({ invoiceId, lines }: { invoiceId: string; lines: Line[] }) {
  const { t, locale } = useI18n();
  const [error, action, pending] = useActionState(createReturn.bind(null, invoiceId), undefined);
  return (
    <form action={action} className="card no-print space-y-3">
      <h2 className="font-semibold">{t.sales.returnTitle}</h2>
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
      {error && (
        <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">
          {fill(t.sales.errors[error.error], error.vars ?? {})}
        </p>
      )}
      <button className="btn-ghost border-red-300 text-red-700 hover:bg-red-50" disabled={pending}>
        {t.sales.returnSelected}
      </button>
    </form>
  );
}
