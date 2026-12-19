import type { Prisma } from "@prisma/client";
import type { Actor } from "./auth";

type Tx = Prisma.TransactionClient;

/** تسجيل عملية حساسة في سجل التدقيق، داخل نفس الـ transaction */
export function audit(
  tx: Tx,
  actor: Actor,
  action: string,
  entity: string,
  entityId: string | null,
  data?: Prisma.InputJsonValue,
) {
  return tx.auditLog.create({
    data: { action, entity, entityId, userId: actor.userId, apiKeyId: actor.apiKeyId, data },
  });
}
