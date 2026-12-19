import { apiRoute, query, readJson } from "@/server/api";
import { createJournal, listJournal } from "@/server/services/journal";

export const GET = apiRoute(async ({ actor, req }) => await listJournal(actor, query(new URL(req.url)) as never));

export const POST = apiRoute(
  async ({ actor, req }) => ({ data: await createJournal(actor, (await readJson(req)) as never) }),
  {
    status: 201,
  },
);
