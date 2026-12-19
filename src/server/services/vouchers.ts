import type { Prisma, VoucherType } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { can, type Permission } from "@/lib/permissions";
import { flip, type PostLine } from "@/lib/postings";
import { round2 } from "@/lib/pricing";
import { PAYMENT_METHODS } from "@/lib/sales";
import { audit } from "../audit";
import { assertCan, assertCanAny, type Actor } from "../auth";
import { AppError, notFound } from "../errors";
import { post, resolveMoney, reverseSource } from "../ledger";
import { cursorArgs, PageQuery, paginate, parseInput } from "../validate";

type Tx = Prisma.TransactionClient;
const n = (d: { toString(): string }) => Number(d.toString());

export const voucherNo = (type: VoucherType, num: number) =>
  `${type === "RECEIPT" ? "RV" : "PV"}-${String(num).padStart(6, "0")}`;

const PERM = { RECEIPT: "vouchers.receipt", PAYMENT: "vouchers.payment" } as const;

const optId = z.string().min(1).optional().nullable();

export const VoucherInput = z
  .object({
    type: z.enum(["RECEIPT", "PAYMENT"]),
    date: z.coerce.date().optional(),
    amount: z.coerce.number().positive("amountPositive"),
    /** صندوق أو بنك محدد؛ وإلا يُستخدم افتراضي الفرع حسب method */
    cashBoxId: optId,
    bankId: optId,
    method: z.enum(PAYMENT_METHODS).optional(),
    /** الطرف: عميل أو مورد أو حساب من الدليل (مصروف، إيراد، رأس مال...) */
    customerId: optId,
    supplierId: optId,
    accountId: optId,
    partyName: z.string().trim().max(120).optional(),
    description: z.string().trim().min(1, "validation").max(300),
    reference: z.string().trim().max(60).optional(),
  })
  .refine((v) => [v.customerId, v.supplierId, v.accountId].filter(Boolean).length === 1, {
    message: "partyRequired",
    path: ["accountId"],
  })
  .refine((v) => !(v.cashBoxId && v.bankId), { message: "moneySourceRequired", path: ["cashBoxId"] });
export type VoucherInputT = z.input<typeof VoucherInput>;

const include = {
  branch: { select: { id: true, name: true } },
  cashBox: { select: { id: true, name: true } },
  bank: { select: { id: true, name: true } },
  customer: { select: { id: true, name: true } },
  supplier: { select: { id: true, name: true } },
  account: { select: { id: true, code: true, name: true, nameEn: true } },
  createdBy: { select: { id: true, name: true } },
  cancelledBy: { select: { id: true, name: true } },
} satisfies Prisma.VoucherInclude;

function toVoucherDTO(v: Prisma.VoucherGetPayload<{ include: typeof include }>) {
  return {
    id: v.id,
    type: v.type,
    number: v.number,
    voucherNo: voucherNo(v.type, v.number),
    date: v.date,
    amount: n(v.amount),
    status: v.status,
    branch: v.branch,
    cashBox: v.cashBox,
    bank: v.bank,
    customer: v.customer,
    supplier: v.supplier,
    account: v.account,
    partyName: v.partyName ?? v.customer?.name ?? v.supplier?.name ?? v.account?.name ?? null,
    description: v.description,
    reference: v.reference,
    createdAt: v.createdAt,
    createdBy: v.createdBy,
    cancelledAt: v.cancelledAt,
    cancelledBy: v.cancelledBy,
    cancelReason: v.cancelReason,
  };
}
export type VoucherDTO = ReturnType<typeof toVoucherDTO>;

/** الطرف المقابل للنقدية: ذمة العميل، ذمة المورد، أو حساب مختار */
async function partyLine(tx: Tx, v: z.output<typeof VoucherInput>): Promise<PostLine> {
  if (v.customerId) {
    if (!(await tx.customer.findUnique({ where: { id: v.customerId } })))
      throw new AppError("notFound", 404, { field: "customerId" });
    return { account: "RECEIVABLES", customerId: v.customerId };
  }
  if (v.supplierId) {
    if (!(await tx.supplier.findUnique({ where: { id: v.supplierId } })))
      throw new AppError("supplierRequired", 422, { field: "supplierId" });
    return { account: "PAYABLES", supplierId: v.supplierId };
  }
  return { account: { id: v.accountId! } };
}

/** رقم متسلسل لكل نوع سند؛ القفل يمنع رقمين متطابقين في طلبين متزامنين */
async function nextNumber(tx: Tx, type: VoucherType) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`voucher:${type}`}))`;
  const last = await tx.voucher.aggregate({ where: { type }, _max: { number: true } });
  return (last._max.number ?? 0) + 1;
}

/** ينشئ السند وقيده داخل معاملة قائمة (يُستخدم أيضاً من سداد الموردين والاستيراد) */
export async function createVoucherTx(
  tx: Tx,
  actor: Actor,
  input: VoucherInputT,
  opts: { permission?: Permission } = {},
) {
  const v = parseInput(VoucherInput, input);
  assertCan(actor, opts.permission ?? PERM[v.type]);
  const amount = round2(v.amount);
  const { branchId, money } = await resolveMoney(tx, actor, v);
  const party = await partyLine(tx, v);
  const number = await nextNumber(tx, v.type);
  const created = await tx.voucher.create({
    data: {
      type: v.type,
      number,
      date: v.date ?? new Date(),
      amount,
      branchId,
      cashBoxId: money.cashBoxId ?? null,
      bankId: money.bankId ?? null,
      customerId: v.customerId ?? null,
      supplierId: v.supplierId ?? null,
      accountId: v.accountId ?? null,
      partyName: v.partyName || null,
      description: v.description,
      reference: v.reference || null,
      createdById: actor.userId,
    },
  });
  // القبض: النقدية مدينة والطرف دائن، والصرف عكسه
  const lines: PostLine[] = [
    { ...money, debit: amount },
    { ...party, credit: amount },
  ];
  await post(tx, actor, {
    source: v.type,
    sourceId: created.id,
    reference: voucherNo(v.type, number),
    description: v.description,
    branchId,
    date: created.date,
    lines: v.type === "RECEIPT" ? lines : flip(lines),
  });
  await audit(tx, actor, `voucher.${v.type.toLowerCase()}`, "Voucher", created.id, {
    voucher: voucherNo(v.type, number),
    amount,
  });
  return created;
}

export async function createVoucher(actor: Actor, input: VoucherInputT) {
  const created = await db.$transaction((tx) => createVoucherTx(tx, actor, input));
  return getVoucher(actor, created.id);
}

export const VoucherFilters = PageQuery.extend({
  type: z.enum(["RECEIPT", "PAYMENT"]).optional(),
  status: z.enum(["ACTIVE", "CANCELLED"]).optional(),
  customerId: z.string().optional(),
  supplierId: z.string().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
});

export async function listVouchers(actor: Actor, filters: z.input<typeof VoucherFilters>) {
  assertCan(actor, "vouchers.view");
  const f = parseInput(VoucherFilters, filters);
  const rows = await db.voucher.findMany({
    where: {
      ...(f.type && { type: f.type }),
      ...(f.status && { status: f.status }),
      ...(f.customerId && { customerId: f.customerId }),
      ...(f.supplierId && { supplierId: f.supplierId }),
      ...((f.from || f.to) && { date: { gte: f.from, lte: f.to } }),
    },
    include,
    orderBy: [{ date: "desc" }, { id: "desc" }],
    ...cursorArgs(f),
  });
  const page = paginate(rows, f.limit);
  return { data: page.data.map(toVoucherDTO), nextCursor: page.nextCursor };
}

export async function getVoucher(actor: Actor, id: string) {
  assertCanAny(actor, ["vouchers.view", "vouchers.receipt", "vouchers.payment"]);
  const v = await db.voucher.findUnique({ where: { id }, include });
  if (!v) throw notFound();
  if (!can(actor, "vouchers.view") && v.createdById !== actor.userId) throw notFound();
  return toVoucherDTO(v);
}

export async function cancelVoucher(actor: Actor, id: string, reason?: string) {
  assertCan(actor, "vouchers.cancel");
  const v = await getVoucher(actor, id);
  await db.$transaction(async (tx) => {
    const updated = await tx.voucher.updateMany({
      where: { id, status: "ACTIVE" },
      data: { status: "CANCELLED", cancelledAt: new Date(), cancelledById: actor.userId, cancelReason: reason || null },
    });
    if (updated.count !== 1) throw new AppError("documentCancelled", 409);
    await reverseSource(tx, actor, ["RECEIPT", "PAYMENT"], id, {
      source: "VOUCHER_CANCEL",
      description: `إلغاء ${v.voucherNo}`,
    });
    await audit(tx, actor, "voucher.cancel", "Voucher", id, { voucher: v.voucherNo, reason: reason ?? null });
  });
  return getVoucher(actor, id);
}
