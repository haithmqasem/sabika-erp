import { getI18n } from "@/i18n/server";
import { can } from "@/lib/permissions";
import { requirePage } from "@/server/auth";
import { PosClient } from "./PosClient";

export const dynamic = "force-dynamic";

export default async function PosPage() {
  const actor = await requirePage("sales.create");
  const { t } = await getI18n();
  return (
    <div>
      <h1 className="page-title">{t.sales.posTitle}</h1>
      <PosClient maxDiscountPct={can(actor, "sales.discount") ? actor.maxDiscountPct : 0} />
    </div>
  );
}
