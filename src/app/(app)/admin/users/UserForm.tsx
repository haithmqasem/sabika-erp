"use client";

import { useActionState } from "react";
import { FormError } from "@/components/FormError";
import { useI18n } from "@/i18n/client";
import { addUser, editUser } from "../actions";

type Role = { id: string; name: string };
type User = { id: string; name: string; username: string; roleId: string; active: boolean; branchId: string | null };
type Branch = { id: string; name: string };

export function UserForm({ roles, branches, user }: { roles: Role[]; branches: Branch[]; user?: User }) {
  const { t } = useI18n();
  const [result, action, pending] = useActionState(user ? editUser.bind(null, user.id) : addUser, undefined);
  return (
    <form
      action={action}
      className="card grid gap-4 md:grid-cols-6 md:items-end"
      key={result?.ok && !user ? (result.data as { id: string }).id : "form"}
    >
      <div>
        <label className="label">{t.common.name}</label>
        <input className="input" name="name" required defaultValue={user?.name} />
      </div>
      <div>
        <label className="label">{t.admin.username}</label>
        <input
          className="input font-mono"
          name="username"
          required
          defaultValue={user?.username}
          disabled={Boolean(user)}
          dir="ltr"
        />
      </div>
      <div>
        <label className="label">{user ? t.admin.newPassword : t.admin.password}</label>
        <input
          className="input"
          name="password"
          type="password"
          required={!user}
          minLength={8}
          autoComplete="new-password"
        />
      </div>
      <div>
        <label className="label">{t.admin.role}</label>
        <select className="input" name="roleId" required defaultValue={user?.roleId ?? ""}>
          <option value="">{t.common.choose}</option>
          {roles.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label className="label">{t.settings.userBranch}</label>
        <select className="input" name="branchId" defaultValue={user?.branchId ?? ""} title={t.settings.userBranchHint}>
          <option value="">{branches[0]?.name ?? t.common.choose}</option>
          {branches.slice(1).map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </div>
      <div className="flex items-center gap-4">
        {user && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" name="active" defaultChecked={user.active} className="accent-gold-600 size-4" />
            {t.admin.active}
          </label>
        )}
        <button className="btn flex-1" disabled={pending}>
          {user ? t.common.save : t.admin.addUser}
        </button>
      </div>
      <FormError result={result} className="md:col-span-6" />
    </form>
  );
}
