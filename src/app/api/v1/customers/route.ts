import { apiRoute } from "@/server/api";
import { listCustomers } from "@/server/services/customers";

export const GET = apiRoute(async ({ actor }) => ({ data: await listCustomers(actor) }));
