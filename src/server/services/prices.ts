import { z } from "zod";
import { db } from "@/lib/db";
import { latestPrices } from "@/lib/prices";
import { audit } from "../audit";
import { assertCan, type Actor } from "../auth";
import { AppError } from "../errors";
import { parseInput } from "../validate";

export async function listCurrentPrices(actor: Actor) {
  assertCan(actor, "prices.view");
  return latestPrices();
}

export async function priceHistory(actor: Actor, limit = 30) {
  assertCan(actor, "prices.view");
  return db.goldPrice.findMany({
    orderBy: { effectiveAt: "desc" },
    take: limit,
    include: { karat: true, createdBy: true },
  });
}

export const UpdatePricesInput = z.object({
  prices: z
    .array(z.object({ karat: z.string().min(1), pricePerGram: z.number().positive() }))
    .min(1)
    .max(20),
});

/** تحديث أسعار الجرام. العيار يُحدَّد باسمه ("21") أو بمعرّفه */
export async function updatePrices(actor: Actor, input: z.input<typeof UpdatePricesInput>) {
  assertCan(actor, "prices.update");
  const { prices } = parseInput(UpdatePricesInput, input);
  const karats = await db.karat.findMany({ where: { active: true } });
  const rows = prices.map((p) => {
    const karat = karats.find((k) => k.id === p.karat || k.name === p.karat);
    if (!karat) throw new AppError("notFound", 404, { field: `karat:${p.karat}` });
    return { karatId: karat.id, pricePerGram: p.pricePerGram, createdById: actor.userId };
  });
  await db.$transaction(async (tx) => {
    await tx.goldPrice.createMany({ data: rows });
    await audit(tx, actor, "prices.update", "GoldPrice", null, { prices });
  });
  return latestPrices();
}
