import type { Locale } from "@/i18n";

const tag = (l: Locale) => (l === "ar" ? "ar-SA" : "en-US");

export const fmtMoney = (n: number | string | { toString(): string }, l: Locale) =>
  Number(n.toString()).toLocaleString(tag(l), { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const fmtWeight = (n: number | string | { toString(): string }, l: Locale) =>
  Number(n.toString()).toLocaleString(tag(l), { minimumFractionDigits: 3, maximumFractionDigits: 3 });

export const fmtInt = (n: number, l: Locale) => n.toLocaleString(tag(l));

export const fmtDate = (d: Date, l: Locale) =>
  d.toLocaleString(tag(l), { dateStyle: "medium", timeStyle: "short", calendar: "gregory" });
