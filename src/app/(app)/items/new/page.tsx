import { db } from "@/lib/db";
import { latestPrices } from "@/lib/prices";
import { requireSession } from "@/lib/session";
import { ItemForm } from "./ItemForm";

export const dynamic = "force-dynamic";

export default async function NewItemPage() {
  await requireSession(["STOREKEEPER"]);
  const [categories, warehouses, prices] = await Promise.all([
    db.category.findMany({ orderBy: { name: "asc" } }),
    db.warehouse.findMany({ where: { active: true }, orderBy: { code: "asc" } }),
    latestPrices(),
  ]);
  return (
    <div>
      <h1 className="page-title">إدخال قطعة جديدة</h1>
      <ItemForm
        categories={categories.map((c) => ({ id: c.id, name: c.name }))}
        warehouses={warehouses.map((w) => ({ id: w.id, name: w.name }))}
        karats={prices.map((p) => ({ id: p.karatId, name: p.karat, pricePerGram: p.pricePerGram }))}
      />
    </div>
  );
}
