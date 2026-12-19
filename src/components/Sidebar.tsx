"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const sections = [
  { title: "الرئيسية", links: [{ href: "/", label: "لوحة التحكم" }] },
  {
    title: "المخازن",
    links: [
      { href: "/items", label: "القطع والأصناف" },
      { href: "/items/new", label: "إدخال قطعة" },
      { href: "/warehouses", label: "المستودعات" },
    ],
  },
  { title: "الإعدادات", links: [{ href: "/gold-prices", label: "أسعار الذهب" }] },
  {
    title: "قريباً",
    links: [
      { href: "#", label: "المبيعات ونقطة البيع", soon: true },
      { href: "#", label: "المشتريات", soon: true },
      { href: "#", label: "المالية والحسابات", soon: true },
    ],
  },
];

export function Sidebar({ name, logout }: { name: string; logout: () => Promise<void> }) {
  const path = usePathname();
  return (
    <aside className="flex w-60 shrink-0 flex-col bg-stone-900 text-stone-200">
      <div className="border-b border-stone-700 p-5">
        <div className="text-2xl font-bold text-gold-500">سبيكة</div>
        <div className="mt-1 text-xs text-stone-400">مرحباً، {name}</div>
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto p-3">
        {sections.map((s) => (
          <div key={s.title}>
            <div className="mb-1 px-2 text-xs font-semibold text-stone-500">{s.title}</div>
            {s.links.map((l) =>
              "soon" in l ? (
                <span key={l.label} className="block rounded-lg px-3 py-2 text-sm text-stone-600">{l.label}</span>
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
      <form action={logout} className="border-t border-stone-700 p-3">
        <button className="w-full rounded-lg px-3 py-2 text-right text-sm text-stone-400 hover:bg-stone-800">تسجيل الخروج</button>
      </form>
    </aside>
  );
}
