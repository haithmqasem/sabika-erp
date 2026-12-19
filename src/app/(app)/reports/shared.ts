import type { Locale } from "@/i18n";
import { fmtDate, fmtMoney } from "@/lib/format";

export type SP = Record<string, string | undefined>;

/** يحذف الحقول الفارغة من الاستعلام (النموذج يرسل from= فارغاً) */
export const clean = (sp: SP) =>
  Object.fromEntries(Object.entries(sp).filter(([, v]) => v !== undefined && v !== "")) as SP;

export const periodLabel = (sp: SP, l: Locale, t: { from: string; to: string }) =>
  [
    sp.from && `${t.from} ${fmtDate(new Date(sp.from), l).split(",")[0]}`,
    sp.to && `${t.to} ${fmtDate(new Date(sp.to), l).split(",")[0]}`,
  ]
    .filter(Boolean)
    .join(" · ");

export const money = (n: number, l: Locale) => (n === 0 ? "" : fmtMoney(n, l));

export const accName = (a: { name: string; nameEn?: string | null }, l: Locale) => (l === "en" && a.nameEn) || a.name;

export const exportHref = (report: string, sp: SP) =>
  `/reports/export/${report}?${new URLSearchParams(clean(sp) as Record<string, string>)}`;
