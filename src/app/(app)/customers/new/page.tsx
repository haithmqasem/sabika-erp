import { getI18n } from "@/i18n/server";
import { requirePage } from "@/server/auth";
import { CustomerForm } from "../CustomerForm";

export default async function NewCustomerPage() {
  await requirePage("customers.manage");
  const { t } = await getI18n();
  return (
    <div className="max-w-4xl">
      <h1 className="page-title">{t.customers.newTitle}</h1>
      <CustomerForm />
    </div>
  );
}
