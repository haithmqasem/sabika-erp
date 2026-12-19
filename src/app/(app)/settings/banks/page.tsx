import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { fmtMoney } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requirePage } from "@/server/auth";
import { netBalance } from "@/server/ledger";
import { listAccounts } from "@/server/services/accounts";
import { listBanks, listBranches } from "@/server/services/settings";
import { saveBankAction } from "../actions";
import { SettingsForm } from "../SettingsForm";

export const dynamic = "force-dynamic";

export default async function BanksPage({ searchParams }: { searchParams: Promise<{ edit?: string }> }) {
  const actor = await requirePage("settings.view");
  const { t, locale } = await getI18n();
  const { edit } = await searchParams;
  const manage = can(actor, "settings.manage");
  const [banks, branches, accounts] = await Promise.all([
    listBanks(actor),
    listBranches(actor),
    manage ? listAccounts(actor) : [],
  ]);
  const balances = await Promise.all(banks.map((b) => netBalance({ bankId: b.id })));
  const editing = banks.find((b) => b.id === edit);
  const accName = (a: { name: string; nameEn?: string | null }) => (locale === "en" && a.nameEn) || a.name;
  const groups = accounts.filter((a) => a.type === "ASSET" && a.isGroup && a.parentId !== null);
  const bankGroup = accounts.find((a) => a.systemKey === "BANK_GROUP");
  return (
    <div className="space-y-6">
      <h1 className="page-title">{t.settings.banks}</h1>
      <p className="text-sm text-stone-500">{t.settings.bankHint}</p>
      <div className="card">
        <table className="table">
          <thead>
            <tr>
              <th>{t.settings.code}</th>
              <th>{t.settings.name}</th>
              <th>{t.settings.iban}</th>
              <th>{t.settings.bankParent}</th>
              <th>{t.settings.bankAccount}</th>
              <th>{t.settings.branch}</th>
              <th>{t.settings.balance}</th>
              {manage && <th />}
            </tr>
          </thead>
          <tbody>
            {banks.map((b, i) => (
              <tr key={b.id} className={b.active ? "" : "text-stone-400"}>
                <td className="font-mono">{b.code}</td>
                <td>{b.name}</td>
                <td dir="ltr" className="text-start font-mono text-xs">
                  {b.iban ?? b.accountNumber ?? t.common.none}
                </td>
                <td>
                  {b.account.parent ? (
                    <>
                      <span className="font-mono">{b.account.parent.code}</span> {b.account.parent.name}
                    </>
                  ) : (
                    t.common.none
                  )}
                </td>
                <td>
                  <span className="font-mono">{b.account.code}</span> {accName(b.account)}
                </td>
                <td>{b.branch?.name ?? t.settings.anyBranch}</td>
                <td dir="ltr" className="text-start">
                  {fmtMoney(balances[i], locale)}
                </td>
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
          testId="bank-form"
          title={editing ? `${t.settings.edit}: ${editing.name}` : t.settings.addBank}
          action={saveBankAction.bind(null, editing?.id ?? null)}
          fields={[
            { kind: "text", name: "code", label: t.settings.code, value: editing?.code, required: true, dir: "ltr" },
            { kind: "text", name: "name", label: t.settings.name, value: editing?.name, required: true },
            {
              kind: "text",
              name: "accountNumber",
              label: t.settings.accountNumber,
              value: editing?.accountNumber,
              dir: "ltr",
            },
            { kind: "text", name: "iban", label: t.settings.iban, value: editing?.iban, dir: "ltr" },
            {
              kind: "select",
              name: "branchId",
              label: t.settings.branch,
              value: editing?.branchId,
              empty: t.settings.anyBranch,
              options: branches.filter((b) => b.active).map((b) => ({ value: b.id, label: b.name })),
            },
            ...(editing
              ? [{ kind: "check" as const, name: "active", label: t.settings.active, value: editing.active }]
              : [
                  {
                    kind: "select" as const,
                    name: "parentAccountId",
                    label: t.settings.bankParent,
                    value: bankGroup?.id,
                    required: true,
                    options: groups.map((a) => ({ value: a.id, label: `${a.code} · ${accName(a)}` })),
                  },
                ]),
          ]}
        />
      )}
    </div>
  );
}
