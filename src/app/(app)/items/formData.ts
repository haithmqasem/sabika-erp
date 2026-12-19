import type { Locale } from "@/i18n";
import { db } from "@/lib/db";
import { categoryName } from "@/lib/labels";
import { latestPrices } from "@/lib/prices";

/** قوائم الاختيار المشتركة بين صفحتي الإدخال والتعديل */
export async function itemFormOptions(locale: Locale) {
  const [categories, warehouses, prices] = await Promise.all([
    db.category.findMany({ orderBy: { name: "asc" } }),
    db.warehouse.findMany({ where: { active: true }, orderBy: { code: "asc" } }),
    latestPrices(),
  ]);
  // المخزن الرئيسي أولاً ليكون الاختيار الافتراضي
  warehouses.sort((a, b) => Number(b.code === "MAIN") - Number(a.code === "MAIN"));
  return {
    categories: categories.map((c) => ({ id: c.id, name: categoryName(c, locale), zeroRated: c.zeroRated })),
    warehouses: warehouses.map((w) => ({ id: w.id, name: w.name })),
    karats: prices.map((p) => ({
      id: p.karatId,
      name: p.karat,
      purity: p.purity,
      pricePerGram: p.pricePerGram,
      buyPricePerGram: p.buyPricePerGram,
    })),
  };
}
