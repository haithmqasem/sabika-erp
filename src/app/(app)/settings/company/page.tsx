import { getI18n } from "@/i18n/server";
import { can } from "@/lib/permissions";
import { requirePage } from "@/server/auth";
import { getCompany } from "@/server/services/company";
import { CompanyForm } from "./CompanyForm";

export const dynamic = "force-dynamic";

export default async function CompanyPage() {
  const actor = await requirePage("settings.view");
  const { t } = await getI18n();
  const company = await getCompany();
  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">{t.settings.company}</h1>
        <p className="text-sm text-stone-500">{t.settings.companyHint}</p>
      </div>
      <CompanyForm company={company} canEdit={can(actor, "settings.manage")} />
    </div>
  );
}
