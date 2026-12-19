import { apiRoute } from "@/server/api";
import { scrapStock } from "@/server/services/scrap";

export const GET = apiRoute(async ({ actor }) => ({ data: await scrapStock(actor) }));
