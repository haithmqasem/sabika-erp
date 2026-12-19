import { getI18n } from "@/i18n/server";
import { can } from "@/lib/permissions";
import { requirePage } from "@/server/auth";
import { itemFormOptions } from "../../items/formData";
import { ScrapClient } from "./ScrapClient";

export const dynamic = "force-dynamic";

export default async function BuyScrapPage() {
  const actor = await requirePage("scrap.buy");
  const { t, locale } = await getI18n();
  const { warehouses, karats } = await itemFormOptions(locale);
  return (
    <div>
      <h1 className="page-title">{t.scrap.buyTitle}</h1>
      <ScrapClient warehouses={warehouses} karats={karats} canOverride={can(actor, "scrap.price_override")} />
    </div>
  );
}
