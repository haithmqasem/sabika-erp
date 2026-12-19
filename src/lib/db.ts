import { AsyncLocalStorage } from "node:async_hooks";
import { type Prisma, PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

const base = globalForPrisma.prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = base;

/** المعاملة المحيطة الحالية (إن وُجدت) لكل طلب غير متزامن */
const ambient = new AsyncLocalStorage<Prisma.TransactionClient>();

/**
 * عميل قاعدة البيانات. داخل `withTransaction` تذهب كل الاستعلامات (ومنها `$transaction`
 * المتداخلة في الخدمات) إلى معاملة واحدة، فتصبح عمليات متعددة ذرّية: تنجح كلها أو لا شيء.
 */
export const db: PrismaClient = new Proxy(base, {
  get(target, prop, receiver) {
    const tx = ambient.getStore();
    if (!tx) return Reflect.get(target, prop, receiver);
    if (prop === "$transaction")
      return (arg: unknown) =>
        typeof arg === "function"
          ? (arg as (t: Prisma.TransactionClient) => unknown)(tx)
          : Promise.all(arg as unknown[]);
    return Reflect.get(tx, prop);
  },
});

/** يشغّل fn داخل معاملة محيطة واحدة؛ أي استثناء يلغيها كاملة */
export function withTransaction<T>(fn: (tx: Prisma.TransactionClient) => Promise<T>, opts: { timeout?: number } = {}) {
  if (ambient.getStore()) return fn(ambient.getStore()!);
  return base.$transaction((tx) => ambient.run(tx, () => fn(tx)), { timeout: opts.timeout ?? 5000, maxWait: 10_000 });
}
