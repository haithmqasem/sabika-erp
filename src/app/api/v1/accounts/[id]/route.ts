import { apiRoute, readJson } from "@/server/api";
import { updateAccount } from "@/server/services/accounts";

export const PATCH = apiRoute<{ id: string }>(async ({ actor, params, req }) => ({
  data: await updateAccount(actor, params.id, (await readJson(req)) as never),
}));
