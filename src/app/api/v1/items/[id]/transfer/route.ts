import { z } from "zod";
import { apiRoute, readJson } from "@/server/api";
import { getItem, transferItem } from "@/server/services/items";
import { parseInput } from "@/server/validate";

const Body = z.object({ warehouseId: z.string().min(1, "warehouseRequired"), note: z.string().max(200).optional() });

export const POST = apiRoute<{ id: string }>(async ({ actor, params, req }) => {
  const body = parseInput(Body, await readJson(req));
  const item = await getItem(actor, params.id);
  await transferItem(actor, item.id, body.warehouseId, body.note);
  return { data: await getItem(actor, item.id) };
});
