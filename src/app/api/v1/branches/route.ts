import { apiRoute } from "@/server/api";
import { listBranches } from "@/server/services/settings";

export const GET = apiRoute(async ({ actor }) => ({ data: await listBranches(actor) }));
