import { apiRoute, readJson } from "@/server/api";
import { deleteItem, getItem, updateItem } from "@/server/services/items";

type P = { id: string };

export const GET = apiRoute<P>(async ({ actor, params }) => ({ data: await getItem(actor, params.id) }));

export const PATCH = apiRoute<P>(async ({ actor, params, req }) => {
  const item = await getItem(actor, params.id);
  return { data: await updateItem(actor, item.id, (await readJson(req)) as never) };
});

export const DELETE = apiRoute<P>(async ({ actor, params }) => {
  const item = await getItem(actor, params.id);
  await deleteItem(actor, item.id);
});
