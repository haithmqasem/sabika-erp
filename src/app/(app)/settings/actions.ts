"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { runAction } from "@/server/action";
import type { ActionResult } from "@/server/errors";
import { updateCompany } from "@/server/services/company";
import { saveBank, saveBranch, saveCashBox } from "@/server/services/settings";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim() || undefined;
const active = (f: FormData, id: string | null) => f.get("active") !== null || id === null;

async function done<T>(res: ActionResult<T>, path: string) {
  if (!res.ok) return res;
  revalidatePath(path);
  redirect(path);
}

export async function saveBranchAction(id: string | null, _: ActionResult<unknown> | undefined, f: FormData) {
  const input = {
    code: String(f.get("code") ?? ""),
    name: String(f.get("name") ?? ""),
    address: text(f, "address"),
    phone: text(f, "phone"),
    active: active(f, id),
    defaultCashBoxId: text(f, "defaultCashBoxId") ?? null,
    defaultBankId: text(f, "defaultBankId") ?? null,
  };
  return done(await runAction((a) => saveBranch(a, id, input)), "/settings/branches");
}

export async function saveCashBoxAction(id: string | null, _: ActionResult<unknown> | undefined, f: FormData) {
  const input = {
    code: String(f.get("code") ?? ""),
    name: String(f.get("name") ?? ""),
    branchId: String(f.get("branchId") ?? ""),
    accountId: String(f.get("accountId") ?? ""),
    active: active(f, id),
  };
  return done(await runAction((a) => saveCashBox(a, id, input)), "/settings/cash-boxes");
}

export async function saveBankAction(id: string | null, _: ActionResult<unknown> | undefined, f: FormData) {
  const input = {
    code: String(f.get("code") ?? ""),
    name: String(f.get("name") ?? ""),
    accountNumber: text(f, "accountNumber"),
    iban: text(f, "iban"),
    branchId: text(f, "branchId") ?? null,
    parentAccountId: text(f, "parentAccountId") ?? null,
    active: active(f, id),
  };
  return done(await runAction((a) => saveBank(a, id, input)), "/settings/banks");
}

export async function saveCompanyAction(_: ActionResult<unknown> | undefined, f: FormData) {
  const input = Object.fromEntries(
    ["nameAr", "nameEn", "crNumber", "vatNumber", "addressAr", "addressEn", "phone", "email", "website", "logo"].map(
      (k) => [k, String(f.get(k) ?? "")],
    ),
  );
  const res = await runAction((a) => updateCompany(a, input as never));
  if (res.ok) revalidatePath("/", "layout");
  return res.ok ? { ok: true as const, data: undefined } : res;
}
