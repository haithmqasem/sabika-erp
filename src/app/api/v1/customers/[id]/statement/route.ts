import { apiRoute, query } from "@/server/api";
import { customerStatement } from "@/server/services/customers";

export const GET = apiRoute<{ id: string }>(async ({ actor, params, req }) => ({
  data: await customerStatement(actor, params.id, query(new URL(req.url))),
}));
