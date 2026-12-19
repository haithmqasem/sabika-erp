import { apiRoute, query, readJson } from "@/server/api";
import { createCustomer, listCustomers } from "@/server/services/customers";

export const GET = apiRoute(async ({ actor, req }) => ({
  data: await listCustomers(actor, query(new URL(req.url)) as never),
}));

export const POST = apiRoute(
  async ({ actor, req }) => ({ data: await createCustomer(actor, (await readJson(req)) as never) }),
  {
    status: 201,
  },
);
