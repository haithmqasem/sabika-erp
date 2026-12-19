"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { runAction } from "@/server/action";
import type { ActionResult } from "@/server/errors";
import { createCustomer, updateCustomer } from "@/server/services/customers";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim() || undefined;

export async function saveCustomerAction(id: string | null, _: ActionResult<unknown> | undefined, f: FormData) {
  const input = {
    name: String(f.get("name") ?? ""),
    phone: text(f, "phone"),
    vatNumber: text(f, "vatNumber"),
    idNumber: text(f, "idNumber"),
    email: text(f, "email") ?? "",
    address: text(f, "address"),
    creditLimit: Number(f.get("creditLimit") || 0),
    notes: text(f, "notes"),
    active: f.get("active") !== null || id === null,
  };
  const res = await runAction((a) => (id ? updateCustomer(a, id, input) : createCustomer(a, input)));
  if (!res.ok) return res;
  revalidatePath("/customers", "layout");
  if (!id) redirect(`/customers/${res.data.id}`);
  return res;
}
