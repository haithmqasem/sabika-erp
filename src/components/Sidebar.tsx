"use client";

import { Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { useI18n } from "@/i18n/client";
import { canAny } from "@/lib/permissions";
import { activeLink, type NavLink, type NavSection, useNav } from "./nav";

type Props = { isSuperAdmin: boolean; permissions: string[] };
type Flyout = { key: string; top: number };

const SEARCH = "__search";

/**
 * القائمة الجانبية: شريط أيقونات ضيق (أيقونة واسم القسم تحتها)، والضغط على القسم
 * يفتح لوحة منبثقة بروابطه بجانب الشريط. البحث يفتح لوحة تبحث في كل الروابط.
 */
export function Sidebar({ isSuperAdmin, permissions }: Props) {
  const { t } = useI18n();
  const path = usePathname();
  const query = useSearchParams().toString();
  const nav = useNav();
  const [flyout, setFlyout] = useState<Flyout | null>(null);
  const [term, setTerm] = useState("");
  const panel = useRef<HTMLDivElement>(null);
  const rail = useRef<HTMLElement>(null);

  const visible = useMemo(() => {
    const holder = { isSuperAdmin, permissions: new Set(permissions) };
    return nav
      .map((s) => ({ ...s, links: s.links.filter((l) => !l.anyOf || canAny(holder, l.anyOf)) }))
      .filter((s) => s.links.length > 0);
  }, [nav, isSuperAdmin, permissions]);
  const active = activeLink(visible, path, query);

  // الإغلاق عند الانتقال لصفحة، أو الضغط خارج اللوحة، أو Escape
  useEffect(() => setFlyout(null), [path, query]);
  useEffect(() => {
    if (!flyout) return;
    const onClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (!panel.current?.contains(target) && !rail.current?.contains(target)) setFlyout(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFlyout(null);
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [flyout]);

  const open = (key: string, el: HTMLElement) => {
    if (flyout?.key === key) return setFlyout(null);
    setTerm("");
    // اللوحة تبدأ بمحاذاة الزر، ولا تتجاوز أسفل الشاشة
    setFlyout({ key, top: Math.max(8, Math.min(el.getBoundingClientRect().top, window.innerHeight - 420)) });
  };

  const section = visible.find((s) => s.key === flyout?.key);
  const results = term.trim()
    ? visible.flatMap((s) =>
        s.links
          .filter((l) => l.label.toLowerCase().includes(term.trim().toLowerCase()))
          .map((l) => ({ ...l, sectionTitle: s.title })),
      )
    : [];

  return (
    <>
      <aside
        ref={rail}
        className="no-print bg-ink sticky top-0 z-30 flex h-screen w-[88px] shrink-0 flex-col items-center gap-1 py-3"
      >
        <Link
          href="/"
          className="bg-gold-600 mb-3 flex h-12 w-12 items-center justify-center rounded-2xl text-2xl font-black text-white shadow-md"
          title={t.appName}
        >
          {t.appName.charAt(0)}
        </Link>
        <RailButton
          label={t.nav.search}
          icon={Search}
          active={false}
          open={flyout?.key === SEARCH}
          onClick={(el) => open(SEARCH, el)}
        />
        <nav className="flex w-full flex-1 flex-col items-center gap-1 overflow-y-auto px-2">
          {visible.map((s) =>
            s.links.length === 1 ? (
              <RailLink key={s.key} section={s} link={s.links[0]} active={active?.section.key === s.key} />
            ) : (
              <RailButton
                key={s.key}
                label={s.title}
                icon={s.icon}
                active={active?.section.key === s.key}
                open={flyout?.key === s.key}
                onClick={(el) => open(s.key, el)}
              />
            ),
          )}
        </nav>
      </aside>

      {flyout && (
        <div
          ref={panel}
          role="menu"
          style={{ top: flyout.top }}
          className="no-print fixed start-[96px] z-40 w-64 rounded-2xl border border-stone-200 bg-white p-2 shadow-xl"
        >
          {flyout.key === SEARCH ? (
            <div>
              <div className="flex items-center gap-2 rounded-xl border border-stone-200 px-3 py-2">
                <Search size={15} className="text-stone-400" />
                <input
                  autoFocus
                  value={term}
                  onChange={(e) => setTerm(e.target.value)}
                  placeholder={t.nav.searchMenu}
                  className="w-full bg-transparent text-sm outline-none"
                />
                {term && (
                  <button type="button" onClick={() => setTerm("")} aria-label={t.nav.search}>
                    <X size={14} className="text-stone-400" />
                  </button>
                )}
              </div>
              <div className="mt-1 max-h-80 overflow-y-auto">
                {results.map((l) => (
                  <PanelLink key={l.href} link={l} hint={l.sectionTitle} active={active?.link.href === l.href} />
                ))}
                {term && results.length === 0 && <p className="px-3 py-4 text-sm text-stone-400">{t.nav.noResults}</p>}
              </div>
            </div>
          ) : (
            section && (
              <div>
                <div className="flex items-center gap-3 border-b border-stone-100 px-2 pt-1 pb-3">
                  <span className="bg-gold-50 text-gold-700 flex h-9 w-9 items-center justify-center rounded-xl">
                    <section.icon size={18} />
                  </span>
                  <span className="text-base font-bold text-stone-900">{section.title}</span>
                </div>
                <div className="pt-1">
                  {section.links.map((l) => (
                    <PanelLink key={l.href} link={l} active={active?.link.href === l.href} />
                  ))}
                </div>
              </div>
            )
          )}
        </div>
      )}
    </>
  );
}

const railClass = (active: boolean, open: boolean) =>
  `flex w-full flex-col items-center gap-1 rounded-2xl px-1 py-2 text-[11px] leading-tight transition-colors ${
    active || open ? "bg-white/10 text-white" : "text-stone-400 hover:bg-white/5 hover:text-stone-100"
  }`;

function RailButton({
  label,
  icon: Icon,
  active,
  open,
  onClick,
}: {
  label: string;
  icon: NavSection["icon"];
  active: boolean;
  open: boolean;
  onClick: (el: HTMLElement) => void;
}) {
  return (
    <button
      type="button"
      aria-expanded={open}
      onClick={(e) => onClick(e.currentTarget)}
      className={railClass(active, open)}
    >
      <Icon size={21} className={active ? "text-gold-500" : ""} />
      <span className="line-clamp-2 text-center">{label}</span>
    </button>
  );
}

function RailLink({ section, link, active }: { section: NavSection; link: NavLink; active: boolean }) {
  const Icon = section.icon;
  return (
    <Link href={link.href} aria-current={active ? "page" : undefined} className={railClass(active, false)}>
      <Icon size={21} className={active ? "text-gold-500" : ""} />
      <span className="line-clamp-2 text-center">{section.title}</span>
    </Link>
  );
}

function PanelLink({ link, active, hint }: { link: NavLink; active: boolean; hint?: string }) {
  const Icon = link.icon;
  return (
    <Link
      href={link.href}
      target={link.external ? "_blank" : undefined}
      role="menuitem"
      className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm ${
        active ? "bg-gold-50 text-gold-800 font-semibold" : "text-stone-700 hover:bg-stone-50"
      }`}
    >
      <Icon size={17} className={active ? "text-gold-700" : "text-stone-400"} />
      <span className="flex-1">{link.label}</span>
      {hint && <span className="text-[11px] text-stone-400">{hint}</span>}
    </Link>
  );
}
