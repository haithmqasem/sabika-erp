import Link from "next/link";
import { fill } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { can } from "@/lib/permissions";
import { requirePage } from "@/server/auth";
import { listBanks, listBranches, listCashBoxes } from "@/server/services/settings";
import { saveBranchAction } from "../actions";
import { SettingsForm } from "../SettingsForm";

export const dynamic = "force-dynamic";

export default async function BranchesPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const actor = await requirePage("settings.view");
  const { t } = await getI18n();
  const { edit } = await searchParams;
  const [branches, boxes, banks] = await Promise.all([listBranches(actor), listCashBoxes(actor), listBanks(actor)]);
  const editing = branches.find((b) => b.id === edit);
  const manage = can(actor, "settings.manage");
  return (
    <div className="space-y-6">
      <h1 className="page-title">{t.settings.branches}</h1>
      <div className="card">
        <table className="table">
          <thead>
            <tr>
              <th>{t.settings.code}</th>
              <th>{t.settings.name}</th>
              <th>{t.settings.defaultCashBox}</th>
              <th>{t.settings.defaultBank}</th>
              <th />
              <th>{t.common.status}</th>
              {manage && <th />}
            </tr>
          </thead>
          <tbody>
            {branches.map((b) => (
              <tr key={b.id}>
                <td className="font-mono">{b.code}</td>
                <td>
                  {b.name} {b.isMain && <span className="badge">{t.settings.main}</span>}
                </td>
                <td>{b.defaultCashBox?.name ?? t.common.none}</td>
                <td>{b.defaultBank?.name ?? t.common.none}</td>
                <td className="text-xs text-stone-500">
                  {fill(t.settings.counts, { w: b._count.warehouses, u: b._count.users, c: b._count.cashBoxes })}
                </td>
                <td>{b.active ? t.settings.active : <span className="text-red-600">{t.settings.inactive}</span>}</td>
                {manage && (
                  <td>
                    <Link href={`?edit=${b.id}`} className="text-gold-700 hover:underline">
                      {t.settings.edit}
                    </Link>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {manage && (
        <SettingsForm
          key={editing?.id ?? "new"}
          testId="branch-form"
          title={editing ? `${t.settings.edit}: ${editing.name}` : t.settings.addBranch}
          action={saveBranchAction.bind(null, editing?.id ?? null)}
          fields={[
            { kind: "text", name: "code", label: t.settings.code, value: editing?.code, required: true, dir: "ltr" },
            { kind: "text", name: "name", label: t.settings.name, value: editing?.name, required: true },
            { kind: "text", name: "phone", label: t.settings.phone, value: editing?.phone, dir: "ltr" },
            { kind: "text", name: "address", label: t.settings.address, value: editing?.address },
            {
              kind: "select",
              name: "defaultCashBoxId",
              label: t.settings.defaultCashBox,
              value: editing?.defaultCashBoxId,
              empty: t.settings.noneOption,
              options: boxes
                .filter((c) => c.active && (!editing || c.branchId === editing.id))
                .map((c) => ({ value: c.id, label: `${c.code} · ${c.name}` })),
            },
            {
              kind: "select",
              name: "defaultBankId",
              label: t.settings.defaultBank,
              value: editing?.defaultBankId,
              empty: t.settings.noneOption,
              options: banks
                .filter((b) => b.active && (!editing || !b.branchId || b.branchId === editing.id))
                .map((b) => ({ value: b.id, label: `${b.code} · ${b.name}` })),
            },
            ...(editing
              ? [{ kind: "check" as const, name: "active", label: t.settings.active, value: editing.active }]
              : []),
          ]}
        />
      )}
    </div>
  );
}
