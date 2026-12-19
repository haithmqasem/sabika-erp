import { z } from "zod";
import { db } from "@/lib/db";
import { assertCan, type Actor } from "../auth";
import { cursorArgs, PageQuery, paginate, parseInput } from "../validate";

export const AuditFilters = PageQuery.extend({
  entity: z.string().optional(),
  userId: z.string().optional(),
});

export async function listAudit(actor: Actor, filters: z.input<typeof AuditFilters>) {
  assertCan(actor, "audit.view");
  const f = parseInput(AuditFilters, filters);
  const rows = await db.auditLog.findMany({
    where: { ...(f.entity && { entity: f.entity }), ...(f.userId && { userId: f.userId }) },
    include: { user: { select: { name: true } }, apiKey: { select: { name: true } } },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    ...cursorArgs(f),
  });
  return paginate(rows, f.limit);
}
