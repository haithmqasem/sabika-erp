import { getI18n } from "@/i18n/server";
import { can } from "@/lib/permissions";
import { requirePage } from "@/server/auth";
import { ItemForm } from "../ItemForm";
import { itemFormOptions } from "../formData";

export const dynamic = "force-dynamic";

export default async function NewItemPage() {
  const actor = await requirePage("items.create");
  const { t, locale } = await getI18n();
  return (
    <div>
      <h1 className="page-title">{t.items.newTitle}</h1>
      <ItemForm {...await itemFormOptions(locale)} canEditPricing={true} canViewCost={can(actor, "items.view_cost")} />
    </div>
  );
}
