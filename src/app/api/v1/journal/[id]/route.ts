import { apiRoute } from "@/server/api";
import { getJournal } from "@/server/services/journal";

export const GET = apiRoute<{ id: string }>(async ({ actor, params }) => ({
  data: await getJournal(actor, params.id),
}));
