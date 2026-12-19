import { apiRoute, readJson } from "@/server/api";
import { paySupplier } from "@/server/services/suppliers";

export const POST = apiRoute<{ id: string }>(
  async ({ actor, params, req }) => ({ data: await paySupplier(actor, params.id, (await readJson(req)) as never) }),
  { status: 201 },
);
