import { apiRoute, query, readJson } from "@/server/api";
import { AppError } from "@/server/errors";
import { createInvoice, listInvoices } from "@/server/services/sales";

export const GET = apiRoute(async ({ actor, url }) => listInvoices(actor, query(url)));

/**
 * إنشاء فاتورة بيع. يُفضَّل إرسال ترويسة Idempotency-Key (قيمة فريدة لكل طلب)
 * حتى لا تتكرر الفاتورة إذا أعاد نظامك المحاولة بعد انقطاع الاتصال.
 */
export const POST = apiRoute(async ({ actor, req }) => {
  const key = req.headers.get("idempotency-key") ?? undefined;
  if (key && (key.length < 8 || key.length > 100)) throw new AppError("validation", 422, { field: "Idempotency-Key" });
  const { invoice, replayed } = await createInvoice(actor, (await readJson(req)) as never, { idempotencyKey: key });
  return Response.json(
    { data: invoice },
    { status: replayed ? 200 : 201, headers: { ...(replayed && { "Idempotent-Replayed": "true" }) } },
  );
});
