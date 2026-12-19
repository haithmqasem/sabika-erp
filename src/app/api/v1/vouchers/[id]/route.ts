import { apiRoute } from "@/server/api";
import { getVoucher } from "@/server/services/vouchers";

export const GET = apiRoute<{ id: string }>(async ({ actor, params }) => ({
  data: await getVoucher(actor, params.id),
}));
