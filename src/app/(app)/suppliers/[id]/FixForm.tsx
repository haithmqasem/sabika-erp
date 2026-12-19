"use client";

import { useActionState } from "react";
import { FormError } from "@/components/FormError";
import { fill } from "@/i18n";
import { useI18n } from "@/i18n/client";
import { recordFix } from "../actions";

export function FixForm({ supplierId, available }: { supplierId: string; available: number }) {
  const { t } = useI18n();
  const [result, action, pending] = useActionState(recordFix.bind(null, supplierId), undefined);
  return (
    <form action={action} key={result?.ok ? Date.now() : "form"} className="card space-y-3" data-testid="fix-form">
      <h2 className="font-semibold">{t.suppliers.fixTitle}</h2>
      <p className="text-xs text-stone-500">{fill(t.suppliers.fixHint, { n: available })}</p>
      <div className="grid gap-3 md:grid-cols-3">
        <div>
          <label className="label">{t.suppliers.fixGrams}</label>
          <input className="input" name="grams" type="number" step="0.001" min="0.001" required />
        </div>
        <div>
          <label className="label">{t.suppliers.fixRate}</label>
          <input className="input" name="rate" type="number" step="0.01" min="0.01" required />
        </div>
        <div>
          <label className="label">{t.common.note}</label>
          <input className="input" name="note" />
        </div>
      </div>
      <button className="btn" disabled={pending || available <= 0}>
        {t.suppliers.fix}
      </button>
      <FormError result={result} />
    </form>
  );
}
