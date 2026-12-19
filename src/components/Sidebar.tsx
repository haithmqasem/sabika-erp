"use client";

import { ChevronDown, PanelRightClose, PanelRightOpen, Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useI18n } from "@/i18n/client";
import { canAny } from "@/lib/permissions";
import { activeLink, useNav } from "./nav";

type Props = { isSuperAdmin: boolean; permissions: string[] };

const COLLAPSE_KEY = "sabika.sidebar.collapsed";

/** القائمة الجانبية: أقسام قابلة للطي، بحث في القائمة، ووضع مصغّر بالأيقونات فقط */
export function Sidebar({ isSuperAdmin, permissions }: Props) {
  const { t } = useI18n();
  const path = usePathname();
  const query = useSearchParams().toString();
  const nav = useNav();
  const [q, setQ] = useState("");
  const [collapsed, setCollapsed] = useState(false);
  const [open, setOpen] = useState<Record<string, boolean>>({});

  const visible = useMemo(() => {
    const holder = { isSuperAdmin, permissions: new Set(permissions) };
    return nav
      .map((s) => ({ ...s, links: s.links.filter((l) => !l.anyOf || canAny(holder, l.anyOf)) }))
      .filter((s) => s.links.length > 0);
  }, [nav, isSuperAdmin, permissions]);
  const active = activeLink(visible, path, query);

  useEffect(() => setCollapsed(localStorage.getItem(COLLAPSE_KEY) === "1"), []);
  const toggleCollapsed = () => {
    localStorage.setItem(COLLAPSE_KEY, collapsed ? "0" : "1");
    setCollapsed(!collapsed);
  };

  const term = q.trim().toLowerCase();
  const sections = term
    ? visible
        .map((s) => ({ ...s, links: s.links.filter((l) => l.label.toLowerCase().includes(term)) }))
        .filter((s) => s.links.length)
    : visible;
  // القسم مفتوح إن فتحه المستخدم، أو فيه الصفحة الحالية، أو أثناء البحث
  const isOpen = (key: string) => !!term || (open[key] ?? active?.section.key === key);

  return (
    <aside
      className={`no-print bg-ink sticky top-0 flex h-screen shrink-0 flex-col text-stone-300 transition-[width] ${collapsed ? "w-[72px]" : "w-64"}`}
    >
      <div className="flex items-center justify-between gap-2 px-4 py-4">
        {!collapsed && (
          <Link href="/" className="text-gold-500 text-2xl font-black tracking-wide">
            {t.appName}
          </Link>
        )}
        <button
          type="button"
          onClick={toggleCollapsed}
          className="hover:text-gold-100 rounded-lg p-2 text-stone-400 hover:bg-white/5"
          aria-label={t.nav.toggleMenu}
          title={t.nav.toggleMenu}
        >
          {collapsed ? (
            <PanelRightOpen size={18} className="ltr:rotate-180" />
          ) : (
            <PanelRightClose size={18} className="ltr:rotate-180" />
          )}
        </button>
      </div>
      {!collapsed && (
        <div className="px-3 pb-3">
          <label className="focus-within:ring-gold-600 flex items-center gap-2 rounded-xl bg-white/5 px-3 py-2 text-sm focus-within:ring-1">
            <Search size={15} className="text-stone-500" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={t.nav.searchMenu}
              className="w-full bg-transparent text-stone-200 outline-none placeholder:text-stone-500"
            />
          </label>
        </div>
      )}
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 pb-4">
        {sections.map((s) => {
          const Icon = s.icon;
          const single = s.links.length === 1 && s.key === "home";
          if (collapsed || single)
            return (
              <div key={s.key} className={collapsed ? "space-y-1 border-b border-white/5 pb-1" : ""}>
                {s.links.map((l) => (
                  <NavItem key={l.href} link={l} active={active?.link.href === l.href} collapsed={collapsed} />
                ))}
              </div>
            );
          return (
            <div key={s.key}>
              <button
                type="button"
                onClick={() => setOpen({ ...open, [s.key]: !isOpen(s.key) })}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium hover:bg-white/5 ${active?.section.key === s.key ? "text-gold-100" : ""}`}
              >
                <Icon size={18} className={active?.section.key === s.key ? "text-gold-500" : "text-stone-500"} />
                <span className="flex-1 text-start">{s.title}</span>
                <ChevronDown
                  size={15}
                  className={`text-stone-500 transition-transform ${isOpen(s.key) ? "rotate-180" : ""}`}
                />
              </button>
              {isOpen(s.key) && (
                <div className="ms-5 space-y-0.5 border-s border-white/10 py-1 ps-2">
                  {s.links.map((l) => (
                    <NavItem key={l.href} link={l} active={active?.link.href === l.href} collapsed={false} />
                  ))}
                </div>
              )}
            </div>
          );
        })}
        {term && sections.length === 0 && <p className="px-3 py-4 text-sm text-stone-500">{t.nav.noResults}</p>}
      </nav>
    </aside>
  );
}

function NavItem({
  link,
  active,
  collapsed,
}: {
  link: ReturnType<typeof useNav>[number]["links"][number];
  active: boolean;
  collapsed: boolean;
}) {
  const Icon = link.icon;
  return (
    <Link
      href={link.href}
      target={link.external ? "_blank" : undefined}
      title={collapsed ? link.label : undefined}
      aria-current={active ? "page" : undefined}
      className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors ${collapsed ? "justify-center" : ""} ${
        active ? "bg-gold-600 font-semibold text-white shadow-sm" : "text-stone-300 hover:bg-white/5 hover:text-white"
      }`}
    >
      <Icon size={collapsed ? 19 : 16} className={active ? "text-white" : "text-stone-500"} />
      {!collapsed && <span>{link.label}</span>}
    </Link>
  );
}
