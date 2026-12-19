import "server-only";
import { randomUUID } from "node:crypto";
import { en } from "@/i18n/en";
import { fill } from "@/i18n";
import { actorFromApiKey, type Actor } from "./auth";
import { AppError } from "./errors";

type Ctx<P> = { req: Request; actor: Actor; params: P; url: URL };
type Handler<P> = (ctx: Ctx<P>) => Promise<unknown>;

/** حد بسيط لعدد الطلبات لكل مفتاح (في الذاكرة؛ يكفي لخادم واحد) */
const RATE_LIMIT = Number(process.env.API_RATE_LIMIT_PER_MIN ?? 120);
const buckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(key: string) {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || b.resetAt < now) {
    buckets.set(key, { count: 1, resetAt: now + 60_000 });
    return { remaining: RATE_LIMIT - 1, resetAt: now + 60_000 };
  }
  b.count++;
  if (b.count > RATE_LIMIT) throw new AppError("rateLimited", 429);
  return { remaining: RATE_LIMIT - b.count, resetAt: b.resetAt };
}

export function errorBody(code: string, vars: Record<string, string> = {}) {
  const template = (en.errors as Record<string, string>)[code] ?? code;
  return { error: { code, message: fill(template, vars), ...(Object.keys(vars).length && { details: vars }) } };
}

/**
 * غلاف موحّد لكل مسار في الـ API: التحقق من المفتاح، حد الطلبات،
 * تحويل الأخطاء إلى JSON بصيغة ثابتة، ورقم تتبع لكل طلب.
 */
export function apiRoute<P = Record<string, string>>(handler: Handler<P>, opts: { status?: number } = {}) {
  return async (req: Request, ctx: { params: Promise<P> }) => {
    const requestId = randomUUID();
    const headers = new Headers({ "X-Request-Id": requestId, "Cache-Control": "no-store" });
    try {
      const actor = await actorFromApiKey(req.headers.get("authorization"));
      const limit = rateLimit(actor.apiKeyId!);
      headers.set("X-RateLimit-Limit", String(RATE_LIMIT));
      headers.set("X-RateLimit-Remaining", String(limit.remaining));
      const result = await handler({ req, actor, params: await ctx.params, url: new URL(req.url) });
      if (result instanceof Response) return result;
      if (result === undefined) return new Response(null, { status: 204, headers });
      return Response.json(result, { status: opts.status ?? 200, headers });
    } catch (e) {
      if (e instanceof AppError) return Response.json(errorBody(e.code, e.vars), { status: e.status, headers });
      if (e instanceof SyntaxError) return Response.json(errorBody("invalidJson"), { status: 400, headers });
      console.error(`[api ${requestId}]`, e);
      return Response.json(errorBody("internal"), { status: 500, headers });
    }
  };
}

export async function readJson(req: Request): Promise<unknown> {
  const text = await req.text();
  return text ? JSON.parse(text) : {};
}

export const query = (url: URL) => Object.fromEntries(url.searchParams.entries());
