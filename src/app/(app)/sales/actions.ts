"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { runAction } from "@/server/action";
import type { ActionResult } from "@/server/errors";
import {
  cancelInvoice,
  createInvoice,
  createReturn,
  quoteItem,
  type CreateInvoiceInput,
} from "@/server/services/sales";
import type { z } from "zod";

export async function lookupItem(barcode: string) {
  return runAction((a) => quoteItem(a, barcode));
}
export type CartLine = Extract<Awaited<ReturnType<typeof lookupItem>>, { ok: true }>["data"];

export async function checkout(input: z.input<typeof CreateInvoiceInput>) {
  const res = await runAction((a) => createInvoice(a, input));
  if (!res.ok) return res;
  revalidatePath("/", "layout");
  redirect(`/sales/${res.data.invoice.id}`);
}

export async function returnLines(invoiceId: string, _: ActionResult<unknown> | undefined, form: FormData) {
  const res = await runAction((a) =>
    createReturn(a, invoiceId, form.getAll("lineId").map(String), String(form.get("reason") ?? "")),
  );
  if (res.ok) revalidatePath("/", "layout");
  return res;
}

export async function cancelSale(invoiceId: string, _: ActionResult<unknown> | undefined, form: FormData) {
  const res = await runAction((a) => cancelInvoice(a, invoiceId, String(form.get("reason") ?? "")));
  if (res.ok) revalidatePath("/", "layout");
  return res;
}
