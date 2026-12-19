import { apiRoute } from "@/server/api";
import { listCashBoxes } from "@/server/services/settings";

export const GET = apiRoute(async ({ actor }) => ({ data: await listCashBoxes(actor) }));
