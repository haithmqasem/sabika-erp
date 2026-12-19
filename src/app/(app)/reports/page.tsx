import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { can, type Permission } from "@/lib/permissions";
import { requirePage } from "@/server/auth";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const actor = await requirePage("reports.financial", "reports.customers", "reports.suppliers", "reports.vat");
  const { t } = await getI18n();
  const r = t.reportsUi;
  const cards: { href: string; title: string; desc: string; perm: Permission }[] = [
    { href: "/reports/trial-balance", title: r.trialBalance, desc: r.trialBalanceDesc, perm: "reports.financial" },
    { href: "/reports/income", title: r.income, desc: r.incomeDesc, perm: "reports.financial" },
    { href: "/reports/balance-sheet", title: r.balanceSheet, desc: r.balanceSheetDesc, perm: "reports.financial" },
    { href: "/reports/cash-flow", title: r.cashFlow, desc: r.cashFlowDesc, perm: "reports.financial" },
    {
      href: "/reports/account-statement",
      title: r.accountStatement,
      desc: r.accountStatementDesc,
      perm: "reports.financial",
    },
    { href: "/reports/vat", title: r.vat, desc: r.vatDesc, perm: "reports.vat" },
    { href: "/reports/customers", title: r.customers, desc: r.customersDesc, perm: "reports.customers" },
    { href: "/reports/suppliers", title: r.suppliers, desc: r.suppliersDesc, perm: "reports.suppliers" },
  ];
  return (
    <div className="space-y-6">
      <h1 className="page-title">{r.title}</h1>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {cards
          .filter((c) => can(actor, c.perm))
          .map((c) => (
            <Link key={c.href} href={c.href} className="card hover:border-gold-500 block transition">
              <div className="text-gold-700 font-semibold">{c.title}</div>
              <div className="mt-1 text-sm text-stone-500">{c.desc}</div>
            </Link>
          ))}
      </div>
    </div>
  );
}
