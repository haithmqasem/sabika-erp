import { apiRoute } from "@/server/api";
import { scrapPrices } from "@/server/services/scrap";

export const GET = apiRoute(async ({ actor }) => ({ data: await scrapPrices(actor) }));
