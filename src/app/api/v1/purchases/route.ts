import { apiRoute, query, readJson } from "@/server/api";
import { createPurchase, listPurchases } from "@/server/services/purchases";

export const GET = apiRoute(async ({ actor, url }) => listPurchases(actor, query(url)));

export const POST = apiRoute(
  async ({ actor, req }) => ({ data: await createPurchase(actor, (await readJson(req)) as never) }),
  { status: 201 },
);
