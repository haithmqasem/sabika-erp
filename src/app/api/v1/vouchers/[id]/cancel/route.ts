import { apiRoute, readJson } from "@/server/api";
import { cancelVoucher } from "@/server/services/vouchers";
import { parseInput, ReasonBody } from "@/server/validate";

export const POST = apiRoute<{ id: string }>(async ({ actor, params, req }) => {
  const b = parseInput(ReasonBody, await readJson(req));
  return { data: await cancelVoucher(actor, params.id, b.reason) };
});
