import "server-only";
import type { JournalSource, PaymentMethod, Prisma } from "@prisma/client";
import { checkBalanced, normalizeLines, UnbalancedEntryError } from "@/lib/accounting";
import type { MoneySide, PostLine } from "@/lib/postings";
import { db } from "@/lib/db";
import type { Actor } from "./auth";
import { AppError } from "./errors";

type Tx = Prisma.TransactionClient;

export type { PostLine };

export type PostInput = {
  source: JournalSource;
  sourceId?: string;
  reference?: string;
  description: string;
  branchId?: string | null;
  date?: Date;
  lines: PostLine[];
};

async function resolveAccounts(tx: Tx, lines: PostLine[]) {
  const keys = [...new Set(lines.flatMap((l) => (typeof l.account === "string" ? [l.account] : [])))];
  const ids = [...new Set(lines.flatMap((l) => (typeof l.account === "string" ? [] : [l.account.id])))];
  const accounts = await tx.account.findMany({ where: { OR: [{ systemKey: { in: keys } }, { id: { in: ids } }] } });
  return (l: PostLine) => {
    const a = accounts.find((x) => (typeof l.account === "string" ? x.systemKey === l.account : x.id === l.account.id));
    if (!a) throw new AppError("notFound", 404, { field: typeof l.account === "string" ? l.account : l.account.id });
    if (a.isGroup || !a.active) throw new AppError("accountNotPostable", 422, { code: a.code });
    return a;
  };
}

/** يُنشئ قيداً متوازناً داخل معاملة المستند نفسه، فلا يوجد مستند بلا قيد ولا قيد بلا مستند */
export async function post(tx: Tx, actor: Actor, input: PostInput) {
  const lines = normalizeLines(input.lines.map((l) => ({ ...l, debit: l.debit ?? 0, credit: l.credit ?? 0 })));
  try {
    checkBalanced(lines);
  } catch (e) {
    if (e instanceof UnbalancedEntryError)
      throw new AppError("unbalancedEntry", 422, { debit: String(e.debit), credit: String(e.credit) });
    throw new AppError("validation", 422);
  }
  const accountOf = await resolveAccounts(tx, lines);
  const date = input.date ?? new Date();
  return tx.journalEntry.create({
    data: {
      date,
      source: input.source,
      sourceId: input.sourceId,
      reference: input.reference,
      description: input.description,
      branchId: input.branchId ?? null,
      createdById: actor.userId,
      lines: {
        createMany: {
          data: lines.map((l) => ({
            accountId: accountOf(l).id,
            debit: l.debit,
            credit: l.credit,
            weight: l.weight ?? 0,
            description: l.description,
            date,
            branchId: input.branchId ?? null,
            cashBoxId: l.cashBoxId ?? null,
            bankId: l.bankId ?? null,
            customerId: l.customerId ?? null,
            supplierId: l.supplierId ?? null,
          })),
        },
      },
    },
  });
}

/** قيد عكسي مطابق للأصل بالمدين والدائن مقلوبين، ويُربط بالأصل حتى لا يُعكس مرتين */
export async function reverseEntry(
  tx: Tx,
  actor: Actor,
  entryId: string,
  opts: { source: JournalSource; description: string; reference?: string; sourceId?: string },
) {
  const original = await tx.journalEntry.findUnique({ where: { id: entryId }, include: { lines: true } });
  if (!original) throw new AppError("notFound", 404);
  if (original.reversedById) throw new AppError("entryReversed", 409);
  const reversal = await tx.journalEntry.create({
    data: {
      source: opts.source,
      sourceId: opts.sourceId ?? original.sourceId,
      reference: opts.reference ?? original.reference,
      description: opts.description,
      branchId: original.branchId,
      createdById: actor.userId,
      lines: {
        createMany: {
          data: original.lines.map((l) => ({
            accountId: l.accountId,
            debit: l.credit,
            credit: l.debit,
            weight: l.weight.negated(),
            description: l.description,
            date: new Date(),
            branchId: l.branchId,
            cashBoxId: l.cashBoxId,
            bankId: l.bankId,
            customerId: l.customerId,
            supplierId: l.supplierId,
          })),
        },
      },
    },
  });
  // التحديث المشروط يمنع عكس القيد مرتين في طلبين متزامنين
  const marked = await tx.journalEntry.updateMany({
    where: { id: original.id, reversedById: null },
    data: { reversedById: reversal.id },
  });
  if (marked.count !== 1) throw new AppError("entryReversed", 409);
  return reversal;
}

/** يعكس كل القيود السارية لمستند (مثلاً عند إلغاء فاتورة) */
export async function reverseSource(
  tx: Tx,
  actor: Actor,
  sources: JournalSource[],
  sourceId: string,
  opts: { source: JournalSource; description: string },
) {
  const entries = await tx.journalEntry.findMany({
    where: { source: { in: sources }, sourceId, reversedById: null, reverses: null },
  });
  for (const e of entries) await reverseEntry(tx, actor, e.id, opts);
}

// ───── الفرع والصندوق والبنك ─────

const branchInclude = { defaultCashBox: true, defaultBank: true } as const;

/** فرع المستخدم، أو الفرع الرئيسي إن لم يُحدَّد له فرع */
export async function actorBranch(tx: Tx, actor: Actor) {
  const user = await tx.user.findUnique({ where: { id: actor.userId }, select: { branchId: true } });
  const branch = user?.branchId
    ? await tx.branch.findUnique({ where: { id: user.branchId }, include: branchInclude })
    : await tx.branch.findFirst({ where: { isMain: true }, include: branchInclude });
  if (!branch) throw new AppError("noBranch", 409);
  return branch;
}
export type BranchWithDefaults = Awaited<ReturnType<typeof actorBranch>>;

export async function branchById(tx: Tx, id: string | null | undefined, actor: Actor) {
  if (!id) return actorBranch(tx, actor);
  const b = await tx.branch.findUnique({ where: { id }, include: branchInclude });
  if (!b) throw new AppError("noBranch", 409);
  return b;
}

/**
 * الحساب الذي تدخله النقدية حسب طريقة الدفع:
 * النقد → صندوق الفرع، والشبكة والتحويل → بنك الفرع.
 */
export function moneyLine(branch: BranchWithDefaults, method: Exclude<PaymentMethod, "CREDIT">): MoneySide {
  if (method === "CASH") {
    if (!branch.defaultCashBox) throw new AppError("noDefaultCashBox", 409, { branch: branch.name });
    return { account: { id: branch.defaultCashBox.accountId }, cashBoxId: branch.defaultCashBox.id };
  }
  if (!branch.defaultBank) throw new AppError("noDefaultBank", 409, { branch: branch.name });
  return { account: { id: branch.defaultBank.accountId }, bankId: branch.defaultBank.id };
}

/** رصيد حساب أو بُعد تحليلي (عميل/مورد/صندوق/بنك) بصيغة مدين − دائن */
export async function netBalance(where: Prisma.JournalLineWhereInput, tx: Tx = db) {
  const agg = await tx.journalLine.aggregate({ where, _sum: { debit: true, credit: true } });
  return Number(agg._sum.debit ?? 0) - Number(agg._sum.credit ?? 0);
}

export async function mainBranchId(tx: Tx = db) {
  const b = await tx.branch.findFirst({ where: { isMain: true }, select: { id: true } });
  if (!b) throw new AppError("noBranch", 409);
  return b.id;
}

/** رصيد الذهب المستحق لمورد: الجرامات وقيمتها الدفترية (دائن − مدين) */
export async function goldPosition(tx: Tx, supplierId: string) {
  const agg = await tx.journalLine.aggregate({
    where: { supplierId, account: { systemKey: "GOLD_PAYABLE" } },
    _sum: { debit: true, credit: true, weight: true },
  });
  return {
    grams: -Number(agg._sum.weight ?? 0),
    value: Number(agg._sum.credit ?? 0) - Number(agg._sum.debit ?? 0),
  };
}

/**
 * مصدر النقدية لسند أو مستند: صندوق أو بنك محدد، وإلا الافتراضي لفرع المستخدم حسب طريقة الدفع.
 * يُرجع الفرع الذي يُنسب إليه القيد.
 */
export async function resolveMoney(
  tx: Tx,
  actor: Actor,
  p: { cashBoxId?: string | null; bankId?: string | null; method?: Exclude<PaymentMethod, "CREDIT"> },
): Promise<{ branchId: string; money: MoneySide }> {
  if (p.cashBoxId) {
    const cb = await tx.cashBox.findUnique({ where: { id: p.cashBoxId } });
    if (!cb?.active) throw new AppError("moneySourceRequired", 422, { field: "cashBoxId" });
    return { branchId: cb.branchId, money: { account: { id: cb.accountId }, cashBoxId: cb.id } };
  }
  if (p.bankId) {
    const bank = await tx.bank.findUnique({ where: { id: p.bankId } });
    if (!bank?.active) throw new AppError("moneySourceRequired", 422, { field: "bankId" });
    const branchId = bank.branchId ?? (await actorBranch(tx, actor)).id;
    return { branchId, money: { account: { id: bank.accountId }, bankId: bank.id } };
  }
  if (!p.method) throw new AppError("moneySourceRequired", 422, { field: "cashBoxId" });
  const branch = await actorBranch(tx, actor);
  return { branchId: branch.id, money: moneyLine(branch, p.method) };
}
