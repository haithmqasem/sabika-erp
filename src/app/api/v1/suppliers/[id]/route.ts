import { apiRoute, readJson } from "@/server/api";
import { getSupplier, updateSupplier } from "@/server/services/suppliers";

type P = { id: string };

export const GET = apiRoute<P>(async ({ actor, params }) => ({ data: await getSupplier(actor, params.id) }));

export const PATCH = apiRoute<P>(async ({ actor, params, req }) => ({
  data: await updateSupplier(actor, params.id, (await readJson(req)) as never),
}));
