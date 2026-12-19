import type { Locale } from "@/i18n";

const tag = (l: Locale) => (l === "ar" ? "ar-SA" : "en-US");

export const fmtMoney = (n: number | string | { toString(): string }, l: Locale) =>
  Number(n.toString()).toLocaleString(tag(l), { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const fmtWeight = (n: number | string | { toString(): string }, l: Locale) =>
  Number(n.toString()).toLocaleString(tag(l), { minimumFractionDigits: 3, maximumFractionDigits: 3 });

export const fmtInt = (n: number, l: Locale) => n.toLocaleString(tag(l));

export const fmtDate = (d: Date, l: Locale) =>
  d.toLocaleString(tag(l), { dateStyle: "medium", timeStyle: "short", calendar: "gregory" });

/** التاريخ الهجري (أم القرى) للتقارير الرسمية */
export const fmtHijri = (d: Date, l: Locale) =>
  d.toLocaleDateString(l === "ar" ? "ar-SA-u-ca-islamic-umalqura" : "en-u-ca-islamic-umalqura", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

/** تاريخ ميلادي قصير (يوم/شهر/سنة) */
export const fmtDay = (d: Date, l: Locale) =>
  d.toLocaleDateString(tag(l), { year: "numeric", month: "2-digit", day: "2-digit", calendar: "gregory" });
