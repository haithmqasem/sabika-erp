import { z } from "zod";
import { apiRoute, readJson } from "@/server/api";
import { cancelInvoice, getInvoice } from "@/server/services/sales";
import { parseInput } from "@/server/validate";

const Body = z.object({ reason: z.string().trim().min(1, "validation").max(300) });

export const POST = apiRoute<{ id: string }>(async ({ actor, params, req }) => {
  const body = parseInput(Body, await readJson(req));
  const inv = await getInvoice(actor, params.id);
  return { data: await cancelInvoice(actor, inv.id, body.reason) };
});
