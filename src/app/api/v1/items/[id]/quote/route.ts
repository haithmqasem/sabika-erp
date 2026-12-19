import { apiRoute } from "@/server/api";
import { quoteItem } from "@/server/services/sales";

/** سعر البيع الحالي لقطعة بالباركود (مع الضريبة)، قبل إنشاء الفاتورة */
export const GET = apiRoute<{ id: string }>(async ({ actor, params }) => ({ data: await quoteItem(actor, params.id) }));
