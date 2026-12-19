import { apiRoute, readJson } from "@/server/api";
import { createSupplier, listSuppliers } from "@/server/services/suppliers";

export const GET = apiRoute(async ({ actor }) => ({ data: await listSuppliers(actor) }));

export const POST = apiRoute(
  async ({ actor, req }) => ({ data: await createSupplier(actor, (await readJson(req)) as never) }),
  { status: 201 },
);
