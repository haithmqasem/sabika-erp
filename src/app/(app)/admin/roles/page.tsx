import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { fmtInt } from "@/lib/format";
import { ALL_PERMISSIONS } from "@/lib/permissions";
import { requirePage } from "@/server/auth";
import { listRoles } from "@/server/services/roles";

export const dynamic = "force-dynamic";

export default async function RolesPage() {
  const actor = await requirePage("roles.manage");
  const { t, locale } = await getI18n();
  const roles = await listRoles(actor);
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="page-title mb-0">{t.admin.rolesTitle}</h1>
        <Link href="/admin/roles/new" className="btn">
          + {t.admin.addRole}
        </Link>
      </div>
      <div className="card">
        <table className="table">
          <thead>
            <tr>
              <th>{t.admin.roleName}</th>
              <th>{t.admin.description}</th>
              <th>{t.admin.permissions}</th>
              <th>{t.admin.maxDiscountPct}</th>
              <th>{t.admin.usersCount}</th>
            </tr>
          </thead>
          <tbody>
            {roles.map((r) => (
              <tr key={r.id} className="hover:bg-gold-50">
                <td>
                  <Link href={`/admin/roles/${r.id}`} className="text-gold-700 font-semibold hover:underline">
                    {r.name}
                  </Link>
                  {r.isSystem && <span className="ms-2 rounded bg-stone-100 px-1 text-xs">{t.admin.system}</span>}
                </td>
                <td className="text-stone-500">{r.description ?? t.common.none}</td>
                <td>
                  {fmtInt(r.isSuperAdmin ? ALL_PERMISSIONS.length : r.permissions.length, locale)} /{" "}
                  {fmtInt(ALL_PERMISSIONS.length, locale)}
                </td>
                <td>{r.maxDiscountPct}%</td>
                <td>{fmtInt(r.userCount, locale)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
