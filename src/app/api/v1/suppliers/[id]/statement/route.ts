import { apiRoute, query } from "@/server/api";
import { getSupplier, supplierStatement } from "@/server/services/suppliers";

export const GET = apiRoute<{ id: string }>(async ({ actor, params, url }) => {
  const supplier = await getSupplier(actor, params.id);
  return { data: { supplier, ...(await supplierStatement(actor, supplier.id, query(url))) } };
});
