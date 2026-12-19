import { z } from "zod";
import { apiRoute, readJson } from "@/server/api";
import { cancelScrapPurchase } from "@/server/services/scrap";
import { parseInput } from "@/server/validate";

const Body = z.object({ reason: z.string().trim().min(1, "validation").max(300) });

export const POST = apiRoute<{ id: string }>(async ({ actor, params, req }) => {
  const body = parseInput(Body, await readJson(req));
  return { data: await cancelScrapPurchase(actor, params.id, body.reason) };
});
