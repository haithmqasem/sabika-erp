import { apiRoute, query, readJson } from "@/server/api";
import { createItem, listItems } from "@/server/services/items";

export const GET = apiRoute(async ({ actor, url }) => listItems(actor, query(url)));

export const POST = apiRoute(
  async ({ actor, req }) => ({ data: await createItem(actor, (await readJson(req)) as never) }),
  { status: 201 },
);
