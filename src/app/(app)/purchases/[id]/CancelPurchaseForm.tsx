"use client";

import { useActionState } from "react";
import { FormError } from "@/components/FormError";
import { useI18n } from "@/i18n/client";
import { cancelPurchaseAction } from "../actions";

export function CancelPurchaseForm({ id }: { id: string }) {
  const { t } = useI18n();
  const [result, action, pending] = useActionState(cancelPurchaseAction.bind(null, id), undefined);
  return (
    <form
      action={action}
      onSubmit={(e) => {
        if (!confirm(t.purchases.confirmCancel)) e.preventDefault();
      }}
      className="card no-print flex flex-wrap items-end gap-3"
    >
      <div className="flex-1">
        <label className="label">{t.purchases.cancelReason}</label>
        <input className="input" name="reason" required />
      </div>
      <button className="btn bg-red-700 hover:bg-red-800" disabled={pending}>
        {t.purchases.cancel}
      </button>
      <FormError result={result} className="w-full" />
    </form>
  );
}
