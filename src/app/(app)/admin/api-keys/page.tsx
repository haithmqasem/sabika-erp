import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { fmtDate } from "@/lib/format";
import { requirePage } from "@/server/auth";
import { listApiKeys } from "@/server/services/apiKeys";
import { listRoles } from "@/server/services/roles";
import { revokeKey } from "../actions";
import { ApiKeyForm } from "./ApiKeyForm";

export const dynamic = "force-dynamic";

export default async function ApiKeysPage() {
  const actor = await requirePage("api_keys.manage");
  const { t, locale } = await getI18n();
  const [keys, roles] = await Promise.all([listApiKeys(actor), listRoles(actor)]);
  const now = new Date();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="page-title mb-0">{t.admin.apiKeysTitle}</h1>
        <Link href="/api-docs" target="_blank" className="btn-ghost">
          📖 {t.admin.docsLink}
        </Link>
      </div>
      <p className="text-sm text-stone-600">{t.admin.apiKeysHint}</p>
      <ApiKeyForm roles={roles.filter((r) => !r.isSuperAdmin)} />
      <div className="card">
        <table className="table">
          <thead>
            <tr>
              <th>{t.common.name}</th>
              <th>{t.admin.prefix}</th>
              <th>{t.admin.role}</th>
              <th>{t.admin.lastUsed}</th>
              <th>{t.admin.expiresAt}</th>
              <th>{t.common.by}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {keys.map((k) => {
              const expired = k.expiresAt && k.expiresAt < now;
              return (
                <tr key={k.id} className={k.revokedAt || expired ? "text-stone-400" : ""}>
                  <td>{k.name}</td>
                  <td className="font-mono" dir="ltr">
                    {k.prefix}…
                  </td>
                  <td>{k.role.name}</td>
                  <td>{k.lastUsedAt ? fmtDate(k.lastUsedAt, locale) : t.admin.never}</td>
                  <td>{k.expiresAt ? fmtDate(k.expiresAt, locale) : t.common.none}</td>
                  <td>{k.createdBy.name}</td>
                  <td>
                    {k.revokedAt ? (
                      t.admin.revoked
                    ) : expired ? (
                      t.admin.expired
                    ) : (
                      <form action={revokeKey.bind(null, k.id)}>
                        <button className="text-sm text-red-600 hover:underline">{t.admin.revoke}</button>
                      </form>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
