import "server-only";
import { createHash } from "node:crypto";
import { redirect } from "next/navigation";
import { cache } from "react";
import { db } from "@/lib/db";
import { can, canAny, type Permission, type PermissionHolder } from "@/lib/permissions";
import { getSession } from "@/lib/session";
import { AppError, forbidden } from "./errors";

/** من ينفّذ العملية: مستخدم من الواجهة أو نظام خارجي بمفتاح API */
export type Actor = PermissionHolder & {
  kind: "user" | "api";
  userId: string; // لمفتاح API: المستخدم الذي أنشأه
  apiKeyId?: string;
  name: string;
  roleName: string;
  maxDiscountPct: number;
};

const roleInclude = { role: { include: { permissions: true } } } as const;

function toActor(
  kind: Actor["kind"],
  user: { id: string; name: string },
  role: {
    name: string;
    isSuperAdmin: boolean;
    maxDiscountPct: { toString(): string };
    permissions: { permission: string }[];
  },
  apiKeyId?: string,
): Actor {
  return {
    kind,
    userId: user.id,
    apiKeyId,
    name: user.name,
    roleName: role.name,
    isSuperAdmin: role.isSuperAdmin,
    maxDiscountPct: role.isSuperAdmin ? 100 : Number(role.maxDiscountPct.toString()),
    permissions: new Set(role.permissions.map((p) => p.permission)),
  };
}

/**
 * المستخدم الحالي مع صلاحياته، يُقرأ من قاعدة البيانات مرة واحدة لكل طلب.
 * أي تعديل على الدور أو تعطيل المستخدم يسري فوراً دون إعادة تسجيل الدخول.
 */
export const getCurrentActor = cache(async (): Promise<Actor | null> => {
  const session = await getSession();
  if (!session) return null;
  const user = await db.user.findUnique({ where: { id: session.userId }, include: roleInclude });
  if (!user || !user.active) return null;
  return toActor("user", user, user.role);
});

/** للصفحات: يحوّل لصفحة الدخول أو يرفض إن لم تتوفر أي من الصلاحيات */
export async function requirePage(...anyOf: Permission[]): Promise<Actor> {
  const actor = await getCurrentActor();
  if (!actor) redirect("/login");
  if (anyOf.length && !canAny(actor, anyOf)) redirect("/?denied=1");
  return actor;
}

/** للخدمات: يرمي خطأ 403 إن لم تتوفر الصلاحية */
export function assertCan(actor: Actor, p: Permission) {
  if (!can(actor, p)) throw forbidden();
}

export function assertCanAny(actor: Actor, ps: Permission[]) {
  if (!canAny(actor, ps)) throw forbidden();
}

// ───── مفاتيح API ─────

export const API_KEY_PREFIX = "sbk_";
export const hashApiKey = (key: string) => createHash("sha256").update(key).digest("hex");

export async function actorFromApiKey(authorization: string | null): Promise<Actor> {
  const key = authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
  if (!key?.startsWith(API_KEY_PREFIX)) throw new AppError("invalidApiKey", 401);
  const apiKey = await db.apiKey.findUnique({
    where: { keyHash: hashApiKey(key) },
    include: { ...roleInclude, createdBy: true },
  });
  const expired = apiKey?.expiresAt && apiKey.expiresAt < new Date();
  if (!apiKey || apiKey.revokedAt || expired || !apiKey.createdBy.active) throw new AppError("invalidApiKey", 401);
  // تحديث آخر استخدام بدون انتظار، حتى لا يبطئ الطلب
  void db.apiKey.update({ where: { id: apiKey.id }, data: { lastUsedAt: new Date() } }).catch(() => {});
  return toActor("api", { id: apiKey.createdById, name: `API: ${apiKey.name}` }, apiKey.role, apiKey.id);
}
