"use client";

import { useActionState } from "react";
import { FormError } from "@/components/FormError";
import { useI18n } from "@/i18n/client";
import type { ActionResult } from "@/server/errors";

export type Field =
  | { kind: "text"; name: string; label: string; value?: string | null; required?: boolean; dir?: "ltr" }
  | {
      kind: "select";
      name: string;
      label: string;
      value?: string | null;
      options: { value: string; label: string }[];
      empty?: string;
      required?: boolean;
    }
  | { kind: "check"; name: string; label: string; value: boolean };

type Action = (prev: ActionResult<unknown> | undefined, form: FormData) => Promise<ActionResult<unknown>>;

/** نموذج إعدادات عام: حقول نصية واختيارات، يُحفظ عبر Server Action ويعرض الخطأ بلغة المستخدم */
export function SettingsForm({
  title,
  hint,
  fields,
  action,
  testId,
}: {
  title: string;
  hint?: string;
  fields: Field[];
  action: Action;
  testId?: string;
}) {
  const { t } = useI18n();
  const [result, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} className="card space-y-4" data-testid={testId}>
      <h2 className="font-semibold">{title}</h2>
      {hint && <p className="text-xs text-stone-500">{hint}</p>}
      <div className="grid gap-3 md:grid-cols-3">
        {fields.map((f) =>
          f.kind === "check" ? (
            <label key={f.name} className="flex items-center gap-2 self-end pb-2 text-sm">
              <input type="checkbox" name={f.name} defaultChecked={f.value} /> {f.label}
            </label>
          ) : f.kind === "select" ? (
            <div key={f.name}>
              <label className="label">{f.label}</label>
              <select className="input" name={f.name} defaultValue={f.value ?? ""} required={f.required}>
                {(f.empty !== undefined || !f.required) && <option value="">{f.empty ?? t.common.choose}</option>}
                {f.required && f.empty === undefined && !f.value && (
                  <option value="" disabled>
                    {t.common.choose}
                  </option>
                )}
                {f.options.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div key={f.name}>
              <label className="label">{f.label}</label>
              <input className="input" name={f.name} defaultValue={f.value ?? ""} required={f.required} dir={f.dir} />
            </div>
          ),
        )}
      </div>
      <button className="btn" disabled={pending}>
        {pending ? t.common.saving : t.common.save}
      </button>
      <FormError result={result} />
    </form>
  );
}
