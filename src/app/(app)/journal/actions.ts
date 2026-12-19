"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { runAction } from "@/server/action";
import type { ActionResult } from "@/server/errors";
import { createJournal, reverseJournal, type JournalInputT } from "@/server/services/journal";

const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim() || undefined;

export async function postJournalAction(kind: "MANUAL" | "OPENING", _: ActionResult<unknown> | undefined, f: FormData) {
  let lines: JournalInputT["lines"];
  try {
    lines = JSON.parse(String(f.get("lines") ?? "[]"));
  } catch {
    return { ok: false as const, error: "validation" as const };
  }
  const res = await runAction((a) =>
    createJournal(a, {
      kind,
      date: text(f, "date"),
      description: String(f.get("description") ?? ""),
      reference: text(f, "reference"),
      branchId: text(f, "branchId"),
      lines,
    }),
  );
  if (!res.ok) return res;
  revalidatePath("/journal");
  redirect(`/journal/${res.data.id}`);
}

export async function reverseJournalAction(id: string, _: ActionResult<unknown> | undefined, f: FormData) {
  const res = await runAction((a) => reverseJournal(a, id, text(f, "reason")));
  if (!res.ok) return res;
  revalidatePath("/journal");
  redirect(`/journal/${res.data.id}`);
}
