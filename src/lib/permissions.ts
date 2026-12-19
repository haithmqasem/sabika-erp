/**
 * كتالوج الصلاحيات: المصدر الوحيد لكل صلاحية في النظام.
 * - الأدوار تُبنى من هذه القائمة في شاشة الصلاحيات.
 * - إضافة صلاحية جديدة: أضفها هنا + ترجمتها في i18n (t.perms) + تحقق منها في الخدمة.
 */
export const PERMISSION_GROUPS = {
  dashboard: ["view", "view_sales"],
  prices: ["view", "update"],
  items: ["view", "view_cost", "create", "edit", "edit_pricing", "delete", "transfer"],
  warehouses: ["view", "manage"],
  sales: ["create", "view_own", "view_all", "discount", "return", "cancel"],
  customers: ["view", "manage"],
  suppliers: ["view", "manage", "pay"],
  purchases: ["view", "create", "return", "cancel"],
  scrap: ["view", "buy", "price_override", "cancel", "dispose"],
  settings: ["view", "manage"],
  accounts: ["view", "manage"],
  journal: ["view", "create", "reverse"],
  vouchers: ["view", "receipt", "payment", "cancel"],
  reports: ["financial", "customers", "suppliers", "vat"],
  import: ["run"],
  users: ["view", "manage"],
  roles: ["manage"],
  api_keys: ["manage"],
  audit: ["view"],
} as const;

type Groups = typeof PERMISSION_GROUPS;
export type PermissionGroup = keyof Groups;
export type Permission = { [G in PermissionGroup]: `${G}.${Groups[G][number]}` }[PermissionGroup];

export const ALL_PERMISSIONS = Object.entries(PERMISSION_GROUPS).flatMap(([g, actions]) =>
  actions.map((a) => `${g}.${a}`),
) as Permission[];

export const isPermission = (v: string): v is Permission => (ALL_PERMISSIONS as string[]).includes(v);

/** الحد الأدنى من الصلاحيات المطلوبة لأي مستخدم يسجّل الدخول */
export type PermissionHolder = { isSuperAdmin: boolean; permissions: ReadonlySet<string> };

export const can = (h: PermissionHolder, p: Permission) => h.isSuperAdmin || h.permissions.has(p);
export const canAny = (h: PermissionHolder, ps: Permission[]) => ps.some((p) => can(h, p));
