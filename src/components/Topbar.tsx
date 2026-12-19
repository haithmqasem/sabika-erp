"use client";

import { ChevronLeft, Expand, Home, LogOut, Shrink } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useI18n } from "@/i18n/client";
import { LanguageSwitch } from "./LanguageSwitch";
import { activeLink, useNav } from "./nav";

type Props = { name: string; roleName: string; logout: () => Promise<void> };

/** الشريط العلوي: مسار الصفحة، ملء الشاشة، اللغة، والمستخدم */
export function Topbar({ name, roleName, logout }: Props) {
  const { t } = useI18n();
  const path = usePathname();
  const query = useSearchParams().toString();
  const active = activeLink(useNav(), path, query);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const on = () => setFull(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", on);
    return () => document.removeEventListener("fullscreenchange", on);
  }, []);
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join("");
  const btn =
    "flex h-9 items-center gap-2 rounded-xl border border-stone-200 bg-white px-3 text-sm text-stone-600 hover:border-gold-500 hover:text-gold-700";

  return (
    <header className="no-print sticky top-0 z-20 flex items-center justify-between gap-4 border-b border-stone-200 bg-white/85 px-8 py-3 backdrop-blur">
      <nav className="flex items-center gap-2 text-sm text-stone-500">
        <Link href="/" className="hover:text-gold-700" aria-label={t.nav.home}>
          <Home size={16} />
        </Link>
        {active && active.link.href !== "/" && (
          <>
            <ChevronLeft size={14} className="ltr:rotate-180" />
            <span>{active.section.title}</span>
            <ChevronLeft size={14} className="ltr:rotate-180" />
            <span className="font-semibold text-stone-800">{active.link.label}</span>
          </>
        )}
      </nav>
      <div className="flex items-center gap-2">
        <button
          type="button"
          className={btn}
          title={t.nav.fullscreen}
          aria-label={t.nav.fullscreen}
          onClick={() =>
            document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
          }
        >
          {full ? <Shrink size={16} /> : <Expand size={16} />}
        </button>
        <LanguageSwitch className={btn} />
        <div className="flex items-center gap-3 rounded-xl border border-stone-200 bg-white py-1 ps-1 pe-3">
          <span className="bg-ink text-gold-100 flex h-8 w-8 items-center justify-center rounded-lg text-sm font-bold">
            {initials}
          </span>
          <div className="leading-tight">
            <div className="text-sm font-semibold text-stone-800">{name}</div>
            <div className="text-[11px] text-stone-500">{roleName}</div>
          </div>
        </div>
        <form action={logout}>
          <button className={btn} title={t.nav.logout} aria-label={t.nav.logout}>
            <LogOut size={16} className="ltr:rotate-180" />
          </button>
        </form>
      </div>
    </header>
  );
}
