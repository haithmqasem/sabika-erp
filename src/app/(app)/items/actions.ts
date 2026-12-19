"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { runAction } from "@/server/action";
import type { ActionResult } from "@/server/errors";
import { createItem, deleteItem, transferItem, updateItem } from "@/server/services/items";

const formToObject = (form: FormData) =>
  Object.fromEntries([...form.entries()].map(([k, v]) => [k, v === "" ? undefined : v]));

export async function saveItem(itemId: string | null, _: ActionResult<unknown> | undefined, form: FormData) {
  const input = formToObject(form);
  const res = itemId
    ? await runAction((a) => updateItem(a, itemId, input))
    : await runAction((a) => createItem(a, input as never));
  if (!res.ok) return res;
  revalidatePath("/items");
  redirect(`/items/${itemId ?? (res.data as { id: string }).id}`);
}

export async function removeItem(itemId: string) {
  const res = await runAction((a) => deleteItem(a, itemId));
  if (!res.ok) return res;
  revalidatePath("/items");
  redirect("/items");
}

export async function moveItem(itemId: string, form: FormData) {
  await runAction((a) =>
    transferItem(a, itemId, String(form.get("toWarehouseId") ?? ""), String(form.get("note") ?? "")),
  );
  revalidatePath(`/items/${itemId}`);
}
