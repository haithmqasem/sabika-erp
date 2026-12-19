import { z } from "zod";
import { apiRoute, readJson } from "@/server/api";
import { createReturn, getInvoice } from "@/server/services/sales";
import { parseInput } from "@/server/validate";

const Body = z.object({
  lineIds: z.array(z.string()).min(1, "nothingSelected"),
  reason: z.string().max(300).optional(),
});

export const POST = apiRoute<{ id: string }>(
  async ({ actor, params, req }) => {
    const body = parseInput(Body, await readJson(req));
    const inv = await getInvoice(actor, params.id);
    return { data: await createReturn(actor, inv.id, body.lineIds, body.reason) };
  },
  { status: 201 },
);
