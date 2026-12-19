import { ar, type Dict } from "./ar";
import { en } from "./en";

export const locales = ["ar", "en"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "ar";
export const LOCALE_COOKIE = "sabika_locale";

export const dictionaries: Record<Locale, Dict> = { ar, en };
export type { Dict };

export const isLocale = (v: unknown): v is Locale => locales.includes(v as Locale);
export const dirOf = (l: Locale) => (l === "ar" ? "rtl" : "ltr");

/** استبدال المتغيرات داخل النص: fill("عيار {n}", { n: 21 }) */
export function fill(text: string, vars: Record<string, string | number>) {
  return text.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? `{${k}}`));
}
