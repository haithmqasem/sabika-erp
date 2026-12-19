import { ALL_PERMISSIONS, can } from "@/lib/permissions";
import { apiRoute } from "@/server/api";

/** معلومات المفتاح الحالي وصلاحياته؛ مفيد للتأكد من الربط */
export const GET = apiRoute(async ({ actor }) => ({
  data: {
    name: actor.name,
    role: actor.roleName,
    maxDiscountPct: actor.maxDiscountPct,
    permissions: ALL_PERMISSIONS.filter((p) => can(actor, p)),
  },
}));
