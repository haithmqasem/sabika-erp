"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormError } from "@/components/FormError";
import { fill } from "@/i18n";
import { useI18n } from "@/i18n/client";
import type { AccountDTO } from "@/server/services/accounts";
import { addAccountAction, editAccountAction } from "./actions";

/** إضافة حساب تحت أب، أو تعديل حساب قائم */
export function AccountForm({ parent, account }: { parent?: AccountDTO; account?: AccountDTO }) {
  const { t } = useI18n();
  const action = account ? editAccountAction.bind(null, account.id) : addAccountAction.bind(null, parent!.id);
  const [result, formAction, pending] = useActionState(action, undefined);
  const base = account ?? parent!;
  return (
    <form action={formAction} className="card space-y-3" data-testid="account-form">
      <h2 className="font-semibold">
        {account
          ? `${t.accountsUi.edit}: ${account.code} ${account.name}`
          : fill(t.accountsUi.newTitle, { parent: `${parent!.code} ${parent!.name}` })}
      </h2>
      <div className="grid gap-3 md:grid-cols-4">
        {!account && (
          <div>
            <label className="label">{t.accountsUi.code}</label>
            <input className="input font-mono" name="code" dir="ltr" placeholder={t.accountsUi.codeHint} />
          </div>
        )}
        <div>
          <label className="label">{t.accountsUi.name}</label>
          <input className="input" name="name" required defaultValue={account?.name} />
        </div>
        <div>
          <label className="label">{t.accountsUi.nameEn}</label>
          <input className="input" name="nameEn" dir="ltr" defaultValue={account?.nameEn ?? ""} />
        </div>
        <div>
          <label className="label">{t.accountsUi.cashFlow}</label>
          <select className="input" name="cashFlow" defaultValue={base.cashFlow}>
            {(["OPERATING", "INVESTING", "FINANCING"] as const).map((c) => (
              <option key={c} value={c}>
                {t.finance.cashFlow[c]}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="flex flex-wrap gap-6 text-sm">
        <label className="flex items-center gap-2">
          <input type="checkbox" name="isGroup" defaultChecked={account?.isGroup ?? false} /> {t.accountsUi.isGroup}
        </label>
        {account && (
          <label className="flex items-center gap-2">
            <input type="checkbox" name="active" defaultChecked={account.active} /> {t.accountsUi.active}
          </label>
        )}
      </div>
      <div className="flex gap-3">
        <button className="btn" disabled={pending}>
          {pending ? t.common.saving : t.common.save}
        </button>
        <Link href="/accounts" className="btn-ghost">
          {t.accountsUi.close}
        </Link>
      </div>
      <FormError result={result} />
    </form>
  );
}
