import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { fmtMoney } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requirePage } from "@/server/auth";
import { accountBalances, listAccounts } from "@/server/services/accounts";
import { AccountForm } from "./AccountForm";

export const dynamic = "force-dynamic";

export default async function AccountsPage({
  searchParams,
}: {
  searchParams: Promise<{ add?: string; edit?: string }>;
}) {
  const actor = await requirePage("accounts.view");
  const { t, locale } = await getI18n();
  const sp = await searchParams;
  const [accounts, balances] = await Promise.all([listAccounts(actor), accountBalances(actor)]);
  const manage = can(actor, "accounts.manage");
  const statements = can(actor, "reports.financial");
  const parent = manage ? accounts.find((a) => a.id === sp.add && a.isGroup) : undefined;
  const editing = manage ? accounts.find((a) => a.id === sp.edit) : undefined;
  const name = (a: (typeof accounts)[number]) => (locale === "en" && a.nameEn) || a.name;
  return (
    <div className="space-y-6">
      <h1 className="page-title mb-0">{t.accountsUi.title}</h1>
      <p className="text-sm text-stone-500">{t.accountsUi.hint}</p>
      {(parent || editing) && <AccountForm key={sp.add ?? sp.edit} parent={parent} account={editing} />}
      <div className="card">
        <table className="table" data-testid="accounts-tree">
          <thead>
            <tr>
              <th>{t.accountsUi.code}</th>
              <th>{t.accountsUi.name}</th>
              <th>{t.accountsUi.type}</th>
              <th>{t.accountsUi.cashFlow}</th>
              <th className="num">{t.finance.balance}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {accounts.map((a) => (
              <tr
                key={a.id}
                id={`a-${a.id}`}
                className={`${a.isGroup ? "font-semibold" : ""} ${a.active ? "" : "text-stone-400"}`}
              >
                <td className="font-mono" dir="ltr" style={{ textAlign: "start" }}>
                  {a.code}
                </td>
                <td style={{ paddingInlineStart: `${(a.level - 1) * 1.25 + 0.75}rem` }}>
                  {name(a)} {a.systemKey && <span className="badge">{t.accountsUi.system}</span>}
                </td>
                <td className="text-xs">
                  {t.finance.types[a.type]} · {a.isGroup ? t.accountsUi.group : t.accountsUi.posting}
                </td>
                <td className="text-xs">{t.finance.cashFlow[a.cashFlow]}</td>
                <td className="num" dir="ltr">
                  {fmtMoney(balances.get(a.id) ?? 0, locale)}
                </td>
                <td className="space-x-3 text-xs whitespace-nowrap rtl:space-x-reverse">
                  {manage && a.isGroup && (
                    <Link href={`?add=${a.id}`} className="text-gold-700 hover:underline">
                      {t.accountsUi.addChild}
                    </Link>
                  )}
                  {manage && a.parentId && (
                    <Link href={`?edit=${a.id}`} className="text-gold-700 hover:underline">
                      {t.accountsUi.edit}
                    </Link>
                  )}
                  {statements && (
                    <Link
                      href={`/reports/account-statement?accountId=${a.id}`}
                      className="text-gold-700 hover:underline"
                    >
                      {t.accountsUi.statement}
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
