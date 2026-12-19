import { notFound } from "next/navigation";
import { getI18n } from "@/i18n/server";
import { requirePage } from "@/server/auth";
import { listRoles } from "@/server/services/roles";
import { branchOptions } from "@/server/services/settings";
import { listUsers } from "@/server/services/users";
import { UserForm } from "../UserForm";

export const dynamic = "force-dynamic";

export default async function EditUserPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePage("users.manage");
  const { t } = await getI18n();
  const { id } = await params;
  const [users, roles, branches] = await Promise.all([listUsers(actor), listRoles(actor), branchOptions()]);
  const user = users.find((u) => u.id === id);
  if (!user) notFound();
  return (
    <div className="space-y-6">
      <h1 className="page-title">
        {t.admin.edit}: {user.name}
      </h1>
      <UserForm roles={roles} branches={branches} user={{ ...user, roleId: user.role.id }} />
    </div>
  );
}
