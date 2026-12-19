import { apiRoute, readJson } from "@/server/api";
import { createPurchaseReturn, PurchaseReturnBody } from "@/server/services/purchases";
import { parseInput } from "@/server/validate";

export const POST = apiRoute<{ id: string }>(
  async ({ actor, params, req }) => {
    const b = parseInput(PurchaseReturnBody, await readJson(req));
    return { data: await createPurchaseReturn(actor, params.id, b.lineIds, b.reason) };
  },
  { status: 201 },
);
