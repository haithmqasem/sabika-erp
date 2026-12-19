"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { fill } from "@/i18n";
import { useI18n } from "@/i18n/client";
import { canAny, type Permission } from "@/lib/permissions";
import { LanguageSwitch } from "./LanguageSwitch";

type NavLink = { href: string; label: string; anyOf?: Permission[]; soon?: boolean; external?: boolean };

type Props = {
  name: string;
  roleName: string;
  isSuperAdmin: boolean;
  permissions: string[];
  logout: () => Promise<void>;
};

export function Sidebar({ name, roleName, isSuperAdmin, permissions, logout }: Props) {
  const path = usePathname();
  const { t } = useI18n();
  const holder = { isSuperAdmin, permissions: new Set(permissions) };
  const sections: { title: string; links: NavLink[] }[] = [
    { title: t.nav.home, links: [{ href: "/", label: t.nav.dashboard }] },
    {
      title: t.nav.sales,
      links: [
        { href: "/sales/new", label: t.nav.pos, anyOf: ["sales.create"] },
        { href: "/sales", label: t.nav.invoices, anyOf: ["sales.view_all", "sales.view_own"] },
        { href: "/customers", label: t.nav.customers, anyOf: ["customers.view"] },
      ],
    },
    {
      title: t.nav.inventory,
      links: [
        { href: "/items", label: t.nav.items, anyOf: ["items.view"] },
        { href: "/items/new", label: t.nav.newItem, anyOf: ["items.create"] },
        { href: "/warehouses", label: t.nav.warehouses, anyOf: ["warehouses.view"] },
      ],
    },
    {
      title: t.nav.purchases,
      links: [
        { href: "/purchases/new", label: t.nav.newPurchase, anyOf: ["purchases.create"] },
        { href: "/purchases", label: t.nav.purchaseInvoices, anyOf: ["purchases.view"] },
        { href: "/suppliers", label: t.nav.suppliers, anyOf: ["suppliers.view"] },
      ],
    },
    {
      title: t.nav.scrap,
      links: [
        { href: "/scrap/new", label: t.nav.scrapBuy, anyOf: ["scrap.buy"] },
        { href: "/scrap", label: t.nav.scrapList, anyOf: ["scrap.view", "scrap.buy"] },
        { href: "/scrap/stock", label: t.nav.scrapStock, anyOf: ["scrap.view", "scrap.dispose"] },
      ],
    },
    {
      title: t.nav.accounting,
      links: [
        { href: "/vouchers?type=RECEIPT", label: t.nav.receipts, anyOf: ["vouchers.view", "vouchers.receipt"] },
        { href: "/vouchers?type=PAYMENT", label: t.nav.payments, anyOf: ["vouchers.view", "vouchers.payment"] },
        { href: "/journal", label: t.nav.journal, anyOf: ["journal.view"] },
        { href: "/accounts", label: t.nav.accounts, anyOf: ["accounts.view"] },
        {
          href: "/reports",
          label: t.nav.reports,
          anyOf: ["reports.financial", "reports.customers", "reports.suppliers", "reports.vat"],
        },
      ],
    },
    {
      title: t.nav.settings,
      links: [
        { href: "/gold-prices", label: t.nav.goldPrices, anyOf: ["prices.view"] },
        { href: "/settings/branches", label: t.nav.branches, anyOf: ["settings.view"] },
        { href: "/settings/cash-boxes", label: t.nav.cashBoxes, anyOf: ["settings.view"] },
        { href: "/settings/banks", label: t.nav.banks, anyOf: ["settings.view"] },
        { href: "/settings/import", label: t.nav.import, anyOf: ["import.run"] },
      ],
    },
    {
      title: t.nav.admin,
      links: [
        { href: "/admin/users", label: t.nav.users, anyOf: ["users.view"] },
        { href: "/admin/roles", label: t.nav.roles, anyOf: ["roles.manage"] },
        { href: "/admin/api-keys", label: t.nav.apiKeys, anyOf: ["api_keys.manage"] },
        { href: "/admin/audit", label: t.nav.audit, anyOf: ["audit.view"] },
        { href: "/api-docs", label: t.nav.apiDocs, anyOf: ["api_keys.manage"], external: true },
      ],
    },
  ];

  const query = useSearchParams();
  const isActive = (href: string) => {
    const [p, q] = href.split("?");
    return path === p && (!q || query.toString() === q);
  };
  const visible = sections
    .map((s) => ({ ...s, links: s.links.filter((l) => !l.anyOf || canAny(holder, l.anyOf)) }))
    .filter((s) => s.links.length > 0);

  return (
    <aside className="no-print flex w-60 shrink-0 flex-col bg-stone-900 text-stone-200">
      <div className="border-b border-stone-700 p-5">
        <div className="text-gold-500 text-2xl font-bold">{t.appName}</div>
        <div className="mt-1 text-xs text-stone-400">{fill(t.nav.hello, { name })}</div>
        <div className="text-xs text-stone-500">{roleName}</div>
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto p-3">
        {visible.map((s) => (
          <div key={s.title}>
            <div className="mb-1 px-2 text-xs font-semibold text-stone-500">{s.title}</div>
            {s.links.map((l) =>
              l.soon ? (
                <span key={l.label} className="block rounded-lg px-3 py-2 text-sm text-stone-600">
                  {l.label}
                </span>
              ) : (
                <Link
                  key={l.href}
                  href={l.href}
                  target={l.external ? "_blank" : undefined}
                  className={`block rounded-lg px-3 py-2 text-sm ${isActive(l.href) ? "bg-gold-600 text-white" : "hover:bg-stone-800"}`}
                >
                  {l.label}
                </Link>
              ),
            )}
          </div>
        ))}
      </nav>
      <div className="space-y-1 border-t border-stone-700 p-3">
        <LanguageSwitch className="w-full rounded-lg px-3 py-2 text-start text-sm text-stone-400 hover:bg-stone-800" />
        <form action={logout}>
          <button className="w-full rounded-lg px-3 py-2 text-start text-sm text-stone-400 hover:bg-stone-800">
            {t.nav.logout}
          </button>
        </form>
      </div>
    </aside>
  );
}
