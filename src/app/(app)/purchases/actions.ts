"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { z } from "zod";
import { runAction } from "@/server/action";
import type { ActionResult } from "@/server/errors";
import {
  cancelPurchase,
  createPurchase,
  createPurchaseReturn,
  type CreatePurchaseInput,
} from "@/server/services/purchases";

export async function submitPurchase(input: z.input<typeof CreatePurchaseInput>) {
  const res = await runAction((a) => createPurchase(a, input));
  if (!res.ok) return res;
  revalidatePath("/", "layout");
  redirect(`/purchases/${res.data.id}`);
}

export async function cancelPurchaseAction(id: string, _: ActionResult<unknown> | undefined, form: FormData) {
  const res = await runAction((a) => cancelPurchase(a, id, String(form.get("reason") ?? "")));
  if (res.ok) revalidatePath("/", "layout");
  return res;
}

export async function returnPurchaseAction(id: string, _: ActionResult<unknown> | undefined, form: FormData) {
  const lineIds = form.getAll("lineId").map(String);
  const res = await runAction((a) =>
    createPurchaseReturn(a, id, lineIds, String(form.get("reason") ?? "") || undefined),
  );
  if (res.ok) revalidatePath("/", "layout");
  return res;
}
