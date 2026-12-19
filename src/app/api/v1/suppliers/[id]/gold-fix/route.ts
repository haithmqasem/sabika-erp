import { apiRoute, readJson } from "@/server/api";
import { fixGold } from "@/server/services/suppliers";

export const POST = apiRoute<{ id: string }>(
  async ({ actor, params, req }) => ({ data: await fixGold(actor, params.id, (await readJson(req)) as never) }),
  { status: 201 },
);
