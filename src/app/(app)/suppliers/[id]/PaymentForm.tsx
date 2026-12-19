"use client";

import { useActionState } from "react";
import { FormError } from "@/components/FormError";
import { useI18n } from "@/i18n/client";
import { PAYMENT_METHODS } from "@/lib/sales";
import { recordPayment } from "../actions";

export function PaymentForm({ supplierId }: { supplierId: string }) {
  const { t } = useI18n();
  const [result, action, pending] = useActionState(recordPayment.bind(null, supplierId), undefined);
  return (
    <form action={action} key={result?.ok ? Date.now() : "form"} className="card space-y-3">
      <h2 className="font-semibold">{t.suppliers.payTitle}</h2>
      <div className="grid gap-3 md:grid-cols-4">
        <div>
          <label className="label">{t.suppliers.amount}</label>
          <input className="input" name="amount" type="number" step="0.01" min="0" />
        </div>
        <div>
          <label className="label">{t.suppliers.method}</label>
          <select className="input" name="method" defaultValue="CASH">
            {PAYMENT_METHODS.map((m) => (
              <option key={m} value={m}>
                {t.sales.methods[m]}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">{t.suppliers.goldWeight}</label>
          <input className="input" name="goldWeight" type="number" step="0.001" min="0" />
        </div>
        <div>
          <label className="label">{t.common.note}</label>
          <input className="input" name="note" />
        </div>
      </div>
      <button className="btn" disabled={pending}>
        {t.suppliers.pay}
      </button>
      <FormError result={result} />
    </form>
  );
}
