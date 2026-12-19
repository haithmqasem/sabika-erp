"use client";

import { useI18n } from "@/i18n/client";

export function PrintButton() {
  const { t } = useI18n();
  return (
    <button type="button" className="btn" onClick={() => window.print()}>
      {t.common.print}
    </button>
  );
}
