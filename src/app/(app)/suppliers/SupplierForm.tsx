"use client";

import { useActionState } from "react";
import { FormError } from "@/components/FormError";
import { useI18n } from "@/i18n/client";
import type { SupplierDTO } from "@/server/services/suppliers";
import { saveSupplier } from "./actions";

export function SupplierForm({ supplier }: { supplier?: SupplierDTO }) {
  const { t } = useI18n();
  const [result, action, pending] = useActionState(saveSupplier.bind(null, supplier?.id ?? null), undefined);
  const field = (name: keyof SupplierDTO & string, label: string, extra = "") => (
    <div className={extra}>
      <label className="label">{label}</label>
      <input className="input" name={name} defaultValue={(supplier?.[name] as string | null) ?? ""} />
    </div>
  );
  return (
    <form action={action} className="card grid gap-4 md:grid-cols-3">
      {field("name", t.suppliers.name, "md:col-span-2")}
      {field("phone", t.suppliers.phone)}
      {field("vatNumber", t.suppliers.vatNumber)}
      {field("crNumber", t.suppliers.crNumber)}
      {field("address", t.suppliers.address)}
      <div className="md:col-span-3">
        <label className="label">{t.common.notes}</label>
        <textarea className="input" name="notes" rows={2} defaultValue={supplier?.notes ?? ""} />
      </div>
      {supplier && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={supplier.active} /> {t.suppliers.active}
        </label>
      )}
      <div className="flex items-center gap-3 md:col-span-3">
        <button className="btn" disabled={pending}>
          {pending ? t.common.saving : t.common.save}
        </button>
        {result?.ok && <span className="text-sm text-green-700">{t.suppliers.saved}</span>}
      </div>
      <FormError result={result} className="md:col-span-3" />
    </form>
  );
}
