import type { Dict } from "@/i18n";

export type ErrorCode = keyof Dict["errors"];

/** خطأ متوقَّع يُعرض للمستخدم. الكود مفتاح في قاموس الأخطاء t.errors */
export class AppError extends Error {
  constructor(
    public code: ErrorCode,
    public status = 400,
    public vars: Record<string, string> = {},
  ) {
    super(code);
  }
}

export const forbidden = () => new AppError("forbidden", 403);
export const notFound = () => new AppError("notFound", 404);

export type ActionResult<T = undefined> =
  { ok: true; data: T } | { ok: false; error: ErrorCode; vars?: Record<string, string> };
