import {
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  Coins,
  FileText,
  HandCoins,
  Landmark,
  type LucideIcon,
  NotebookPen,
  Package,
  PackagePlus,
  Percent,
  Receipt,
  ScanBarcode,
  Scale,
  Store,
  TrendingUp,
  Undo2,
  Users,
  Wallet,
} from "lucide-react";
import Link from "next/link";
import { fill, type Dict, type Locale } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { db } from "@/lib/db";
import { fmtDate, fmtHijri, fmtInt, fmtMoney, fmtWeight } from "@/lib/format";
import { can, canAny, type Permission, type PermissionHolder } from "@/lib/permissions";
import { latestPrices } from "@/lib/prices";
import { requirePage } from "@/server/auth";

export const dynamic = "force-dynamic";

type Tile = { href: string; label: string; icon: LucideIcon; anyOf: Permission[]; tone: string };

/** أرصدة الصناديق والبنوك من دفتر الأستاذ (كل الحسابات تحت مجموعتي النقدية) */
async function cashBalance() {
  const groups = await db.account.findMany({
    where: { systemKey: { in: ["CASH_GROUP", "BANK_GROUP"] } },
    select: { code: true },
  });
  const sums = await db.journalLine.aggregate({
    where: { account: { OR: groups.map((g) => ({ code: { startsWith: g.code } })) } },
    _sum: { debit: true, credit: true },
  });
  return Number(sums._sum.debit ?? 0) - Number(sums._sum.credit ?? 0);
}

async function kpis(holder: PermissionHolder) {
  const year = new Date(new Date().getFullYear(), 0, 1);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const sales = can(holder, "dashboard.view_sales");
  const [salesYear, todaySales, todayReturns, returnsYear, customers, receipts, cash] = await Promise.all([
    sales
      ? db.salesInvoice.aggregate({
          where: { createdAt: { gte: year }, status: "ACTIVE" },
          _sum: { total: true },
          _count: true,
        })
      : null,
    sales
      ? db.salesInvoice.aggregate({ where: { createdAt: { gte: today }, status: "ACTIVE" }, _sum: { total: true } })
      : null,
    sales ? db.salesReturn.aggregate({ where: { createdAt: { gte: today } }, _sum: { total: true } }) : null,
    sales
      ? db.salesReturn.aggregate({ where: { createdAt: { gte: year } }, _sum: { total: true }, _count: true })
      : null,
    can(holder, "customers.view") ? db.customer.count({ where: { active: true } }) : null,
    can(holder, "vouchers.view")
      ? db.voucher.aggregate({
          where: { type: "RECEIPT", status: "ACTIVE", date: { gte: year } },
          _sum: { amount: true },
          _count: true,
        })
      : null,
    can(holder, "reports.financial") ? cashBalance() : null,
  ]);
  return { year: year.getFullYear(), salesYear, todaySales, todayReturns, returnsYear, customers, receipts, cash };
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const { denied } = await searchParams;
  const actor = await requirePage();
  const { t, locale } = await getI18n();
  const d = t.dashboard;
  const deniedBox = denied && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{t.common.denied}</p>;
  const now = new Date();
  const header = (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="page-title mb-1">{fill(d.greeting, { name: actor.name })}</h1>
        <p className="text-sm text-stone-500">
          {now.toLocaleDateString(locale === "ar" ? "ar-SA" : "en-US", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
            calendar: "gregory",
          })}
          {" · "}
          {fmtHijri(now, locale)}
        </p>
      </div>
    </div>
  );

  // لا نحوّل من لا يملك صلاحية اللوحة إلى صفحة أخرى، حتى لا تتكرر التحويلات
  if (!can(actor, "dashboard.view"))
    return (
      <div className="space-y-6">
        {header}
        {deniedBox}
        <Shortcuts t={t} holder={actor} />
      </div>
    );

  const [k, prices, inStock, byKarat] = await Promise.all([
    kpis(actor),
    latestPrices(),
    db.item.count({ where: { status: "IN_STOCK" } }),
    db.item.groupBy({
      by: ["karatId"],
      where: { status: "IN_STOCK" },
      _sum: { grossWeight: true, stoneWeight: true },
      _count: true,
    }),
  ]);
  const weightByKarat = new Map(byKarat.map((g) => [g.karatId, g]));
  const netOf = (karatId: string) => {
    const g = weightByKarat.get(karatId);
    return g ? Number(g._sum.grossWeight ?? 0) - Number(g._sum.stoneWeight ?? 0) : 0;
  };
  const stockValue = prices.reduce((sum, p) => sum + netOf(p.karatId) * (p.pricePerGram ?? 0), 0);
  const sar = (n: number) => fmtMoney(n, locale);
  const year = k.year.toLocaleString(locale === "ar" ? "ar-SA" : "en-US", { useGrouping: false });
  const num = (v: { toString(): string } | null | undefined) => Number(v?.toString() ?? 0);

  const cards: { label: string; value: string; unit?: string; hint: string; icon: LucideIcon; highlight?: boolean }[] =
    [];
  if (k.salesYear)
    cards.push({
      label: d.salesYear,
      value: sar(num(k.salesYear._sum.total)),
      unit: t.common.sar,
      hint: fill(d.invoicesN, { n: fmtInt(k.salesYear._count, locale), year }),
      icon: Receipt,
      highlight: true,
    });
  if (k.todaySales)
    cards.push({
      label: d.todaySales,
      value: sar(num(k.todaySales._sum.total) - num(k.todayReturns?._sum.total)),
      unit: t.common.sar,
      hint: fmtDate(now, locale).split(",")[0],
      icon: TrendingUp,
    });
  if (k.customers !== null)
    cards.push({ label: d.customers, value: fmtInt(k.customers, locale), hint: d.customersHint, icon: Users });
  if (k.receipts)
    cards.push({
      label: d.receipts,
      value: sar(num(k.receipts._sum.amount)),
      unit: t.common.sar,
      hint: fill(d.receiptsN, { n: fmtInt(k.receipts._count, locale), year }),
      icon: Wallet,
    });
  if (k.returnsYear)
    cards.push({
      label: d.returns,
      value: sar(num(k.returnsYear._sum.total)),
      unit: t.common.sar,
      hint: fill(d.returnsN, { n: fmtInt(k.returnsYear._count, locale), year }),
      icon: Undo2,
    });
  if (k.cash !== null)
    cards.push({ label: d.cash, value: sar(k.cash), unit: t.common.sar, hint: d.cashHint, icon: Landmark });
  cards.push({
    label: d.stockValue,
    value: sar(stockValue),
    unit: t.common.sar,
    hint: fill(d.stockHint, { n: fmtInt(inStock, locale) }),
    icon: Coins,
  });

  return (
    <div className="space-y-6">
      {header}
      {deniedBox}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <Kpi key={c.label} {...c} />
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-5">
        <div className="xl:col-span-3">
          <Shortcuts t={t} holder={actor} />
        </div>
        <div className="xl:col-span-2">
          <ReportLinks t={t} holder={actor} />
        </div>
      </div>
      <PricesCard
        t={t}
        locale={locale}
        prices={prices}
        netOf={netOf}
        count={(id) => weightByKarat.get(id)?._count ?? 0}
        canUpdate={can(actor, "prices.update")}
      />
    </div>
  );
}

function Kpi({
  label,
  value,
  unit,
  hint,
  icon: Icon,
  highlight,
}: {
  label: string;
  value: string;
  unit?: string;
  hint: string;
  icon: LucideIcon;
  highlight?: boolean;
}) {
  return (
    <div
      className={`flex items-start justify-between gap-3 rounded-2xl p-5 shadow-sm ${highlight ? "bg-ink text-gold-100" : "border border-stone-200 bg-white"}`}
    >
      <div className="min-w-0">
        <div className={`text-sm ${highlight ? "text-gold-100/80" : "text-stone-500"}`}>{label}</div>
        <div
          className={`mt-2 text-xl font-bold whitespace-nowrap tabular-nums 2xl:text-2xl ${highlight ? "text-white" : "text-stone-900"}`}
        >
          {value}
          {unit && (
            <span className={`ms-1 text-xs font-medium ${highlight ? "text-gold-100/70" : "text-stone-400"}`}>
              {unit}
            </span>
          )}
        </div>
        <div className={`mt-1 text-xs ${highlight ? "text-gold-500" : "text-stone-400"}`}>{hint}</div>
      </div>
      <span
        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl ${highlight ? "text-gold-500 bg-white/10" : "bg-gold-50 text-gold-700"}`}
      >
        <Icon size={22} />
      </span>
    </div>
  );
}

function Shortcuts({ t, holder }: { t: Dict; holder: PermissionHolder }) {
  const n = t.nav;
  const tiles: Tile[] = [
    { href: "/sales/new", label: n.pos, icon: ScanBarcode, anyOf: ["sales.create"], tone: "bg-sky-50 text-sky-700" },
    {
      href: "/sales",
      label: n.invoices,
      icon: Receipt,
      anyOf: ["sales.view_all", "sales.view_own"],
      tone: "bg-emerald-50 text-emerald-700",
    },
    {
      href: "/purchases/new",
      label: n.newPurchase,
      icon: FileText,
      anyOf: ["purchases.create"],
      tone: "bg-indigo-50 text-indigo-700",
    },
    {
      href: "/vouchers/new?type=RECEIPT",
      label: n.receipts,
      icon: Wallet,
      anyOf: ["vouchers.receipt"],
      tone: "bg-amber-50 text-amber-700",
    },
    {
      href: "/vouchers/new?type=PAYMENT",
      label: n.payments,
      icon: ArrowLeftRight,
      anyOf: ["vouchers.payment"],
      tone: "bg-rose-50 text-rose-700",
    },
    {
      href: "/scrap/new",
      label: n.scrapBuy,
      icon: HandCoins,
      anyOf: ["scrap.buy"],
      tone: "bg-orange-50 text-orange-700",
    },
    {
      href: "/items/new",
      label: n.newItem,
      icon: PackagePlus,
      anyOf: ["items.create"],
      tone: "bg-teal-50 text-teal-700",
    },
    { href: "/items", label: n.items, icon: Package, anyOf: ["items.view"], tone: "bg-stone-100 text-stone-700" },
    {
      href: "/customers",
      label: n.customers,
      icon: Users,
      anyOf: ["customers.view"],
      tone: "bg-cyan-50 text-cyan-700",
    },
    {
      href: "/suppliers",
      label: n.suppliers,
      icon: Store,
      anyOf: ["suppliers.view"],
      tone: "bg-violet-50 text-violet-700",
    },
    {
      href: "/journal/new",
      label: n.journal,
      icon: NotebookPen,
      anyOf: ["journal.create"],
      tone: "bg-lime-50 text-lime-700",
    },
    {
      href: "/gold-prices",
      label: n.goldPrices,
      icon: Coins,
      anyOf: ["prices.update"],
      tone: "bg-gold-50 text-gold-700",
    },
  ].filter((x) => canAny(holder, x.anyOf as Permission[])) as Tile[];
  if (!tiles.length) return null;
  return (
    <section className="card h-full">
      <h2 className="mb-4 text-lg font-bold">{t.dashboard.shortcuts}</h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-4">
        {tiles.map(({ href, label, icon: Icon, tone }) => (
          <Link
            key={href}
            href={href}
            className="group hover:border-gold-500 flex items-center gap-3 rounded-xl border border-stone-200 bg-stone-50/60 p-3 transition hover:-translate-y-0.5 hover:bg-white hover:shadow-sm"
          >
            <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${tone}`}>
              <Icon size={19} />
            </span>
            <span className="text-sm font-semibold text-stone-800">{label}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function ReportLinks({ t, holder }: { t: Dict; holder: PermissionHolder }) {
  const r = t.reportsUi;
  const links: { href: string; label: string; icon: LucideIcon; perm: Permission }[] = [
    { href: "/reports/trial-balance", label: r.trialBalance, icon: Scale, perm: "reports.financial" },
    { href: "/reports/account-statement", label: r.accountStatement, icon: FileText, perm: "reports.financial" },
    { href: "/reports/income", label: r.income, icon: TrendingUp, perm: "reports.financial" },
    { href: "/reports/balance-sheet", label: r.balanceSheet, icon: BarChart3, perm: "reports.financial" },
    { href: "/reports/vat", label: r.vat, icon: Percent, perm: "reports.vat" },
    { href: "/reports/customers", label: r.customers, icon: Users, perm: "reports.customers" },
    { href: "/reports/suppliers", label: r.suppliers, icon: Store, perm: "reports.suppliers" },
    { href: "/accounts", label: t.nav.accounts, icon: BookOpen, perm: "accounts.view" },
  ];
  const visible = links.filter((l) => can(holder, l.perm));
  if (!visible.length) return null;
  return (
    <section className="card h-full">
      <h2 className="mb-3 text-lg font-bold">{t.dashboard.reportsTitle}</h2>
      <div className="grid grid-cols-1 divide-y divide-stone-100 sm:grid-cols-2 sm:divide-y-0">
        {visible.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className="hover:bg-gold-50 flex items-center gap-3 rounded-lg px-2 py-2.5 text-sm"
          >
            <span className="bg-ink/5 text-ink flex h-8 w-8 items-center justify-center rounded-lg">
              <Icon size={16} />
            </span>
            <span className="font-medium text-stone-700">{label}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function PricesCard({
  t,
  locale,
  prices,
  netOf,
  count,
  canUpdate,
}: {
  t: Dict;
  locale: Locale;
  prices: Awaited<ReturnType<typeof latestPrices>>;
  netOf: (id: string) => number;
  count: (id: string) => number;
  canUpdate: boolean;
}) {
  const d = t.dashboard;
  return (
    <section className="card">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-lg font-bold">{d.pricesTitle}</h2>
        {canUpdate && (
          <Link href="/gold-prices" className="btn-ghost">
            {d.updatePrices}
          </Link>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {prices.map((p) => (
          <div key={p.karatId} className="rounded-xl border border-stone-200 p-4">
            <div className="flex items-center justify-between">
              <span className="bg-gold-50 text-gold-800 rounded-lg px-2 py-0.5 text-sm font-bold">
                {fill(t.common.karatN, { n: p.karat })}
              </span>
              <span className="text-xs text-stone-400">
                {p.effectiveAt ? fmtDate(p.effectiveAt, locale) : t.common.none}
              </span>
            </div>
            <div className="mt-3 text-xl font-bold tabular-nums">
              {p.pricePerGram ? (
                `${fmtMoney(p.pricePerGram, locale)} ${t.common.sar}`
              ) : (
                <span className="text-base text-red-600">{d.notSet}</span>
              )}
            </div>
            <div className="mt-1 text-xs text-stone-500">
              {d.itemCount}: {fmtInt(count(p.karatId), locale)} · {d.netWeight}: {fmtWeight(netOf(p.karatId), locale)}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
