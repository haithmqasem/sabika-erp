import { apiRoute, query, readJson } from "@/server/api";
import { createVoucher, listVouchers } from "@/server/services/vouchers";

export const GET = apiRoute(async ({ actor, req }) => await listVouchers(actor, query(new URL(req.url)) as never));

export const POST = apiRoute(
  async ({ actor, req }) => ({ data: await createVoucher(actor, (await readJson(req)) as never) }),
  {
    status: 201,
  },
);
