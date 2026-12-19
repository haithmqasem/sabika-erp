import { z } from "zod";
import { db } from "@/lib/db";
import { isPermission } from "@/lib/permissions";
import { audit } from "../audit";
import { assertCan, type Actor } from "../auth";
import { AppError, forbidden, notFound } from "../errors";
import { parseInput } from "../validate";

export async function listRoles(actor: Actor) {
  assertCan(actor, "users.view");
  const roles = await db.role.findMany({
    orderBy: [{ isSuperAdmin: "desc" }, { isSystem: "desc" }, { name: "asc" }],
    include: { permissions: true, _count: { select: { users: true, apiKeys: true } } },
  });
  return roles.map((r) => ({
    id: r.id,
    name: r.name,
    description: r.description,
    isSystem: r.isSystem,
    isSuperAdmin: r.isSuperAdmin,
    maxDiscountPct: Number(r.maxDiscountPct),
    permissions: r.permissions.map((p) => p.permission),
    userCount: r._count.users,
    apiKeyCount: r._count.apiKeys,
  }));
}

/**
 * يمنع تصعيد الصلاحيات: من ليس مدير نظام لا يمنح دوراً فيه صلاحيات لا يملكها،
 * ولا يمنح دور مدير النظام أبداً.
 */
export async function assertCanGrantRole(actor: Actor, roleId: string) {
  const role = await db.role.findUnique({ where: { id: roleId }, include: { permissions: true } });
  if (!role) throw new AppError("validation", 422, { field: "roleId" });
  if (actor.isSuperAdmin) return role;
  if (role.isSuperAdmin || role.permissions.some((p) => !actor.permissions.has(p.permission))) throw forbidden();
  return role;
}

export const RoleInput = z.object({
  name: z.string().trim().min(1, "nameRequired").max(60),
  description: z.string().trim().max(200).optional(),
  maxDiscountPct: z.coerce.number().min(0, "discountPctRange").max(100, "discountPctRange").default(0),
  permissions: z.array(z.string().refine(isPermission, "validation")).default([]),
});

export async function saveRole(actor: Actor, id: string | null, input: z.input<typeof RoleInput>) {
  assertCan(actor, "roles.manage");
  const d = parseInput(RoleInput, input);
  const existing = id ? await db.role.findUnique({ where: { id } }) : null;
  if (id && !existing) throw notFound();
  if (existing?.isSuperAdmin) throw new AppError("systemRole", 409);
  // لا يمنح أحد صلاحية لا يملكها هو
  if (!actor.isSuperAdmin && d.permissions.some((p) => !actor.permissions.has(p))) throw forbidden();
  const dup = await db.role.findUnique({ where: { name: d.name } });
  if (dup && dup.id !== id) throw new AppError("roleNameTaken", 409);

  return db.$transaction(async (tx) => {
    const fields = { name: d.name, description: d.description || null, maxDiscountPct: d.maxDiscountPct };
    const role = id ? await tx.role.update({ where: { id }, data: fields }) : await tx.role.create({ data: fields });
    await tx.rolePermission.deleteMany({ where: { roleId: role.id } });
    await tx.rolePermission.createMany({ data: d.permissions.map((permission) => ({ roleId: role.id, permission })) });
    await audit(tx, actor, id ? "role.update" : "role.create", "Role", role.id, d);
    return role;
  });
}

export async function deleteRole(actor: Actor, id: string) {
  assertCan(actor, "roles.manage");
  const role = await db.role.findUnique({
    where: { id },
    include: { _count: { select: { users: true, apiKeys: true } } },
  });
  if (!role) throw notFound();
  if (role.isSystem || role.isSuperAdmin) throw new AppError("systemRole", 409);
  if (role._count.users + role._count.apiKeys > 0) throw new AppError("roleInUse", 409);
  await db.$transaction(async (tx) => {
    await tx.role.delete({ where: { id } });
    await audit(tx, actor, "role.delete", "Role", id, { name: role.name });
  });
}
