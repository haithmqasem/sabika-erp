import Link from "next/link";
import { getI18n } from "@/i18n/server";
import { company } from "@/lib/company";
import { can } from "@/lib/permissions";
import { requirePage } from "@/server/auth";
import { supplierOptions } from "@/server/services/suppliers";
import { itemFormOptions } from "../../items/formData";
import { PurchaseClient } from "./PurchaseClient";

export const dynamic = "force-dynamic";

export default async function NewPurchasePage() {
  const actor = await requirePage("purchases.create");
  const { t, locale } = await getI18n();
  const [options, suppliers] = await Promise.all([itemFormOptions(locale), supplierOptions(actor)]);
  return (
    <div>
      <div className="flex items-center justify-between">
        <h1 className="page-title">{t.purchases.newTitle}</h1>
        {can(actor, "suppliers.manage") && (
          <Link href="/suppliers/new" className="btn-ghost">
            {t.suppliers.add}
          </Link>
        )}
      </div>
      <PurchaseClient {...options} suppliers={suppliers} vatRate={company.vatRate} />
    </div>
  );
}
