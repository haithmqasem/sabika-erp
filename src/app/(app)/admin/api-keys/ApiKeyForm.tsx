"use client";

import { useActionState } from "react";
import { FormError } from "@/components/FormError";
import { useI18n } from "@/i18n/client";
import { addApiKey } from "../actions";

export function ApiKeyForm({ roles }: { roles: { id: string; name: string }[] }) {
  const { t } = useI18n();
  const [result, action, pending] = useActionState(addApiKey, undefined);
  const created = result?.ok ? (result.data as { key: string }).key : null;
  return (
    <div className="space-y-3">
      <form action={action} className="card grid gap-4 md:grid-cols-4 md:items-end">
        <div>
          <label className="label">{t.admin.keyName}</label>
          <input className="input" name="name" required placeholder="Salla / Zid / Odoo" />
        </div>
        <div>
          <label className="label">{t.admin.role}</label>
          <select className="input" name="roleId" required defaultValue="">
            <option value="">{t.common.choose}</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                {r.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">{t.admin.expiresAt}</label>
          <input className="input" name="expiresAt" type="date" />
        </div>
        <button className="btn" disabled={pending}>
          {t.admin.createKey}
        </button>
        <FormError result={result} className="md:col-span-4" />
      </form>
      {created && (
        <div className="border-gold-500 bg-gold-50 rounded-xl border-2 p-4">
          <div className="text-gold-700 mb-2 font-semibold">⚠️ {t.admin.newKeyTitle}</div>
          <code
            className="block rounded bg-white p-3 font-mono text-sm break-all select-all"
            dir="ltr"
            data-testid="new-api-key"
          >
            {created}
          </code>
        </div>
      )}
    </div>
  );
}
