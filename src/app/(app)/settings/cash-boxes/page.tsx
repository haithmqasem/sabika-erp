import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { fmtMoney } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requirePage } from "@/server/auth";
import { netBalance } from "@/server/ledger";
import { postableAccounts } from "@/server/services/accounts";
import { listBranches, listCashBoxes } from "@/server/services/settings";
import { saveCashBoxAction } from "../actions";
import { SettingsForm } from "../SettingsForm";

export const dynamic = "force-dynamic";

export default async function CashBoxesPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const actor = await requirePage("settings.view");
  const { t, locale } = await getI18n();
  const { edit } = await searchParams;
  const manage = can(actor, "settings.manage");
  const [boxes, branches, accounts] = await Promise.all([
    listCashBoxes(actor),
    listBranches(actor),
    manage ? postableAccounts(actor) : [],
  ]);
  const balances = await Promise.all(boxes.map((b) => netBalance({ cashBoxId: b.id })));
  const editing = boxes.find((b) => b.id === edit);
  const accName = (a: { name: string; nameEn: string | null }) => (locale === "en" && a.nameEn) || a.name;
  return (
    <div className="space-y-6">
      <h1 className="page-title">{t.settings.cashBoxes}</h1>
      <p className="text-sm text-stone-500">{t.settings.cashBoxHint}</p>
      <div className="card">
        <table className="table">
          <thead>
            <tr>
              <th>{t.settings.code}</th>
              <th>{t.settings.name}</th>
              <th>{t.settings.branch}</th>
              <th>{t.settings.account}</th>
              <th>{t.settings.balance}</th>
              <th>{t.common.status}</th>
              {manage && <th />}
            </tr>
          </thead>
          <tbody>
            {boxes.map((b, i) => (
              <tr key={b.id}>
                <td className="font-mono">{b.code}</td>
                <td>{b.name}</td>
                <td>{b.branch.name}</td>
                <td>
                  <span className="font-mono">{b.account.code}</span> {accName(b.account)}
                </td>
                <td dir="ltr" className="text-start">
                  {fmtMoney(balances[i], locale)}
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
          testId="cashbox-form"
          title={editing ? `${t.settings.edit}: ${editing.name}` : t.settings.addCashBox}
          action={saveCashBoxAction.bind(null, editing?.id ?? null)}
          fields={[
            { kind: "text", name: "code", label: t.settings.code, value: editing?.code, required: true, dir: "ltr" },
            { kind: "text", name: "name", label: t.settings.name, value: editing?.name, required: true },
            {
              kind: "select",
              name: "branchId",
              label: t.settings.branch,
              value: editing?.branchId,
              required: true,
              options: branches.filter((b) => b.active).map((b) => ({ value: b.id, label: b.name })),
            },
            {
              kind: "select",
              name: "accountId",
              label: t.settings.account,
              value: editing?.accountId,
              required: true,
              options: accounts
                .filter((a) => a.type === "ASSET")
                .map((a) => ({ value: a.id, label: `${a.code} · ${accName(a)}` })),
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
