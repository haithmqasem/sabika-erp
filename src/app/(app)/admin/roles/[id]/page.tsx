import { notFound } from "next/navigation";
import { getI18n } from "@/i18n/server";
import { requirePage } from "@/server/auth";
import { listRoles } from "@/server/services/roles";
import { RoleEditor } from "../RoleEditor";

export const dynamic = "force-dynamic";

/** يخدم إنشاء دور جديد (/admin/roles/new) وتعديل دور موجود */
export default async function RolePage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePage("roles.manage");
  const { t } = await getI18n();
  const { id } = await params;
  const role = id === "new" ? undefined : (await listRoles(actor)).find((r) => r.id === id);
  if (id !== "new" && !role) notFound();
  return (
    <div>
      <h1 className="page-title">{role ? role.name : t.admin.addRole}</h1>
      <RoleEditor role={role} grantable={actor.isSuperAdmin ? "all" : [...actor.permissions]} />
    </div>
  );
}
