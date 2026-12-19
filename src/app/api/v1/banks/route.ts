import { apiRoute } from "@/server/api";
import { listBanks } from "@/server/services/settings";

export const GET = apiRoute(async ({ actor }) => ({ data: await listBanks(actor) }));
