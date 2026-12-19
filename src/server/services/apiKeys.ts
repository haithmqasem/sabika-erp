import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "../audit";
import { API_KEY_PREFIX, assertCan, hashApiKey, type Actor } from "../auth";
import { AppError, notFound } from "../errors";
import { parseInput } from "../validate";
import { assertCanGrantRole } from "./roles";

export async function listApiKeys(actor: Actor) {
  assertCan(actor, "api_keys.manage");
  return db.apiKey.findMany({
    orderBy: [{ revokedAt: { sort: "asc", nulls: "first" } }, { createdAt: "desc" }],
    select: {
      id: true,
      name: true,
      prefix: true,
      lastUsedAt: true,
      expiresAt: true,
      revokedAt: true,
      createdAt: true,
      role: { select: { id: true, name: true } },
      createdBy: { select: { name: true } },
    },
  });
}

export const CreateApiKeyInput = z.object({
  name: z.string().trim().min(1, "nameRequired").max(80),
  roleId: z.string().min(1),
  expiresAt: z.coerce.date().optional(),
});

/** يُرجع المفتاح كاملاً مرة واحدة فقط؛ قاعدة البيانات تحفظ الـ hash */
export async function createApiKey(actor: Actor, input: z.input<typeof CreateApiKeyInput>) {
  assertCan(actor, "api_keys.manage");
  const d = parseInput(CreateApiKeyInput, input);
  const role = await assertCanGrantRole(actor, d.roleId);
  // مفاتيح API لا تأخذ دور مدير النظام: الأنظمة الخارجية تحتاج أقل صلاحية ممكنة
  if (role.isSuperAdmin) throw new AppError("systemRole", 409);
  const key = API_KEY_PREFIX + randomBytes(24).toString("base64url");
  return db.$transaction(async (tx) => {
    const created = await tx.apiKey.create({
      data: {
        name: d.name,
        roleId: d.roleId,
        expiresAt: d.expiresAt,
        prefix: key.slice(0, 10),
        keyHash: hashApiKey(key),
        createdById: actor.userId,
      },
    });
    await audit(tx, actor, "api_key.create", "ApiKey", created.id, { name: d.name, roleId: d.roleId });
    return { id: created.id, key };
  });
}

export async function revokeApiKey(actor: Actor, id: string) {
  assertCan(actor, "api_keys.manage");
  const key = await db.apiKey.findUnique({ where: { id } });
  if (!key) throw notFound();
  await db.$transaction(async (tx) => {
    await tx.apiKey.update({ where: { id }, data: { revokedAt: new Date() } });
    await audit(tx, actor, "api_key.revoke", "ApiKey", id, { name: key.name });
  });
}
