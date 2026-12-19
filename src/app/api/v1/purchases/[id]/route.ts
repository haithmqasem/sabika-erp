import { apiRoute } from "@/server/api";
import { getPurchase } from "@/server/services/purchases";

export const GET = apiRoute<{ id: string }>(async ({ actor, params }) => ({
  data: await getPurchase(actor, params.id),
}));
