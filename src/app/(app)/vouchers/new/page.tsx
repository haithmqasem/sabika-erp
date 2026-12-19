import { getI18n } from "@/i18n/server";
import { db } from "@/lib/db";
import { requirePage } from "@/server/auth";
import { postableAccounts } from "@/server/services/accounts";
import { customerOptions } from "@/server/services/customers";
import { listBanks, listCashBoxes } from "@/server/services/settings";
import { supplierOptions } from "@/server/services/suppliers";
import { VoucherForm } from "./VoucherForm";

export const dynamic = "force-dynamic";

type SP = { type?: string; customerId?: string; supplierId?: string };

export default async function NewVoucherPage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = await searchParams;
  const type = sp.type === "PAYMENT" ? "PAYMENT" : "RECEIPT";
  const actor = await requirePage(type === "PAYMENT" ? "vouchers.payment" : "vouchers.receipt");
  const { t, locale } = await getI18n();
  const [customers, suppliers, accounts, boxes, banks, me] = await Promise.all([
    customerOptions(actor),
    supplierOptions(actor),
    postableAccounts(actor),
    listCashBoxes(actor),
    listBanks(actor),
    db.user.findUnique({ where: { id: actor.userId }, include: { branch: true } }),
  ]);
  const name = (a: { name: string; nameEn: string | null }) => (locale === "en" && a.nameEn) || a.name;
  // الصناديق والبنوك والذمم لها سنداتها، فلا تظهر كحساب مقابل
  const counter = accounts.filter((a) => !["RECEIVABLES", "PAYABLES", "GOLD_PAYABLE"].includes(a.systemKey ?? ""));
  return (
    <div className="max-w-4xl">
      <h1 className="page-title">{t.vouchersUi[type]}</h1>
      <VoucherForm
        type={type}
        customers={customers.map((c) => ({
          id: c.id,
          label: `${c.code} · ${c.name}${c.phone ? ` · ${c.phone}` : ""}`,
        }))}
        suppliers={suppliers.map((s) => ({ id: s.id, label: s.name }))}
        accounts={counter.map((a) => ({ id: a.id, label: `${a.code} · ${name(a)}` }))}
        cashBoxes={boxes.filter((b) => b.active).map((b) => ({ id: b.id, label: `${b.name} · ${b.branch.name}` }))}
        banks={banks.filter((b) => b.active).map((b) => ({ id: b.id, label: b.name }))}
        initial={{
          party: sp.customerId ? "customer" : sp.supplierId ? "supplier" : undefined,
          customerId: sp.customerId,
          supplierId: sp.supplierId,
          cashBoxId: me?.branch?.defaultCashBoxId ?? undefined,
        }}
      />
    </div>
  );
}
