import { apiRoute } from "@/server/api";
import { listWarehouses } from "@/server/services/warehouses";

export const GET = apiRoute(async ({ actor }) => ({ data: await listWarehouses(actor) }));
