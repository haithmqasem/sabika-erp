import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { fmtDate } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requirePage } from "@/server/auth";
import { listRoles } from "@/server/services/roles";
import { branchOptions } from "@/server/services/settings";
import { listUsers } from "@/server/services/users";
import { UserForm } from "./UserForm";

export const dynamic = "force-dynamic";

export default async function UsersPage() {
  const actor = await requirePage("users.view");
  const { t, locale } = await getI18n();
  const [users, roles, branches] = await Promise.all([listUsers(actor), listRoles(actor), branchOptions()]);
  const manage = can(actor, "users.manage");

  return (
    <div className="space-y-6">
      <h1 className="page-title">{t.admin.usersTitle}</h1>
      {manage && <UserForm roles={roles} branches={branches} />}
      <div className="card">
        <table className="table">
          <thead>
            <tr>
              <th>{t.common.name}</th>
              <th>{t.admin.username}</th>
              <th>{t.admin.role}</th>
              <th>{t.settings.userBranch}</th>
              <th>{t.common.status}</th>
              <th>{t.admin.lastLogin}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className={u.active ? "" : "text-stone-400"}>
                <td>{u.name}</td>
                <td className="font-mono">{u.username}</td>
                <td>{u.role.name}</td>
                <td>{u.branch?.name ?? branches[0]?.name}</td>
                <td>{u.active ? t.admin.active : t.admin.inactive}</td>
                <td>{u.lastLoginAt ? fmtDate(u.lastLoginAt, locale) : t.admin.never}</td>
                <td>
                  {manage && (
                    <Link href={`/admin/users/${u.id}`} className="text-gold-700 hover:underline">
                      {t.admin.edit}
                    </Link>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
