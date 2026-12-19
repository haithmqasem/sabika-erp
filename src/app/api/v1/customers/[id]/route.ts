import { apiRoute, readJson } from "@/server/api";
import { getCustomer, updateCustomer } from "@/server/services/customers";

type P = { id: string };

export const GET = apiRoute<P>(async ({ actor, params }) => ({ data: await getCustomer(actor, params.id) }));

export const PATCH = apiRoute<P>(async ({ actor, params, req }) => ({
  data: await updateCustomer(actor, params.id, (await readJson(req)) as never),
}));
