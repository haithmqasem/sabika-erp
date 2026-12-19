import { getI18n } from "@/i18n/server";
import { requirePage } from "@/server/auth";
import { IMPORT_ALLOWED, importableEntities } from "@/server/services/imports";
import { ImportClient } from "./ImportClient";

export const dynamic = "force-dynamic";

export default async function ImportPage() {
  const actor = await requirePage("import.run");
  const { t } = await getI18n();
  const entities = importableEntities(actor);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="page-title">{t.importUi.title}</h1>
        <p className="text-sm text-stone-500">{t.importUi.intro}</p>
      </div>
      {entities.length === 0 ? (
        <div className="card text-stone-500">{t.importUi.noAccess}</div>
      ) : (
        <ImportClient entities={entities} allowed={IMPORT_ALLOWED} />
      )}
    </div>
  );
}
