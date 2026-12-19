import { apiRoute, readJson } from "@/server/api";
import { reverseJournal } from "@/server/services/journal";
import { parseInput, ReasonBody } from "@/server/validate";

export const POST = apiRoute<{ id: string }>(
  async ({ actor, params, req }) => {
    const b = parseInput(ReasonBody, await readJson(req));
    return { data: await reverseJournal(actor, params.id, b.reason) };
  },
  { status: 201 },
);
