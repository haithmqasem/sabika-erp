"use client";

import { useActionState } from "react";
import { useI18n } from "@/i18n/client";
import type { ActionResult } from "@/server/errors";
import { FormError } from "./FormError";

type Action = (prev: ActionResult<unknown> | undefined, form: FormData) => Promise<ActionResult<unknown>>;

/** نموذج إجراء خطِر بسبب مكتوب وتأكيد (إلغاء سند، عكس قيد...) */
export function ReasonForm({
  action,
  label,
  button,
  confirmText,
  required = true,
}: {
  action: Action;
  label: string;
  button: string;
  confirmText: string;
  required?: boolean;
}) {
  const { t } = useI18n();
  const [result, formAction, pending] = useActionState(action, undefined);
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!confirm(confirmText)) e.preventDefault();
      }}
      className="card no-print flex flex-wrap items-end gap-3"
    >
      <div className="flex-1">
        <label className="label">{label}</label>
        <input className="input" name="reason" required={required} />
      </div>
      <button className="btn bg-red-700 hover:bg-red-800" disabled={pending}>
        {pending ? t.common.saving : button}
      </button>
      <FormError result={result} className="w-full" />
    </form>
  );
}
