import type { Locale } from "@/i18n";

/** اسم التصنيف حسب اللغة، مع الرجوع للعربي إن لم تتوفر ترجمة */
export const categoryName = (c: { name: string; nameEn: string | null }, l: Locale) =>
  l === "en" && c.nameEn ? c.nameEn : c.name;
