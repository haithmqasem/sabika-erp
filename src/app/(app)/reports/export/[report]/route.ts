import { getI18n } from "@/i18n/server";
import { getCurrentActor } from "@/server/auth";
import { AppError } from "@/server/errors";
import { toXlsx, xlsxResponse } from "@/server/excel";
import { REPORT_EXPORTS } from "@/server/reportExport";

export const dynamic = "force-dynamic";

/** تصدير أي تقرير إلى إكسل بنفس فلاتر الصفحة */
export async function GET(req: Request, { params }: { params: Promise<{ report: string }> }) {
  const actor = await getCurrentActor();
  if (!actor) return new Response("Unauthorized", { status: 401 });
  const { report } = await params;
  const build = REPORT_EXPORTS[report];
  if (!build) return new Response("Not found", { status: 404 });
  const { t, locale } = await getI18n();
  const q = Object.fromEntries(new URL(req.url).searchParams.entries());
  try {
    const sheet = await build(actor, q, t, locale);
    const date = new Date().toISOString().slice(0, 10);
    return xlsxResponse(await toXlsx(sheet.title, sheet.header, sheet.rows, locale === "ar"), `${report}-${date}`);
  } catch (e) {
    if (e instanceof AppError) return new Response(t.errors[e.code], { status: e.status });
    throw e;
  }
}
