"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { runAction } from "@/server/action";
import type { ActionResult } from "@/server/errors";
import { createAccount, updateAccount } from "@/server/services/accounts";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
type Flow = "OPERATING" | "INVESTING" | "FINANCING";

export async function addAccountAction(parentId: string, _: ActionResult<unknown> | undefined, f: FormData) {
  const res = await runAction((a) =>
    createAccount(a, {
      parentId,
      code: text(f, "code"),
      name: text(f, "name"),
      nameEn: text(f, "nameEn"),
      isGroup: f.get("isGroup") !== null,
      cashFlow: (text(f, "cashFlow") || undefined) as Flow | undefined,
    }),
  );
  if (!res.ok) return res;
  revalidatePath("/accounts");
  redirect(`/accounts#a-${res.data.id}`);
}

export async function editAccountAction(id: string, _: ActionResult<unknown> | undefined, f: FormData) {
  const res = await runAction((a) =>
    updateAccount(a, id, {
      name: text(f, "name"),
      nameEn: text(f, "nameEn"),
      isGroup: f.get("isGroup") !== null,
      cashFlow: text(f, "cashFlow") as Flow,
      active: f.get("active") !== null,
    }),
  );
  if (!res.ok) return res;
  revalidatePath("/accounts");
  redirect(`/accounts#a-${id}`);
}
