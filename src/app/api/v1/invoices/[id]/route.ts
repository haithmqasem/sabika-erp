import { apiRoute } from "@/server/api";
import { getInvoice } from "@/server/services/sales";

export const GET = apiRoute<{ id: string }>(async ({ actor, params }) => ({
  data: await getInvoice(actor, params.id),
}));
