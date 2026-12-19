import { buildOpenApi } from "@/server/openapi";

export const dynamic = "force-dynamic";

/** مواصفات OpenAPI 3.1: يمكن استيرادها في Postman أو توليد عميل منها بأي لغة */
export function GET(req: Request) {
  const origin = process.env.PUBLIC_URL ?? new URL(req.url).origin;
  return Response.json(buildOpenApi(origin));
}
