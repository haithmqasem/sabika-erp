import { getI18n } from "@/i18n/server";
import { getCurrentActor } from "@/server/auth";
import { AppError } from "@/server/errors";
import { toXlsx, xlsxResponse } from "@/server/excel";
import { importTemplate } from "@/server/services/imports";

export const dynamic = "force-dynamic";

/** قالب إكسل فارغ بعناوين الأعمدة لنوع الاستيراد */
export async function GET(_req: Request, { params }: { params: Promise<{ entity: string }> }) {
  const actor = await getCurrentActor();
  if (!actor) return new Response("Unauthorized", { status: 401 });
  const { entity } = await params;
  const { t, locale } = await getI18n();
  try {
    const header = importTemplate(actor, entity, t.importUi.columns);
    const title = t.importUi.entities[entity as keyof typeof t.importUi.entities];
    return xlsxResponse(await toXlsx(title, header, [], locale === "ar"), `sabika-${entity}`);
  } catch (e) {
    if (e instanceof AppError) return new Response(t.errors[e.code], { status: e.status });
    throw e;
  }
}
