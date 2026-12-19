import { apiRoute } from "@/server/api";
import { getSupplier, supplierStatement } from "@/server/services/suppliers";

export const GET = apiRoute<{ id: string }>(async ({ actor, params }) => {
  const supplier = await getSupplier(actor, params.id);
  return { data: { supplier, entries: await supplierStatement(actor, supplier.id) } };
});
