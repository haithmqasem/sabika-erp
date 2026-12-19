"use client";

import { useActionState } from "react";
import { FormError } from "@/components/FormError";
import { useI18n } from "@/i18n/client";
import type { CustomerDTO } from "@/server/services/customers";
import { saveCustomerAction } from "./actions";

export function CustomerForm({ customer }: { customer?: CustomerDTO }) {
  const { t } = useI18n();
  const [result, action, pending] = useActionState(saveCustomerAction.bind(null, customer?.id ?? null), undefined);
  const field = (
    name: "name" | "phone" | "vatNumber" | "idNumber" | "email" | "address",
    label: string,
    ltr = false,
  ) => (
    <div className={name === "name" ? "md:col-span-2" : ""}>
      <label className="label">{label}</label>
      <input
        className="input"
        name={name}
        defaultValue={customer?.[name] ?? ""}
        required={name === "name"}
        dir={ltr ? "ltr" : undefined}
        type={name === "email" ? "email" : "text"}
      />
    </div>
  );
  return (
    <form action={action} className="card grid gap-4 md:grid-cols-3" data-testid="customer-form">
      {field("name", t.customers.name)}
      {field("phone", t.customers.phone, true)}
      {field("idNumber", t.customers.idNumber, true)}
      {field("vatNumber", t.customers.vatNumber, true)}
      {field("email", t.customers.email, true)}
      {field("address", t.customers.address)}
      <div>
        <label className="label">{t.customers.creditLimit}</label>
        <input
          className="input"
          name="creditLimit"
          type="number"
          step="0.01"
          min="0"
          defaultValue={customer?.creditLimit ?? 0}
        />
        <p className="mt-1 text-xs text-stone-500">{t.customers.creditLimitHint}</p>
      </div>
      <div className="md:col-span-3">
        <label className="label">{t.common.notes}</label>
        <textarea className="input" name="notes" rows={2} defaultValue={customer?.notes ?? ""} />
      </div>
      {customer && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={customer.active} /> {t.customers.active}
        </label>
      )}
      <div className="flex items-center gap-3 md:col-span-3">
        <button className="btn" disabled={pending}>
          {pending ? t.common.saving : t.common.save}
        </button>
        {result?.ok && <span className="text-sm text-green-700">{t.customers.saved}</span>}
      </div>
      <FormError result={result} className="md:col-span-3" />
    </form>
  );
}
