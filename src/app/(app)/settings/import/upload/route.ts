import { dictionaries } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { getCurrentActor } from "@/server/auth";
import { AppError } from "@/server/errors";
import { readFirstSheet } from "@/server/excel";
import { runImport } from "@/server/services/imports";

export const dynamic = "force-dynamic";
const MAX_BYTES = 5 * 1024 * 1024;

/** رفع ملف الاستيراد: dryRun=1 للمعاينة دون حفظ */
export async function POST(req: Request) {
  const actor = await getCurrentActor();
  if (!actor) return Response.json({ error: "forbidden" }, { status: 401 });
  const { t } = await getI18n();
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0 || file.size > MAX_BYTES) throw new AppError("importFile", 422);
    const sheet = await readFirstSheet(Buffer.from(await file.arrayBuffer())).catch(() => {
      throw new AppError("importFile", 422);
    });
    const result = await runImport(actor, String(form.get("entity") ?? ""), sheet, {
      dryRun: form.get("dryRun") === "1",
      // العناوين تُقبل بأي من اللغتين مهما كانت لغة الواجهة
      labels: [t.importUi.columns, dictionaries.ar.importUi.columns, dictionaries.en.importUi.columns],
    });
    return Response.json(result);
  } catch (e) {
    if (e instanceof AppError) return Response.json({ error: e.code, vars: e.vars }, { status: e.status });
    throw e;
  }
}
