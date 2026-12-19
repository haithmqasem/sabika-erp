import { getI18n } from "@/i18n/server";
import { db } from "@/lib/db";
import { categoryName } from "@/lib/labels";
import { latestPrices } from "@/lib/prices";
import { requireSession } from "@/lib/session";
import { ItemForm } from "./ItemForm";

export const dynamic = "force-dynamic";

export default async function NewItemPage() {
  await requireSession(["STOREKEEPER"]);
  const { t, locale } = await getI18n();
  const [categories, warehouses, prices] = await Promise.all([
    db.category.findMany({ orderBy: { name: "asc" } }),
    db.warehouse.findMany({ where: { active: true }, orderBy: { code: "desc" } }),
    latestPrices(),
  ]);
  // المخزن الرئيسي أولاً ليكون الاختيار الافتراضي
  warehouses.sort((a, b) => Number(b.code === "MAIN") - Number(a.code === "MAIN"));
  return (
    <div>
      <h1 className="page-title">{t.items.newTitle}</h1>
      <ItemForm
        categories={categories.map((c) => ({ id: c.id, name: categoryName(c, locale) }))}
        warehouses={warehouses.map((w) => ({ id: w.id, name: w.name }))}
        karats={prices.map((p) => ({ id: p.karatId, name: p.karat, pricePerGram: p.pricePerGram }))}
      />
    </div>
  );
}
