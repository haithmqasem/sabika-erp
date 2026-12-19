import { apiRoute, query, readJson } from "@/server/api";
import { createScrapPurchase, listScrapPurchases } from "@/server/services/scrap";

export const GET = apiRoute(async ({ actor, url }) => listScrapPurchases(actor, query(url)));

export const POST = apiRoute(
  async ({ actor, req }) => ({ data: await createScrapPurchase(actor, (await readJson(req)) as never) }),
  { status: 201 },
);
