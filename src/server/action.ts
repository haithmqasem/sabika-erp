import "server-only";
import { getCurrentActor, type Actor } from "./auth";
import { AppError, type ActionResult } from "./errors";

/** غلاف موحّد لكل Server Action: يجلب المستخدم ويحوّل الأخطاء المتوقعة إلى نتيجة تعرضها الواجهة */
export async function runAction<T>(fn: (actor: Actor) => Promise<T>): Promise<ActionResult<T>> {
  const actor = await getCurrentActor();
  if (!actor) return { ok: false, error: "forbidden" };
  try {
    return { ok: true, data: await fn(actor) };
  } catch (e) {
    if (e instanceof AppError) return { ok: false, error: e.code, vars: e.vars };
    throw e;
  }
}
