import { redirect } from "next/navigation";
import { getI18n } from "@/i18n/server";
import { can } from "@/lib/permissions";
import { requirePage } from "@/server/auth";
import { getItem } from "@/server/services/items";
import { ItemForm } from "../../ItemForm";
import { itemFormOptions } from "../../formData";

export const dynamic = "force-dynamic";

export default async function EditItemPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePage("items.edit");
  const { t, locale } = await getI18n();
  const { id } = await params;
  const item = await getItem(actor, id);
  if (item.status !== "IN_STOCK") redirect(`/items/${id}`);
  return (
    <div>
      <h1 className="page-title">
        {t.items.editTitle} <span className="font-mono text-base text-stone-500">{item.barcode}</span>
      </h1>
      <ItemForm
        {...await itemFormOptions(locale)}
        initial={{ ...item, categoryId: item.category.id, karatId: item.karat.id }}
        canEditPricing={can(actor, "items.edit_pricing")}
        canViewCost={can(actor, "items.view_cost")}
      />
    </div>
  );
}
