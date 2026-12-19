import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { goldBookValue, goldFixEntry } from "@/lib/postings";
import { paymentNo, round3 } from "@/lib/purchases";
import { round2 } from "@/lib/pricing";
import { PAYMENT_METHODS } from "@/lib/sales";
import { audit } from "../audit";
import { assertCan, assertCanAny, type Actor } from "../auth";
import { AppError, notFound } from "../errors";
import { goldPosition, post } from "../ledger";
import { parseInput } from "../validate";
import { createVoucherTx, voucherNo } from "./vouchers";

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

/**
 * أرصدة الموردين من دفتر الأستاذ: النقدي من حساب ذمم الموردين،
 * والذهبي (جرامات صافية) من حساب الذهب المستحق للموردين.
 */
async function balances(supplierIds: string[]) {
  const [lines, purchases] = await Promise.all([
    db.journalLine.groupBy({
      by: ["supplierId", "accountId"],
      where: { supplierId: { in: supplierIds }, account: { systemKey: { in: ["PAYABLES", "GOLD_PAYABLE"] } } },
      _sum: { debit: true, credit: true, weight: true },
    }),
    db.purchaseInvoice.groupBy({
      by: ["supplierId"],
      where: { supplierId: { in: supplierIds }, status: "ACTIVE" },
      _count: true,
    }),
  ]);
  const goldAccount = await db.account.findUniqueOrThrow({ where: { systemKey: "GOLD_PAYABLE" } });
  return new Map(
    supplierIds.map((id) => {
      const mine = lines.filter((l) => l.supplierId === id);
      const cash = mine
        .filter((l) => l.accountId !== goldAccount.id)
        .reduce((a, l) => a + n(l._sum.credit) - n(l._sum.debit), 0);
      const gold = mine.filter((l) => l.accountId === goldAccount.id);
      return [
        id,
        {
          cash: round2(cash),
          gold: round3(-gold.reduce((a, l) => a + n(l._sum.weight), 0)),
          goldValue: round2(gold.reduce((a, l) => a + n(l._sum.credit) - n(l._sum.debit), 0)),
          purchases: purchases.find((x) => x.supplierId === id)?._count ?? 0,
        },
      ];
    }),
  );
}

type SupplierRow = Prisma.SupplierGetPayload<object>;
const toSupplierDTO = (s: SupplierRow, b: { cash: number; gold: number; goldValue: number; purchases: number }) => ({
  id: s.id,
  code: s.code,
  name: s.name,
  phone: s.phone,
  vatNumber: s.vatNumber,
  crNumber: s.crNumber,
  address: s.address,
  notes: s.notes,
  active: s.active,
  createdAt: s.createdAt,
  balance: { cash: b.cash, gold: b.gold, goldValue: b.goldValue },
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

export const StatementRange = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

/**
 * كشف حساب المورد من دفتر الأستاذ: كل قيد يمس ذمته النقدية أو الذهبية،
 * مع رصيد أول المدة والرصيد التراكمي (موجب = مستحق له).
 */
export async function supplierStatement(actor: Actor, id: string, range: z.input<typeof StatementRange> = {}) {
  assertCan(actor, "suppliers.view");
  const f = parseInput(StatementRange, range);
  const accounts = await db.account.findMany({ where: { systemKey: { in: ["PAYABLES", "GOLD_PAYABLE"] } } });
  const goldId = accounts.find((a) => a.systemKey === "GOLD_PAYABLE")!.id;
  const where = { supplierId: id, accountId: { in: accounts.map((a) => a.id) } };
  const [before, lines] = await Promise.all([
    f.from
      ? db.journalLine.groupBy({
          by: ["accountId"],
          where: { ...where, date: { lt: f.from } },
          _sum: { debit: true, credit: true, weight: true },
        })
      : [],
    db.journalLine.findMany({
      where: { ...where, date: { gte: f.from, lte: f.to } },
      include: {
        entry: { select: { id: true, number: true, source: true, sourceId: true, reference: true, description: true } },
      },
      orderBy: [{ date: "asc" }, { entry: { number: "asc" } }],
    }),
  ]);
  const sumOf = (gold: boolean, k: "debit" | "credit" | "weight") =>
    before.filter((b) => (b.accountId === goldId) === gold).reduce((a, b) => a + n(b._sum[k]), 0);
  const opening = {
    cash: round2(sumOf(false, "credit") - sumOf(false, "debit")),
    gold: round3(-sumOf(true, "weight")),
  };
  // سطرا القيد الواحد (نقدي وذهبي) يظهران في صف واحد
  const rows = new Map<string, { date: Date; entry: (typeof lines)[number]["entry"]; cash: number; gold: number }>();
  for (const l of lines) {
    const row = rows.get(l.entryId) ?? { date: l.date, entry: l.entry, cash: 0, gold: 0 };
    if (l.accountId === goldId) row.gold = round3(row.gold - n(l.weight));
    else row.cash = round2(row.cash + n(l.credit) - n(l.debit));
    rows.set(l.entryId, row);
  }
  let { cash, gold } = opening;
  const entries = [...rows.values()].map((r) => {
    cash = round2(cash + r.cash);
    gold = round3(gold + r.gold);
    return {
      id: r.entry.id,
      number: r.entry.number,
      source: r.entry.source,
      sourceId: r.entry.sourceId,
      ref: r.entry.reference,
      description: r.entry.description,
      date: r.date,
      cash: r.cash,
      gold: r.gold,
      balance: { cash, gold },
    };
  });
  return { opening, entries, closing: { cash, gold } };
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

export const PaymentInput = z.object({
  amount: z.coerce.number().positive("amountPositive"),
  method: z.enum(PAYMENT_METHODS).default("CASH"),
  cashBoxId: z.string().min(1).optional(),
  bankId: z.string().min(1).optional(),
  note: optText(300),
});

/** سداد نقدي للمورد: يصدر سند صرف على ذمته من الصندوق أو البنك */
export async function paySupplier(actor: Actor, supplierId: string, input: z.input<typeof PaymentInput>) {
  assertCan(actor, "suppliers.pay");
  const p = parseInput(PaymentInput, input);
  const supplier = await db.supplier.findUnique({ where: { id: supplierId } });
  if (!supplier) throw notFound();
  const voucher = await db.$transaction((tx) =>
    createVoucherTx(
      tx,
      actor,
      {
        type: "PAYMENT",
        amount: p.amount,
        method: p.method,
        cashBoxId: p.cashBoxId,
        bankId: p.bankId,
        supplierId,
        description: p.note || `سداد للمورد ${supplier.name}`,
      },
      { permission: "suppliers.pay" },
    ),
  );
  return {
    id: voucher.id,
    voucherNo: voucherNo(voucher.type, voucher.number),
    supplier: await getSupplier(actor, supplierId),
  };
}

export const FixGoldInput = z.object({
  /** جرامات الذهب الصافي المراد تثبيتها */
  grams: z.coerce.number().positive("weightPositive"),
  /** سعر الجرام الصافي المتفق عليه */
  rate: z.coerce.number().positive("amountPositive"),
  note: optText(300),
});

/**
 * تثبيت الذهب: يتحول وزن مستحق للمورد إلى مبلغ نقدي بسعر متفق عليه.
 * يُسقط الوزن من الذهب المستحق بقيمته الدفترية ويُضاف المبلغ لذمته النقدية، والفرق فروقات ذهب.
 */
export async function fixGold(actor: Actor, supplierId: string, input: z.input<typeof FixGoldInput>) {
  assertCan(actor, "suppliers.pay");
  const p = parseInput(FixGoldInput, input);
  const supplier = await db.supplier.findUnique({ where: { id: supplierId } });
  if (!supplier) throw notFound();
  const grams = round3(p.grams);
  const fixedAmount = round2(grams * p.rate);
  const payment = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`gold:${supplierId}`}))`;
    const pos = await goldPosition(tx, supplierId);
    if (grams > round3(pos.grams))
      throw new AppError("goldExceedsBalance", 422, { available: String(round3(pos.grams)) });
    const bookValue = goldBookValue({ grams, balanceGrams: pos.grams, balanceValue: pos.value, fallback: fixedAmount });
    const created = await tx.supplierPayment.create({
      data: {
        kind: "FIX",
        supplierId,
        rate: p.rate,
        amount: fixedAmount,
        goldWeight: grams,
        note: p.note || null,
        createdById: actor.userId,
      },
    });
    await post(tx, actor, {
      source: "GOLD_FIX",
      sourceId: created.id,
      reference: paymentNo(created.number),
      description: `تثبيت ${grams} جم بسعر ${p.rate} - ${supplier.name}`,
      lines: goldFixEntry({ supplierId, grams, bookValue, fixedAmount }),
    });
    await audit(tx, actor, "supplier.fix_gold", "Supplier", supplierId, {
      payment: paymentNo(created.number),
      grams,
      rate: p.rate,
      amount: fixedAmount,
      bookValue,
    });
    return created;
  });
  return { id: payment.id, paymentNo: paymentNo(payment.number), supplier: await getSupplier(actor, supplierId) };
}

/** قائمة اختيار الموردين النشطين (الاسم فقط) لمن يُدخل فواتير الشراء أو يصرّف الكسر */
export async function supplierOptions(actor: Actor) {
  assertCanAny(actor, ["suppliers.view", "purchases.create", "scrap.dispose", "vouchers.receipt", "vouchers.payment"]);
  return db.supplier.findMany({ where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true } });
}
