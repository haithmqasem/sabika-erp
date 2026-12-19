import { apiRoute, readJson } from "@/server/api";
import { createAccount, listAccounts } from "@/server/services/accounts";

export const GET = apiRoute(async ({ actor }) => ({ data: await listAccounts(actor) }));

export const POST = apiRoute(
  async ({ actor, req }) => ({ data: await createAccount(actor, (await readJson(req)) as never) }),
  {
    status: 201,
  },
);
