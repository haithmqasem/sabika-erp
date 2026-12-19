"use client";

import { useState, useTransition } from "react";
import { FormError } from "@/components/FormError";
import { useI18n } from "@/i18n/client";
import type { ActionResult } from "@/server/errors";
import { removeItem } from "../actions";

export function DeleteItemButton({ itemId }: { itemId: string }) {
  const { t } = useI18n();
  const [result, setResult] = useState<ActionResult | undefined>();
  const [pending, start] = useTransition();
  return (
    <div className="flex items-center gap-3">
      <FormError result={result} />
      <button
        type="button"
        disabled={pending}
        className="btn-ghost border-red-300 text-red-700 hover:bg-red-50"
        onClick={() => {
          if (!confirm(t.items.confirmDelete)) return;
          start(async () => setResult(await removeItem(itemId)));
        }}
      >
        {t.items.delete}
      </button>
    </div>
  );
}
