import { apiRoute, readJson } from "@/server/api";
import { disposeScrap, listDisposals } from "@/server/services/scrap";

export const GET = apiRoute(async ({ actor }) => ({ data: await listDisposals(actor) }));

export const POST = apiRoute(
  async ({ actor, req }) => ({ data: await disposeScrap(actor, (await readJson(req)) as never) }),
  { status: 201 },
);
