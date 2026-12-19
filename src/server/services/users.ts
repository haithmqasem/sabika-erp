import bcrypt from "bcryptjs";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "../audit";
import { assertCan, type Actor } from "../auth";
import { AppError, notFound } from "../errors";
import { parseInput } from "../validate";
import { assertCanGrantRole } from "./roles";

export async function listUsers(actor: Actor) {
  assertCan(actor, "users.view");
  return db.user.findMany({
    orderBy: [{ active: "desc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      username: true,
      active: true,
      lastLoginAt: true,
      createdAt: true,
      role: true,
      branchId: true,
      branch: { select: { name: true } },
    },
  });
}

const username = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9._-]{3,30}$/, "usernameInvalid");
const password = z.string().min(8, "passwordTooShort").max(200);

export const CreateUserInput = z.object({
  name: z.string().trim().min(1, "nameRequired").max(100),
  username,
  password,
  roleId: z.string().min(1),
  /** فرع المستخدم: تُنسب له مبيعاته وسنداته؛ الفارغ = الفرع الرئيسي */
  branchId: z
    .string()
    .optional()
    .nullable()
    .transform((s) => s || null),
});
export const UpdateUserInput = z.object({
  name: z.string().trim().min(1, "nameRequired").max(100),
  roleId: z.string().min(1),
  active: z.boolean(),
  branchId: z
    .string()
    .optional()
    .nullable()
    .transform((s) => s || null),
  password: password.optional().or(z.literal("").transform(() => undefined)),
});

export async function createUser(actor: Actor, input: z.input<typeof CreateUserInput>) {
  assertCan(actor, "users.manage");
  const d = parseInput(CreateUserInput, input);
  await assertCanGrantRole(actor, d.roleId);
  if (await db.user.findUnique({ where: { username: d.username } })) throw new AppError("usernameTaken", 409);
  const passwordHash = await bcrypt.hash(d.password, 10);
  return db.$transaction(async (tx) => {
    const user = await tx.user.create({
      data: { name: d.name, username: d.username, roleId: d.roleId, branchId: d.branchId, passwordHash },
    });
    await audit(tx, actor, "user.create", "User", user.id, { username: d.username, roleId: d.roleId });
    return user;
  });
}

/** لا يبقى النظام بدون مدير نشط */
async function assertNotLastAdmin(userId: string) {
  const admins = await db.user.count({ where: { active: true, role: { isSuperAdmin: true }, id: { not: userId } } });
  if (admins === 0) throw new AppError("lastAdmin", 409);
}

export async function updateUser(actor: Actor, id: string, input: z.input<typeof UpdateUserInput>) {
  assertCan(actor, "users.manage");
  const d = parseInput(UpdateUserInput, input);
  const user = await db.user.findUnique({ where: { id }, include: { role: true } });
  if (!user) throw notFound();
  // تعديل مستخدم أعلى صلاحية يتطلب القدرة على منح دوره الحالي أيضاً
  await assertCanGrantRole(actor, user.roleId);
  if (d.roleId !== user.roleId) await assertCanGrantRole(actor, d.roleId);
  const losesAdmin = user.role.isSuperAdmin && user.active && (!d.active || d.roleId !== user.roleId);
  if (losesAdmin) await assertNotLastAdmin(id);

  return db.$transaction(async (tx) => {
    const updated = await tx.user.update({
      where: { id },
      data: {
        name: d.name,
        roleId: d.roleId,
        active: d.active,
        branchId: d.branchId,
        ...(d.password && { passwordHash: await bcrypt.hash(d.password, 10) }),
      },
    });
    await audit(tx, actor, "user.update", "User", id, {
      name: d.name,
      roleId: d.roleId,
      active: d.active,
      passwordChanged: Boolean(d.password),
    });
    return updated;
  });
}
