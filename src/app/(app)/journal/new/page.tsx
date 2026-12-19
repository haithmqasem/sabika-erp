import { getI18n } from "@/i18n/server";
import { db } from "@/lib/db";
import { requirePage } from "@/server/auth";
import { postableAccounts } from "@/server/services/accounts";
import { customerOptions } from "@/server/services/customers";
import { branchOptions } from "@/server/services/settings";
import { supplierOptions } from "@/server/services/suppliers";
import { JournalForm } from "./JournalForm";

export const dynamic = "force-dynamic";

export default async function NewJournalPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  const actor = await requirePage("journal.create");
  const { t, locale } = await getI18n();
  const kind = (await searchParams).kind === "OPENING" ? "OPENING" : "MANUAL";
  const [accounts, customers, suppliers, branches, boxes] = await Promise.all([
    postableAccounts(actor),
    customerOptions(actor),
    supplierOptions(actor),
    branchOptions(),
    db.cashBox.findMany({ where: { active: true }, select: { id: true, name: true, accountId: true } }),
  ]);
  const name = (a: { name: string; nameEn: string | null }) => (locale === "en" && a.nameEn) || a.name;
  return (
    <div className="space-y-4">
      <h1 className="page-title mb-0">{kind === "OPENING" ? t.journalUi.openingTitle : t.journalUi.newTitle}</h1>
      {kind === "OPENING" && <p className="text-sm text-stone-500">{t.journalUi.openingHint}</p>}
      <JournalForm
        kind={kind}
        accounts={accounts.map((a) => ({
          id: a.id,
          label: `${a.code} · ${name(a)}`,
          systemKey: a.systemKey,
          cashBoxes: boxes.filter((b) => b.accountId === a.id).map((b) => ({ id: b.id, label: b.name })),
        }))}
        customers={customers.map((c) => ({ id: c.id, label: `${c.code} · ${c.name}` }))}
        suppliers={suppliers.map((s) => ({ id: s.id, label: s.name }))}
        branches={branches.map((b) => ({ id: b.id, label: b.name }))}
        openingAccountId={kind === "OPENING" ? accounts.find((a) => a.systemKey === "OPENING")?.id : undefined}
      />
    </div>
  );
}
