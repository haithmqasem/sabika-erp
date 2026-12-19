import { getI18n } from "@/i18n/server";
import { requirePage } from "@/server/auth";
import { SupplierForm } from "../SupplierForm";

export default async function NewSupplierPage() {
  await requirePage("suppliers.manage");
  const { t } = await getI18n();
  return (
    <div className="max-w-4xl">
      <h1 className="page-title">{t.suppliers.newTitle}</h1>
      <SupplierForm />
    </div>
  );
}
