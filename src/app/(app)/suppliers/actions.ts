"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { runAction } from "@/server/action";
import type { ActionResult } from "@/server/errors";
import { createSupplier, fixGold, paySupplier, updateSupplier } from "@/server/services/suppliers";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim() || undefined;

export async function saveSupplier(id: string | null, _: ActionResult<unknown> | undefined, form: FormData) {
  const input = {
    name: String(form.get("name") ?? ""),
    phone: text(form, "phone"),
    vatNumber: text(form, "vatNumber"),
    crNumber: text(form, "crNumber"),
    address: text(form, "address"),
    notes: text(form, "notes"),
    active: form.get("active") !== null || id === null,
  };
  const res = await runAction((a) => (id ? updateSupplier(a, id, input) : createSupplier(a, input)));
  if (!res.ok) return res;
  revalidatePath("/suppliers", "layout");
  if (!id) redirect(`/suppliers/${res.data.id}`);
  return res;
}

export async function recordPayment(supplierId: string, _: ActionResult<unknown> | undefined, form: FormData) {
  const res = await runAction((a) =>
    paySupplier(a, supplierId, {
      amount: Number(form.get("amount") || 0),
      method: (text(form, "method") as "CASH" | "CARD" | "TRANSFER" | undefined) ?? "CASH",
      note: text(form, "note"),
    }),
  );
  if (res.ok) revalidatePath(`/suppliers/${supplierId}`);
  return res;
}

export async function recordFix(supplierId: string, _: ActionResult<unknown> | undefined, form: FormData) {
  const res = await runAction((a) =>
    fixGold(a, supplierId, {
      grams: Number(form.get("grams") || 0),
      rate: Number(form.get("rate") || 0),
      note: text(form, "note"),
    }),
  );
  if (res.ok) revalidatePath(`/suppliers/${supplierId}`);
  return res;
}
