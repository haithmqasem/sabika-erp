"use client";

import { fill } from "@/i18n";
import { useI18n } from "@/i18n/client";
import type { ErrorCode } from "@/server/errors";

type Err = { error: ErrorCode; vars?: Record<string, string> } | { ok: true } | null | undefined;

/** يعرض خطأ نتيجة Server Action بلغة المستخدم */
export function FormError({ result, className = "" }: { result: Err; className?: string }) {
  const { t } = useI18n();
  if (!result || !("error" in result)) return null;
  const vars = { ...result.vars };
  if (vars.status && vars.status in t.items.status)
    vars.status = t.items.status[vars.status as keyof typeof t.items.status];
  return (
    <p className={`rounded-lg bg-red-50 p-2 text-sm text-red-700 ${className}`}>{fill(t.errors[result.error], vars)}</p>
  );
}
