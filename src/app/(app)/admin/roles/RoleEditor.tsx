"use client";

import { useActionState, useState, useTransition } from "react";
import { FormError } from "@/components/FormError";
import { useI18n } from "@/i18n/client";
import { PERMISSION_GROUPS, type PermissionGroup } from "@/lib/permissions";
import type { ActionResult } from "@/server/errors";
import { removeRole, storeRole } from "../actions";

type Role = {
  id: string;
  name: string;
  description: string | null;
  maxDiscountPct: number;
  permissions: string[];
  isSystem: boolean;
  isSuperAdmin: boolean;
};

/** محرر الدور: مصفوفة صلاحيات مجمّعة حسب الشاشة، مع "تحديد الكل" لكل مجموعة */
export function RoleEditor({ role, grantable }: { role?: Role; grantable: string[] | "all" }) {
  const { t } = useI18n();
  const [result, action, pending] = useActionState(storeRole.bind(null, role?.id ?? null), undefined);
  const [deleteResult, setDeleteResult] = useState<ActionResult | undefined>();
  const [deleting, startDelete] = useTransition();
  const [selected, setSelected] = useState(new Set(role?.permissions ?? []));
  const locked = Boolean(role?.isSuperAdmin);
  const mayGrant = (p: string) => grantable === "all" || grantable.includes(p);

  const toggle = (p: string, on: boolean) =>
    setSelected((s) => {
      const n = new Set(s);
      if (on) n.add(p);
      else n.delete(p);
      return n;
    });

  return (
    <form action={action} className="space-y-6">
      <div className="card grid gap-4 md:grid-cols-3">
        <div>
          <label className="label">{t.admin.roleName}</label>
          <input className="input" name="name" required defaultValue={role?.name} disabled={locked} />
        </div>
        <div>
          <label className="label">{t.admin.description}</label>
          <input className="input" name="description" defaultValue={role?.description ?? ""} disabled={locked} />
        </div>
        <div>
          <label className="label">{t.admin.maxDiscountPct}</label>
          <input
            className="input"
            name="maxDiscountPct"
            type="number"
            min="0"
            max="100"
            step="0.5"
            defaultValue={role?.maxDiscountPct ?? 0}
            disabled={locked}
          />
        </div>
        {locked && <p className="text-sm text-amber-700 md:col-span-3">🔒 {t.admin.superAdmin}</p>}
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(Object.keys(PERMISSION_GROUPS) as PermissionGroup[]).map((group) => {
          const perms = PERMISSION_GROUPS[group].map((a) => `${group}.${a}`);
          const labels = t.perms[group] as Record<string, string>;
          const allOn = perms.every((p) => locked || selected.has(p));
          return (
            <fieldset key={group} className="card space-y-2" disabled={locked}>
              <div className="flex items-center justify-between border-b pb-2">
                <legend className="font-semibold">{labels.title}</legend>
                <label className="flex items-center gap-1 text-xs text-stone-500">
                  <input
                    type="checkbox"
                    checked={allOn}
                    onChange={(e) => perms.filter(mayGrant).forEach((p) => toggle(p, e.target.checked))}
                    className="accent-gold-600"
                  />
                  {t.admin.selectAll}
                </label>
              </div>
              {perms.map((p) => (
                <label key={p} className={`flex items-center gap-2 text-sm ${mayGrant(p) ? "" : "opacity-40"}`}>
                  <input
                    type="checkbox"
                    name="permission"
                    value={p}
                    checked={locked || selected.has(p)}
                    disabled={!mayGrant(p)}
                    onChange={(e) => toggle(p, e.target.checked)}
                    className="accent-gold-600 size-4"
                  />
                  {labels[p.split(".")[1]]}
                  <code className="ms-auto text-xs text-stone-400" dir="ltr">
                    {p}
                  </code>
                </label>
              ))}
            </fieldset>
          );
        })}
      </div>

      <FormError result={result ?? deleteResult} />
      {!locked && (
        <div className="flex gap-3">
          <button className="btn" disabled={pending}>
            {t.common.save}
          </button>
          {role && !role.isSystem && (
            <button
              type="button"
              className="btn-ghost border-red-300 text-red-700 hover:bg-red-50"
              disabled={deleting}
              onClick={() => startDelete(async () => setDeleteResult(await removeRole(role.id)))}
            >
              {t.admin.deleteRole}
            </button>
          )}
        </div>
      )}
    </form>
  );
}
