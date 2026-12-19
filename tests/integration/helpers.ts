import { db } from "@/lib/db";
import type { Permission } from "@/lib/permissions";
import type { Actor } from "@/server/auth";
import { createApiKey } from "@/server/services/apiKeys";
import { saveRole } from "@/server/services/roles";
import { createUser } from "@/server/services/users";

export async function adminActor(): Promise<Actor> {
  const u = await db.user.findUniqueOrThrow({ where: { username: "admin" }, include: { role: true } });
  return {
    kind: "user",
    userId: u.id,
    name: u.name,
    roleName: u.role.name,
    isSuperAdmin: true,
    maxDiscountPct: 100,
    permissions: new Set(),
  };
}

let seq = 0;

/** ينشئ دوراً بصلاحيات محددة + مستخدماً + مفتاح API له، ويُرجع المفتاح */
export async function keyWith(permissions: Permission[], maxDiscountPct = 0) {
  const admin = await adminActor();
  seq++;
  const role = await saveRole(admin, null, { name: `test-role-${seq}-${Date.now()}`, permissions, maxDiscountPct });
  const user = await createUser(admin, {
    name: `U${seq}`,
    username: `u${seq}${Date.now()}`,
    password: "password123",
    roleId: role.id,
  });
  const owner: Actor = {
    ...admin,
    userId: user.id,
    isSuperAdmin: false,
    permissions: new Set(permissions),
    maxDiscountPct,
  };
  const { key, id } = await createApiKey(admin, { name: `k${seq}`, roleId: role.id });
  // المفتاح يُنسب لمن أنشأه؛ نجعله باسم المستخدم الجديد لاختبار "فواتيره فقط"
  await db.apiKey.update({ where: { id }, data: { createdById: user.id } });
  return { key, keyId: id, userId: user.id, roleId: role.id, owner };
}

type Handler<P> = (req: Request, ctx: { params: Promise<P> }) => Promise<Response>;

/** يستدعي مسار API مباشرة كما يفعل Next.js، ويُرجع الحالة والجسم */
export async function call<P extends Record<string, string>>(
  handler: Handler<P>,
  opts: {
    key?: string;
    method?: string;
    body?: unknown;
    params?: P;
    query?: string;
    headers?: Record<string, string>;
  } = {},
) {
  const req = new Request(`http://test/api/v1/x${opts.query ? `?${opts.query}` : ""}`, {
    method: opts.method ?? (opts.body ? "POST" : "GET"),
    headers: {
      ...(opts.key && { authorization: `Bearer ${opts.key}` }),
      ...(opts.body !== undefined && { "content-type": "application/json" }),
      ...opts.headers,
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const res = await handler(req, { params: Promise.resolve(opts.params ?? ({} as P)) });
  const text = await res.text();
  return { status: res.status, headers: res.headers, body: text ? JSON.parse(text) : null };
}

/** قطعة جاهزة للبيع: خاتم عيار 21، صافي 5 جم، مصنعية 35/جم، أحجار 150 */
export async function makeItem(barcode?: string) {
  const [karat, category, warehouse] = await Promise.all([
    db.karat.findUniqueOrThrow({ where: { name: "21" } }),
    db.category.findUniqueOrThrow({ where: { name: "خاتم" } }),
    db.warehouse.findUniqueOrThrow({ where: { code: "MAIN" } }),
  ]);
  return db.item.create({
    data: {
      barcode: barcode ?? `T${Date.now()}${++seq}`,
      name: "خاتم اختبار",
      karatId: karat.id,
      categoryId: category.id,
      warehouseId: warehouse.id,
      grossWeight: 5.25,
      stoneWeight: 0.25,
      makingCharge: 35,
      stonesValue: 150,
      costPrice: 1500,
    },
  });
}
