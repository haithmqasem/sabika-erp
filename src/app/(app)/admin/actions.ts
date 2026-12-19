"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { runAction } from "@/server/action";
import type { ActionResult } from "@/server/errors";
import { createApiKey, revokeApiKey } from "@/server/services/apiKeys";
import { deleteRole, saveRole } from "@/server/services/roles";
import { createUser, updateUser } from "@/server/services/users";

type Prev = ActionResult<unknown> | undefined;
const str = (f: FormData, k: string) => String(f.get(k) ?? "");

export async function addUser(_: Prev, f: FormData) {
  const res = await runAction((a) =>
    createUser(a, {
      name: str(f, "name"),
      username: str(f, "username"),
      password: str(f, "password"),
      roleId: str(f, "roleId"),
      branchId: str(f, "branchId"),
    }),
  );
  if (res.ok) revalidatePath("/admin/users");
  return res;
}

export async function editUser(id: string, _: Prev, f: FormData) {
  const res = await runAction((a) =>
    updateUser(a, id, {
      name: str(f, "name"),
      roleId: str(f, "roleId"),
      active: f.get("active") === "on",
      branchId: str(f, "branchId"),
      password: str(f, "password"),
    }),
  );
  if (!res.ok) return res;
  revalidatePath("/admin/users");
  redirect("/admin/users");
}

export async function storeRole(id: string | null, _: Prev, f: FormData) {
  const res = await runAction((a) =>
    saveRole(a, id, {
      name: str(f, "name"),
      description: str(f, "description"),
      maxDiscountPct: Number(f.get("maxDiscountPct") ?? 0),
      permissions: f.getAll("permission").map(String),
    }),
  );
  if (!res.ok) return res;
  revalidatePath("/admin/roles");
  redirect("/admin/roles");
}

export async function removeRole(id: string) {
  const res = await runAction((a) => deleteRole(a, id));
  if (!res.ok) return res;
  revalidatePath("/admin/roles");
  redirect("/admin/roles");
}

export async function addApiKey(_: Prev, f: FormData) {
  const expires = str(f, "expiresAt");
  const res = await runAction((a) =>
    createApiKey(a, { name: str(f, "name"), roleId: str(f, "roleId"), expiresAt: expires || undefined }),
  );
  if (res.ok) revalidatePath("/admin/api-keys");
  return res;
}

export async function revokeKey(id: string) {
  await runAction((a) => revokeApiKey(a, id));
  revalidatePath("/admin/api-keys");
}
