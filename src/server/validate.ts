import { z } from "zod";
import { ar } from "@/i18n/ar";
import { AppError, type ErrorCode } from "./errors";

const isErrorCode = (m: string): m is ErrorCode => m in ar.errors;

/** تحقق من المدخلات؛ رسالة الخطأ في المخطط تكون مفتاحاً من t.errors */
export function parseInput<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const r = schema.safeParse(input);
  if (r.success) return r.data;
  const issue = r.error.issues[0];
  const field = issue.path.join(".");
  throw new AppError(isErrorCode(issue.message) ? issue.message : "validation", 422, field ? { field } : {});
}

/** ترقيم بالمؤشر (cursor): ثابت الأداء مهما كبر الجدول، بخلاف OFFSET */
export const PageQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  cursor: z.string().optional(),
});
export type PageQuery = z.infer<typeof PageQuery>;

export function paginate<T extends { id: string }>(rows: T[], limit: number) {
  const hasMore = rows.length > limit;
  const data = hasMore ? rows.slice(0, limit) : rows;
  return { data, nextCursor: hasMore ? data[data.length - 1].id : null };
}

export const cursorArgs = (q: PageQuery) => ({
  take: q.limit + 1,
  ...(q.cursor && { cursor: { id: q.cursor }, skip: 1 }),
});

/** جسم طلبات الإلغاء والعكس عبر REST */
export const ReasonBody = z.object({ reason: z.string().trim().min(1, "validation").max(300) });
