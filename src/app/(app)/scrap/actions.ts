"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { z } from "zod";
import { runAction } from "@/server/action";
import type { ActionResult } from "@/server/errors";
import { cancelScrapPurchase, createScrapPurchase, disposeScrap, type CreateScrapInput } from "@/server/services/scrap";

export async function submitScrap(input: z.input<typeof CreateScrapInput>) {
  const res = await runAction((a) => createScrapPurchase(a, input));
  if (!res.ok) return res;
  revalidatePath("/", "layout");
  redirect(`/scrap/${res.data.id}`);
}

export async function cancelScrapAction(id: string, _: ActionResult<unknown> | undefined, form: FormData) {
  const res = await runAction((a) => cancelScrapPurchase(a, id, String(form.get("reason") ?? "")));
  if (res.ok) revalidatePath("/", "layout");
  return res;
}

/** التصريف من شاشة الرصيد: كل عيار له حقل وزن، والفارغ يُتجاهل */
export async function disposeAction(_: ActionResult<unknown> | undefined, form: FormData) {
  const lines = [...form.keys()]
    .filter((k) => k.startsWith("w_") && Number(form.get(k)) > 0)
    .map((k) => ({ karatId: k.slice(2), weight: Number(form.get(k)) }));
  const res = await runAction((a) =>
    disposeScrap(a, {
      warehouseId: String(form.get("warehouseId") ?? ""),
      supplierId: String(form.get("supplierId") ?? "") || undefined,
      note: String(form.get("note") ?? "") || undefined,
      lines,
    }),
  );
  if (res.ok) revalidatePath("/", "layout");
  return res;
}
