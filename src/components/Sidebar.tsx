"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { fill } from "@/i18n";
import { useI18n } from "@/i18n/client";
import { LanguageSwitch } from "./LanguageSwitch";

type NavLink = { href: string; label: string; soon?: boolean };

export function Sidebar({ name, logout }: { name: string; logout: () => Promise<void> }) {
  const path = usePathname();
  const { t } = useI18n();
  const sections: { title: string; links: NavLink[] }[] = [
    { title: t.nav.home, links: [{ href: "/", label: t.nav.dashboard }] },
    {
      title: t.nav.sales,
      links: [
        { href: "/sales/new", label: t.nav.pos },
        { href: "/sales", label: t.nav.invoices },
      ],
    },
    {
      title: t.nav.inventory,
      links: [
        { href: "/items", label: t.nav.items },
        { href: "/items/new", label: t.nav.newItem },
        { href: "/warehouses", label: t.nav.warehouses },
      ],
    },
    { title: t.nav.settings, links: [{ href: "/gold-prices", label: t.nav.goldPrices }] },
    {
      title: t.nav.soon,
      links: [
        { href: "#", label: t.nav.purchases, soon: true },
        { href: "#", label: t.nav.finance, soon: true },
      ],
    },
  ];

  return (
    <aside className="no-print flex w-60 shrink-0 flex-col bg-stone-900 text-stone-200">
      <div className="border-b border-stone-700 p-5">
        <div className="text-gold-500 text-2xl font-bold">{t.appName}</div>
        <div className="mt-1 text-xs text-stone-400">{fill(t.nav.hello, { name })}</div>
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto p-3">
        {sections.map((s) => (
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
                  className={`block rounded-lg px-3 py-2 text-sm ${path === l.href ? "bg-gold-600 text-white" : "hover:bg-stone-800"}`}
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
