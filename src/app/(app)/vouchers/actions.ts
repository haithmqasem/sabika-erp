"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { runAction } from "@/server/action";
import type { ActionResult } from "@/server/errors";
import { cancelVoucher, createVoucher } from "@/server/services/vouchers";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim() || undefined;

export async function issueVoucherAction(
  type: "RECEIPT" | "PAYMENT",
  _: ActionResult<unknown> | undefined,
  f: FormData,
) {
  const party = text(f, "partyType");
  const source = text(f, "source");
  const res = await runAction((a) =>
    createVoucher(a, {
      type,
      date: text(f, "date"),
      amount: Number(f.get("amount") || 0),
      cashBoxId: source === "bank" ? null : text(f, "cashBoxId"),
      bankId: source === "bank" ? text(f, "bankId") : null,
      customerId: party === "customer" ? text(f, "customerId") : null,
      supplierId: party === "supplier" ? text(f, "supplierId") : null,
      accountId: party === "account" ? text(f, "accountId") : null,
      partyName: text(f, "partyName"),
      description: String(f.get("description") ?? ""),
      reference: text(f, "reference"),
    }),
  );
  if (!res.ok) return res;
  revalidatePath("/vouchers");
  redirect(`/vouchers/${res.data.id}`);
}

export async function cancelVoucherAction(id: string, _: ActionResult<unknown> | undefined, f: FormData) {
  const res = await runAction((a) => cancelVoucher(a, id, text(f, "reason")));
  if (res.ok) revalidatePath(`/vouchers/${id}`);
  return res;
}
