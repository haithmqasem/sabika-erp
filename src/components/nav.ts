"use client";

import {
  ArrowLeftRight,
  BadgePercent,
  BarChart3,
  BookOpen,
  Boxes,
  Building2,
  Coins,
  FileSpreadsheet,
  FileText,
  HandCoins,
  Home,
  KeyRound,
  Landmark,
  LayoutDashboard,
  type LucideIcon,
  NotebookPen,
  Package,
  PackagePlus,
  Receipt,
  Recycle,
  ScanBarcode,
  ScrollText,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Store,
  Truck,
  UserCog,
  Users,
  Vault,
  Wallet,
  Warehouse,
} from "lucide-react";
import { useI18n } from "@/i18n/client";
import type { Permission } from "@/lib/permissions";

export type NavLink = { href: string; label: string; icon: LucideIcon; anyOf?: Permission[]; external?: boolean };
export type NavSection = { key: string; title: string; icon: LucideIcon; links: NavLink[] };

/** هيكل القائمة الموحّد: يستخدمه الشريط الجانبي والشريط العلوي (مسار الصفحة) */
export function useNav(): NavSection[] {
  const { t } = useI18n();
  const n = t.nav;
  return [
    { key: "home", title: n.home, icon: Home, links: [{ href: "/", label: n.dashboard, icon: LayoutDashboard }] },
    {
      key: "sales",
      title: n.sales,
      icon: ShoppingCart,
      links: [
        { href: "/sales/new", label: n.pos, icon: ScanBarcode, anyOf: ["sales.create"] },
        { href: "/sales", label: n.invoices, icon: Receipt, anyOf: ["sales.view_all", "sales.view_own"] },
        { href: "/customers", label: n.customers, icon: Users, anyOf: ["customers.view"] },
      ],
    },
    {
      key: "inventory",
      title: n.inventory,
      icon: Boxes,
      links: [
        { href: "/items", label: n.items, icon: Package, anyOf: ["items.view"] },
        { href: "/items/new", label: n.newItem, icon: PackagePlus, anyOf: ["items.create"] },
        { href: "/warehouses", label: n.warehouses, icon: Warehouse, anyOf: ["warehouses.view"] },
      ],
    },
    {
      key: "purchases",
      title: n.purchases,
      icon: Truck,
      links: [
        { href: "/purchases/new", label: n.newPurchase, icon: FileText, anyOf: ["purchases.create"] },
        { href: "/purchases", label: n.purchaseInvoices, icon: ScrollText, anyOf: ["purchases.view"] },
        { href: "/suppliers", label: n.suppliers, icon: Store, anyOf: ["suppliers.view"] },
      ],
    },
    {
      key: "scrap",
      title: n.scrap,
      icon: Recycle,
      links: [
        { href: "/scrap/new", label: n.scrapBuy, icon: HandCoins, anyOf: ["scrap.buy"] },
        { href: "/scrap", label: n.scrapList, icon: ScrollText, anyOf: ["scrap.view", "scrap.buy"] },
        { href: "/scrap/stock", label: n.scrapStock, icon: Vault, anyOf: ["scrap.view", "scrap.dispose"] },
      ],
    },
    {
      key: "accounting",
      title: n.accounting,
      icon: Landmark,
      links: [
        {
          href: "/vouchers?type=RECEIPT",
          label: n.receipts,
          icon: Wallet,
          anyOf: ["vouchers.view", "vouchers.receipt"],
        },
        {
          href: "/vouchers?type=PAYMENT",
          label: n.payments,
          icon: ArrowLeftRight,
          anyOf: ["vouchers.view", "vouchers.payment"],
        },
        { href: "/journal", label: n.journal, icon: NotebookPen, anyOf: ["journal.view"] },
        { href: "/accounts", label: n.accounts, icon: BookOpen, anyOf: ["accounts.view"] },
        {
          href: "/reports",
          label: n.reports,
          icon: BarChart3,
          anyOf: ["reports.financial", "reports.customers", "reports.suppliers", "reports.vat"],
        },
      ],
    },
    {
      key: "settings",
      title: n.settings,
      icon: Settings,
      links: [
        { href: "/settings/company", label: n.company, icon: Building2, anyOf: ["settings.view"] },
        { href: "/gold-prices", label: n.goldPrices, icon: Coins, anyOf: ["prices.view"] },
        { href: "/settings/branches", label: n.branches, icon: Store, anyOf: ["settings.view"] },
        { href: "/settings/cash-boxes", label: n.cashBoxes, icon: Vault, anyOf: ["settings.view"] },
        { href: "/settings/banks", label: n.banks, icon: Landmark, anyOf: ["settings.view"] },
        { href: "/settings/import", label: n.import, icon: FileSpreadsheet, anyOf: ["import.run"] },
      ],
    },
    {
      key: "admin",
      title: n.admin,
      icon: ShieldCheck,
      links: [
        { href: "/admin/users", label: n.users, icon: UserCog, anyOf: ["users.view"] },
        { href: "/admin/roles", label: n.roles, icon: ShieldCheck, anyOf: ["roles.manage"] },
        { href: "/admin/api-keys", label: n.apiKeys, icon: KeyRound, anyOf: ["api_keys.manage"] },
        { href: "/admin/audit", label: n.audit, icon: BadgePercent, anyOf: ["audit.view"] },
        { href: "/api-docs", label: n.apiDocs, icon: FileText, anyOf: ["api_keys.manage"], external: true },
      ],
    },
  ];
}

/** الرابط النشط: أطول مسار يطابق الصفحة الحالية (مع مراعاة ?type= في السندات) */
export function activeLink(sections: NavSection[], path: string, query: string) {
  let best: { section: NavSection; link: NavLink; score: number } | null = null;
  for (const section of sections)
    for (const link of section.links) {
      const [p, q] = link.href.split("?");
      const matches = path === p || (p !== "/" && path.startsWith(p + "/"));
      if (!matches || (q && !query.includes(q))) continue;
      const score = p.length + (q ? 100 : 0) + (path === p ? 50 : 0);
      if (!best || score > best.score) best = { section, link, score };
    }
  return best;
}
