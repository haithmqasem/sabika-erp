import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { fmtDate } from "@/lib/format";
import { requirePage } from "@/server/auth";
import { listAudit } from "@/server/services/audit";

export const dynamic = "force-dynamic";

export default async function AuditPage({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string; entity?: string }>;
}) {
  const actor = await requirePage("audit.view");
  const { t, locale } = await getI18n();
  const sp = await searchParams;
  const { data, nextCursor } = await listAudit(actor, { cursor: sp.cursor, entity: sp.entity, limit: 100 });
  const entities = [
    "Item",
    "SalesInvoice",
    "PurchaseInvoice",
    "Supplier",
    "ScrapPurchase",
    "ScrapDisposal",
    "GoldPrice",
    "Warehouse",
    "User",
    "Role",
    "ApiKey",
  ];

  return (
    <div className="space-y-6">
      <h1 className="page-title">{t.admin.auditTitle}</h1>
      <div className="flex flex-wrap gap-2">
        <Link href="/admin/audit" className={`btn-ghost ${!sp.entity ? "bg-gold-50" : ""}`}>
          {t.common.all}
        </Link>
        {entities.map((e) => (
          <Link
            key={e}
            href={`/admin/audit?entity=${e}`}
            className={`btn-ghost ${sp.entity === e ? "bg-gold-50" : ""}`}
          >
            {e}
          </Link>
        ))}
      </div>
      <div className="card">
        <table className="table">
          <thead>
            <tr>
              <th>{t.common.date}</th>
              <th>{t.admin.actor}</th>
              <th>{t.admin.action}</th>
              <th>{t.admin.entity}</th>
              <th>{t.admin.details}</th>
            </tr>
          </thead>
          <tbody>
            {data.map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap">{fmtDate(r.createdAt, locale)}</td>
                <td>{r.apiKey ? `🔑 ${r.apiKey.name}` : (r.user?.name ?? t.common.none)}</td>
                <td className="font-mono text-xs" dir="ltr">
                  {r.action}
                </td>
                <td className="font-mono text-xs" dir="ltr">
                  {r.entity}
                  {r.entityId && <span className="text-stone-400"> {r.entityId.slice(-8)}</span>}
                </td>
                <td>
                  <code
                    className="block max-w-md truncate text-xs text-stone-600"
                    dir="ltr"
                    title={JSON.stringify(r.data)}
                  >
                    {r.data ? JSON.stringify(r.data) : ""}
                  </code>
                </td>
              </tr>
            ))}
            {data.length === 0 && (
              <tr>
                <td colSpan={5} className="py-8 text-center text-stone-400">
                  {t.common.noResults}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        {nextCursor && (
          <Link
            href={`/admin/audit?${new URLSearchParams({ ...(sp.entity && { entity: sp.entity }), cursor: nextCursor })}`}
            className="btn-ghost mt-4"
          >
            →
          </Link>
        )}
      </div>
    </div>
  );
}
