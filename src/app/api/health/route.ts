import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

/** فحص صحة النظام: يستخدمه سكربت النشر ليقرر هل ينجح التحديث أم يتراجع عنه */
export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    return Response.json({ status: "ok", version: process.env.APP_VERSION ?? "dev" });
  } catch {
    return Response.json({ status: "error", reason: "database" }, { status: 503 });
  }
}
