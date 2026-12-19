import { Prisma, type PaymentMethod } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { disposalNo, paymentNo, purchaseNo, round3, supplierBalance } from "@/lib/purchases";
import { round2 } from "@/lib/pricing";
import { PAYMENT_METHODS } from "@/lib/sales";
import { audit } from "../audit";
import { assertCan, assertCanAny, type Actor } from "../auth";
import { AppError, notFound } from "../errors";
import { parseInput } from "../validate";

const n = (d: { toString(): string } | null | undefined) => (d ? Number(d.toString()) : 0);
const optText = (max: number) => z.string().trim().max(max).optional();

export const SupplierInput = z.object({
  name: z.string().trim().min(1, "nameRequired").max(120),
  phone: optText(20),
  vatNumber: optText(20),
  crNumber: optText(20),
  address: optText(300),
  notes: optText(1000),
  active: z.boolean().default(true),
});

/** الأرصدة لكل مورد بحساب واحد لكل جدول، بدل استعلام لكل مورد */
async function balances(supplierIds: string[]) {
  const [purchases, payments] = await Promise.all([
    db.purchaseInvoice.groupBy({
      by: ["supplierId"],
      where: { supplierId: { in: supplierIds }, status: "ACTIVE" },
      _sum: { cashDue: true, goldDue: true },
      _count: true,
    }),
    db.supplierPayment.groupBy({
      by: ["supplierId"],
      where: { supplierId: { in: supplierIds } },
      _sum: { amount: true, goldWeight: true },
    }),
  ]);
  return new Map(
    supplierIds.map((id) => {
      const p = purchases.find((x) => x.supplierId === id);
      const pay = payments.find((x) => x.supplierId === id);
      const b = supplierBalance(
        [{ status: "ACTIVE", cashDue: n(p?._sum.cashDue), goldDue: n(p?._sum.goldDue) }],
        [{ amount: n(pay?._sum.amount), goldWeight: n(pay?._sum.goldWeight) }],
      );
      return [id, { ...b, purchases: p?._count ?? 0 }];
    }),
  );
}

type SupplierRow = Prisma.SupplierGetPayload<object>;
const toSupplierDTO = (s: SupplierRow, b: { cash: number; gold: number; purchases: number }) => ({
  id: s.id,
  name: s.name,
  phone: s.phone,
  vatNumber: s.vatNumber,
  crNumber: s.crNumber,
  address: s.address,
  notes: s.notes,
  active: s.active,
  createdAt: s.createdAt,
  balance: { cash: b.cash, gold: b.gold },
  purchaseCount: b.purchases,
});
export type SupplierDTO = ReturnType<typeof toSupplierDTO>;

export async function listSuppliers(actor: Actor, opts: { activeOnly?: boolean } = {}) {
  assertCan(actor, "suppliers.view");
  const rows = await db.supplier.findMany({
    where: opts.activeOnly ? { active: true } : {},
    orderBy: { name: "asc" },
  });
  const b = await balances(rows.map((r) => r.id));
  return rows.map((r) => toSupplierDTO(r, b.get(r.id)!));
}

export async function getSupplier(actor: Actor, id: string) {
  assertCan(actor, "suppliers.view");
  const s = await db.supplier.findUnique({ where: { id } });
  if (!s) throw notFound();
  return toSupplierDTO(s, (await balances([id])).get(id)!);
}

/** كشف حساب المورد: الفواتير السارية والسدادات مرتبة زمنياً مع الرصيد التراكمي */
export async function supplierStatement(actor: Actor, id: string) {
  assertCan(actor, "suppliers.view");
  const [purchases, payments] = await Promise.all([
    db.purchaseInvoice.findMany({ where: { supplierId: id, status: "ACTIVE" }, orderBy: { createdAt: "asc" } }),
    db.supplierPayment.findMany({
      where: { supplierId: id },
      orderBy: { createdAt: "asc" },
      include: { disposal: true, createdBy: { select: { name: true } } },
    }),
  ]);
  const entries = [
    ...purchases.map((p) => ({
      kind: "purchase" as const,
      id: p.id,
      ref: purchaseNo(p.number),
      date: p.createdAt,
      cash: n(p.cashDue),
      gold: n(p.goldDue),
    })),
    ...payments.map((p) => ({
      kind: p.disposal ? ("disposal" as const) : ("payment" as const),
      id: p.id,
      ref: p.disposal ? disposalNo(p.disposal.number) : paymentNo(p.number),
      date: p.createdAt,
      cash: -n(p.amount),
      gold: -n(p.goldWeight),
    })),
  ].sort((a, b) => a.date.getTime() - b.date.getTime());
  let cash = 0;
  let gold = 0;
  return entries.map((e) => {
    cash = round2(cash + e.cash);
    gold = round3(gold + e.gold);
    return { ...e, balance: { cash, gold } };
  });
}

function uniqueName<T>(fn: () => Promise<T>) {
  return fn().catch((e) => {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      throw new AppError("supplierNameTaken", 409);
    throw e;
  });
}

export async function createSupplier(actor: Actor, input: z.input<typeof SupplierInput>) {
  assertCan(actor, "suppliers.manage");
  const data = parseInput(SupplierInput, input);
  const s = await uniqueName(() =>
    db.$transaction(async (tx) => {
      const created = await tx.supplier.create({ data });
      await audit(tx, actor, "supplier.create", "Supplier", created.id, { name: data.name });
      return created;
    }),
  );
  return getSupplier(actor, s.id);
}

export async function updateSupplier(actor: Actor, id: string, input: z.input<typeof SupplierInput>) {
  assertCan(actor, "suppliers.manage");
  const data = parseInput(SupplierInput.partial(), input);
  if (!(await db.supplier.findUnique({ where: { id } }))) throw notFound();
  await uniqueName(() =>
    db.$transaction(async (tx) => {
      await tx.supplier.update({ where: { id }, data });
      await audit(tx, actor, "supplier.update", "Supplier", id, data);
    }),
  );
  return getSupplier(actor, id);
}

export const PaymentInput = z
  .object({
    amount: z.coerce.number().min(0).default(0),
    goldWeight: z.coerce.number().min(0).default(0),
    method: z.enum(PAYMENT_METHODS as [PaymentMethod, ...PaymentMethod[]]).optional(),
    note: optText(300),
  })
  .refine((p) => p.amount > 0 || p.goldWeight > 0, { message: "paymentEmpty", path: ["amount"] });

/** سداد للمورد نقداً و/أو بذهب صافٍ (سبائك مثلاً). الكسر يُسلَّم من شاشة تصريف الكسر */
export async function paySupplier(actor: Actor, supplierId: string, input: z.input<typeof PaymentInput>) {
  assertCan(actor, "suppliers.pay");
  const p = parseInput(PaymentInput, input);
  if (!(await db.supplier.findUnique({ where: { id: supplierId } }))) throw notFound();
  const payment = await db.$transaction(async (tx) => {
    const created = await tx.supplierPayment.create({
      data: {
        supplierId,
        amount: round2(p.amount),
        goldWeight: round3(p.goldWeight),
        method: p.amount > 0 ? (p.method ?? "CASH") : null,
        note: p.note || null,
        createdById: actor.userId,
      },
    });
    await audit(tx, actor, "supplier.pay", "Supplier", supplierId, {
      payment: paymentNo(created.number),
      amount: p.amount,
      goldWeight: p.goldWeight,
    });
    return created;
  });
  return { id: payment.id, paymentNo: paymentNo(payment.number), supplier: await getSupplier(actor, supplierId) };
}

/** قائمة اختيار الموردين النشطين (الاسم فقط) لمن يُدخل فواتير الشراء أو يصرّف الكسر */
export async function supplierOptions(actor: Actor) {
  assertCanAny(actor, ["suppliers.view", "purchases.create", "scrap.dispose"]);
  return db.supplier.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } });
}
