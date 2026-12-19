"use client";

import { useActionState, useState } from "react";
import { FormError } from "@/components/FormError";
import { useI18n } from "@/i18n/client";
import { issueVoucherAction } from "../actions";

type Opt = { id: string; label: string };
type Party = "customer" | "supplier" | "account";

export function VoucherForm({
  type,
  customers,
  suppliers,
  accounts,
  cashBoxes,
  banks,
  initial,
}: {
  type: "RECEIPT" | "PAYMENT";
  customers: Opt[];
  suppliers: Opt[];
  accounts: Opt[];
  cashBoxes: Opt[];
  banks: Opt[];
  initial: { party?: Party; customerId?: string; supplierId?: string; cashBoxId?: string };
}) {
  const { t } = useI18n();
  const [result, action, pending] = useActionState(issueVoucherAction.bind(null, type), undefined);
  const [party, setParty] = useState<Party>(initial.party ?? (type === "RECEIPT" ? "customer" : "supplier"));
  const [source, setSource] = useState<"cash" | "bank">("cash");
  const today = new Date().toISOString().slice(0, 10);
  const select = (name: string, options: Opt[], value?: string) => (
    <select className="input" name={name} required defaultValue={value ?? ""}>
      <option value="" disabled>
        {t.common.choose}
      </option>
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.label}
        </option>
      ))}
    </select>
  );
  const parties: [Party, string][] = [
    ["customer", t.vouchersUi.partyCustomer],
    ["supplier", t.vouchersUi.partySupplier],
    ["account", t.vouchersUi.partyAccount],
  ];
  return (
    <form action={action} className="card space-y-4" data-testid="voucher-form">
      <input type="hidden" name="partyType" value={party} />
      <input type="hidden" name="source" value={source} />
      <div className="grid gap-4 md:grid-cols-3">
        <div>
          <label className="label">{t.vouchersUi.amount}</label>
          <input className="input text-lg" name="amount" type="number" step="0.01" min="0.01" required autoFocus />
        </div>
        <div>
          <label className="label">{t.common.date}</label>
          <input className="input" name="date" type="date" defaultValue={today} required />
        </div>
        <div>
          <label className="label">{t.vouchersUi.reference}</label>
          <input className="input" name="reference" dir="ltr" />
        </div>
      </div>

      <fieldset className="space-y-2">
        <legend className="label">{t.vouchersUi.partyType}</legend>
        <div className="flex flex-wrap gap-4 text-sm">
          {parties.map(([p, label]) => (
            <label key={p} className="flex items-center gap-2">
              <input type="radio" checked={party === p} onChange={() => setParty(p)} /> {label}
            </label>
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <div key={party}>
            {party === "customer" && select("customerId", customers, initial.customerId)}
            {party === "supplier" && select("supplierId", suppliers, initial.supplierId)}
            {party === "account" && select("accountId", accounts)}
          </div>
          <input className="input" name="partyName" placeholder={t.vouchersUi.partyName} />
        </div>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="label">{t.vouchersUi.moneyFrom}</legend>
        <div className="flex gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input type="radio" checked={source === "cash"} onChange={() => setSource("cash")} /> {t.vouchersUi.cashBox}
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" checked={source === "bank"} onChange={() => setSource("bank")} /> {t.vouchersUi.bank}
          </label>
        </div>
        <div className="md:w-1/2" key={source}>
          {source === "cash" ? select("cashBoxId", cashBoxes, initial.cashBoxId) : select("bankId", banks)}
        </div>
      </fieldset>

      <div>
        <label className="label">{t.vouchersUi.description}</label>
        <input className="input" name="description" required maxLength={300} />
      </div>
      <button className="btn" disabled={pending}>
        {pending ? t.common.saving : t.vouchersUi.issue}
      </button>
      <FormError result={result} />
    </form>
  );
}
