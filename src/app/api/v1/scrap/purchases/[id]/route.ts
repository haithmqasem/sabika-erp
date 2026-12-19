import { apiRoute } from "@/server/api";
import { getScrapPurchase } from "@/server/services/scrap";

export const GET = apiRoute<{ id: string }>(async ({ actor, params }) => ({
  data: await getScrapPurchase(actor, params.id),
}));
