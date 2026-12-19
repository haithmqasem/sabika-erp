import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { round2 } from "@/lib/pricing";
import { audit } from "../audit";
import { assertCan, assertCanAny, type Actor } from "../auth";
import { AppError, notFound } from "../errors";
import { parseInput } from "../validate";

const n = (d: { toString(): string } | null | undefined) => (d ? Number(d.toString()) : 0);
const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((s) => s || null);

export const CustomerInput = z.object({
  name: z.string().trim().min(1, "nameRequired").max(120),
  phone: optText(20),
  vatNumber: optText(20),
  idNumber: optText(20),
  email: z
    .union([z.literal(""), z.email()])
    .optional()
    .transform((s) => s || null),
  address: optText(300),
  creditLimit: z.coerce.number().min(0).default(0),
  notes: optText(1000),
  active: z.boolean().default(true),
});
export type CustomerInputT = z.input<typeof CustomerInput>;

/** أرصدة الذمم المدينة لكل عميل من دفتر الأستاذ (موجب = عليه لنا) */
async function receivables(customerIds?: string[]) {
  const rows = await db.journalLine.groupBy({
    by: ["customerId"],
    where: { customerId: customerIds ? { in: customerIds } : { not: null }, account: { systemKey: "RECEIVABLES" } },
    _sum: { debit: true, credit: true },
  });
  return new Map(rows.map((r) => [r.customerId!, round2(n(r._sum.debit) - n(r._sum.credit))]));
}

export const CustomerFilters = z.object({
  q: z.string().trim().max(100).optional(),
  activeOnly: z.coerce.boolean().optional(),
});

export async function listCustomers(actor: Actor, filters: z.input<typeof CustomerFilters> = {}) {
  assertCan(actor, "customers.view");
  const f = parseInput(CustomerFilters, filters);
  const customers = await db.customer.findMany({
    where: {
      ...(f.activeOnly && { active: true }),
      ...(f.q && {
        OR: [
          { name: { contains: f.q, mode: "insensitive" as const } },
          { phone: { contains: f.q } },
          { idNumber: { contains: f.q } },
          ...(/^\d+$/.test(f.q) ? [{ code: Number(f.q) }] : []),
        ],
      }),
    },
    orderBy: { createdAt: "desc" },
    take: 500,
  });
  const ids = customers.map((c) => c.id);
  const [totals, scrap, balances] = await Promise.all([
    db.salesInvoice.groupBy({
      by: ["customerId"],
      where: { status: "ACTIVE", customerId: { in: ids } },
      _count: true,
      _sum: { total: true },
    }),
    db.scrapPurchase.groupBy({
      by: ["customerId"],
      where: { status: "ACTIVE", customerId: { in: ids } },
      _sum: { total: true },
    }),
    receivables(ids),
  ]);
  const sold = new Map(scrap.map((x) => [x.customerId, n(x._sum.total)]));
  const t = new Map(totals.map((x) => [x.customerId, x]));
  return customers.map((c) => ({
    ...toCustomerDTO(c, balances.get(c.id) ?? 0),
    invoiceCount: t.get(c.id)?._count ?? 0,
    totalSpent: n(t.get(c.id)?._sum.total),
    /** ما دفعناه للعميل مقابل ذهب كسر باعه لنا */
    scrapSold: sold.get(c.id) ?? 0,
  }));
}

function toCustomerDTO(c: Prisma.CustomerGetPayload<object>, balance: number) {
  return {
    id: c.id,
    code: c.code,
    name: c.name,
    phone: c.phone,
    vatNumber: c.vatNumber,
    idNumber: c.idNumber,
    email: c.email,
    address: c.address,
    creditLimit: n(c.creditLimit),
    notes: c.notes,
    active: c.active,
    createdAt: c.createdAt,
    balance,
  };
}
export type CustomerDTO = ReturnType<typeof toCustomerDTO>;

export async function getCustomer(actor: Actor, id: string) {
  assertCan(actor, "customers.view");
  const c = await db.customer.findUnique({ where: { id } });
  if (!c) throw notFound();
  return toCustomerDTO(c, (await receivables([id])).get(id) ?? 0);
}

function uniquePhone<T>(fn: () => Promise<T>) {
  return fn().catch((e) => {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      throw new AppError("customerNameTaken", 409, { field: "phone" });
    throw e;
  });
}

/** داخل معاملة قائمة (يُستخدم من الاستيراد) */
export async function createCustomerTx(tx: Prisma.TransactionClient, actor: Actor, input: CustomerInputT) {
  assertCan(actor, "customers.manage");
  const data = parseInput(CustomerInput, input);
  const c = await tx.customer.create({ data });
  await audit(tx, actor, "customer.create", "Customer", c.id, { name: data.name });
  return c;
}

export async function createCustomer(actor: Actor, input: CustomerInputT) {
  const c = await uniquePhone(() => db.$transaction((tx) => createCustomerTx(tx, actor, input)));
  return getCustomer(actor, c.id);
}

export async function updateCustomer(actor: Actor, id: string, input: Partial<CustomerInputT>) {
  assertCan(actor, "customers.manage");
  const data = parseInput(CustomerInput.partial(), input);
  if (!(await db.customer.findUnique({ where: { id } }))) throw notFound();
  await uniquePhone(() =>
    db.$transaction(async (tx) => {
      await tx.customer.update({ where: { id }, data });
      await audit(tx, actor, "customer.update", "Customer", id, data);
    }),
  );
  return getCustomer(actor, id);
}

export const StatementRange = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

/** كشف حساب العميل من حساب الذمم المدينة مع رصيد أول المدة والرصيد التراكمي */
export async function customerStatement(actor: Actor, id: string, range: z.input<typeof StatementRange> = {}) {
  assertCanAny(actor, ["customers.view", "reports.customers"]);
  const f = parseInput(StatementRange, range);
  const where = { customerId: id, account: { systemKey: "RECEIVABLES" } };
  const [before, lines] = await Promise.all([
    f.from
      ? db.journalLine.aggregate({ where: { ...where, date: { lt: f.from } }, _sum: { debit: true, credit: true } })
      : null,
    db.journalLine.findMany({
      where: { ...where, date: { gte: f.from, lte: f.to } },
      include: {
        entry: { select: { id: true, number: true, source: true, sourceId: true, reference: true, description: true } },
      },
      orderBy: [{ date: "asc" }, { entry: { number: "asc" } }],
    }),
  ]);
  const opening = before ? round2(n(before._sum.debit) - n(before._sum.credit)) : 0;
  let balance = opening;
  const entries = lines.map((l) => {
    balance = round2(balance + n(l.debit) - n(l.credit));
    return {
      id: l.entry.id,
      number: l.entry.number,
      source: l.entry.source,
      sourceId: l.entry.sourceId,
      ref: l.entry.reference,
      description: l.description ?? l.entry.description,
      date: l.date,
      debit: n(l.debit),
      credit: n(l.credit),
      balance,
    };
  });
  return { opening, entries, closing: balance };
}

/** قائمة اختيار العملاء النشطين (للبيع الآجل والسندات) */
export async function customerOptions(actor: Actor) {
  assertCanAny(actor, ["customers.view", "sales.create", "vouchers.receipt", "vouchers.payment"]);
  return db.customer.findMany({
    where: { active: true },
    orderBy: { name: "asc" },
    select: { id: true, code: true, name: true, phone: true },
    take: 2000,
  });
}
