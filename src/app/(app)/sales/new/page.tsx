import { getI18n } from "@/i18n/server";
import { requireSession } from "@/lib/session";
import { PosClient } from "./PosClient";

export const dynamic = "force-dynamic";

export default async function PosPage() {
  await requireSession(["SALES", "ACCOUNTANT"]);
  const { t } = await getI18n();
  return (
    <div>
      <h1 className="page-title">{t.sales.posTitle}</h1>
      <PosClient />
    </div>
  );
}
