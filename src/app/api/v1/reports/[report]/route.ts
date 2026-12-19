import { apiRoute, query } from "@/server/api";
import { notFound } from "@/server/errors";
import { API_REPORTS } from "@/server/services/reports";

/** كل التقارير المالية بنفس فلاتر الشاشات (from, to, branchId, asOf, accountId, nonZero) */
export const GET = apiRoute<{ report: string }>(async ({ actor, params, req }) => {
  const report = API_REPORTS[params.report];
  if (!report) throw notFound();
  return { data: await report(actor, query(new URL(req.url))) };
});
