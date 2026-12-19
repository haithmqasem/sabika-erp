import { db } from "./db";

/** آخر سعر مسجّل لكل عيار نشط */
export async function latestPrices() {
  const karats = await db.karat.findMany({
    where: { active: true },
    orderBy: { purity: "desc" },
    include: { prices: { orderBy: { effectiveAt: "desc" }, take: 1 } },
  });
  return karats.map((k) => ({
    karatId: k.id,
    karat: k.name,
    purity: Number(k.purity),
    pricePerGram: k.prices[0] ? Number(k.prices[0].pricePerGram) : null,
    buyPricePerGram: k.prices[0]?.buyPricePerGram ? Number(k.prices[0].buyPricePerGram) : null,
    effectiveAt: k.prices[0]?.effectiveAt ?? null,
  }));
}
