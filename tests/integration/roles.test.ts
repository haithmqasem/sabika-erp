import { describe, expect, it } from "vitest";
import { db } from "@/lib/db";
import { AppError } from "@/server/errors";
import { createApiKey } from "@/server/services/apiKeys";
import { deleteRole, saveRole } from "@/server/services/roles";
import { createUser, updateUser } from "@/server/services/users";
import { adminActor, keyWith } from "./helpers";

const code = async (p: Promise<unknown>) => {
  try {
    await p;
    return "ok";
  } catch (e) {
    if (e instanceof AppError) return e.code;
    throw e;
  }
};

describe("منع تصعيد الصلاحيات", () => {
  it("من يدير الأدوار لا يمنح صلاحية لا يملكها", async () => {
    const { owner } = await keyWith(["roles.manage", "items.view"]);
    expect(await code(saveRole(owner, null, { name: `r-${Date.now()}`, permissions: ["items.view"] }))).toBe("ok");
    expect(await code(saveRole(owner, null, { name: `r2-${Date.now()}`, permissions: ["prices.update"] }))).toBe(
      "forbidden",
    );
  });

  it("من يدير المستخدمين لا يعطي أحداً دور مدير النظام", async () => {
    const { owner } = await keyWith(["users.manage", "users.view"]);
    const res = await code(
      createUser(owner, { name: "x", username: `x${Date.now()}`, password: "password123", roleId: "role_admin" }),
    );
    expect(res).toBe("forbidden");
  });

  it("لا يُنشأ مفتاح API بدور مدير النظام", async () => {
    expect(await code(createApiKey(await adminActor(), { name: "x", roleId: "role_admin" }))).toBe("systemRole");
  });
});

describe("حماية النظام", () => {
  it("الأدوار الأساسية لا تُحذف، وصلاحيات المدير لا تُعدّل", async () => {
    const admin = await adminActor();
    expect(await code(deleteRole(admin, "role_sales"))).toBe("systemRole");
    expect(await code(saveRole(admin, "role_admin", { name: "x", permissions: [] }))).toBe("systemRole");
  });

  it("لا يُعطَّل آخر مدير نظام", async () => {
    const admin = await adminActor();
    const res = await code(updateUser(admin, admin.userId, { name: "Admin", roleId: "role_admin", active: false }));
    expect(res).toBe("lastAdmin");
    expect((await db.user.findUniqueOrThrow({ where: { id: admin.userId } })).active).toBe(true);
  });

  it("الدور المرتبط بمستخدمين لا يُحذف", async () => {
    const { roleId } = await keyWith(["items.view"]);
    expect(await code(deleteRole(await adminActor(), roleId))).toBe("roleInUse");
  });

  it("تعديلات الأدوار تُسجَّل في سجل العمليات", async () => {
    const admin = await adminActor();
    const role = await saveRole(admin, null, { name: `audited-${Date.now()}`, permissions: ["items.view"] });
    expect(await db.auditLog.count({ where: { entity: "Role", entityId: role.id } })).toBe(1);
  });
});
