import { apiRoute, readJson } from "@/server/api";
import { listCurrentPrices, updatePrices } from "@/server/services/prices";

export const GET = apiRoute(async ({ actor }) => ({ data: await listCurrentPrices(actor) }));

export const POST = apiRoute(async ({ actor, req }) => ({
  data: await updatePrices(actor, (await readJson(req)) as never),
}));
