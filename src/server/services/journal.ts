import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { round2 } from "@/lib/pricing";
import { audit } from "../audit";
import { assertCan, type Actor } from "../auth";
import { AppError, notFound } from "../errors";
import { actorBranch, post, reverseEntry } from "../ledger";
import { cursorArgs, PageQuery, paginate, parseInput } from "../validate";

type Tx = Prisma.TransactionClient;
const n = (d: { toString(): string }) => Number(d.toString());
const optId = z
  .string()
  .optional()
  .nullable()
  .transform((s) => s || null);

const JournalLineInput = z.object({
  accountId: z.string().min(1, "validation"),
  debit: z.coerce.number().min(0).default(0),
  credit: z.coerce.number().min(0).default(0),
  description: z.string().trim().max(300).optional(),
  customerId: optId,
  supplierId: optId,
  cashBoxId: optId,
  bankId: optId,
});

export const JournalInput = z.object({
  /** OPENING لأرصدة أول المدة، MANUAL لغيرها */
  kind: z.enum(["MANUAL", "OPENING"]).default("MANUAL"),
  date: z.coerce.date().optional(),
  description: z.string().trim().min(1, "validation").max(300),
  reference: z.string().trim().max(60).optional(),
  branchId: optId,
  lines: z.array(JournalLineInput).min(2, "emptyLines").max(500),
});
export type JournalInputT = z.input<typeof JournalInput>;

/**
 * الأبعاد التحليلية مرتبطة بحساباتها: العميل على الذمم المدينة، والمورد على ذمم الموردين،
 * والصندوق والبنك على حساباتهما. يُستنتج البعد من الحساب حين يكون وحيداً (حساب البنك مثلاً).
 */
async function dimensions(tx: Tx, lines: z.output<typeof JournalLineInput>[]) {
  const accounts = await tx.account.findMany({
    where: { id: { in: lines.map((l) => l.accountId) } },
    include: { bank: { select: { id: true } }, cashBoxes: { select: { id: true } } },
  });
  return lines.map((l, i) => {
    const a = accounts.find((x) => x.id === l.accountId);
    if (!a) throw new AppError("notFound", 404, { field: `lines.${i}.accountId` });
    return {
      account: { id: a.id },
      debit: round2(l.debit),
      credit: round2(l.credit),
      description: l.description,
      customerId: a.systemKey === "RECEIVABLES" ? l.customerId : null,
      supplierId: a.systemKey === "PAYABLES" || a.systemKey === "GOLD_PAYABLE" ? l.supplierId : null,
      bankId: a.bank?.id ?? null,
      // الصندوق يُقبل فقط إن كان مرتبطاً بحساب السطر نفسه
      cashBoxId: a.cashBoxes.some((c) => c.id === l.cashBoxId)
        ? l.cashBoxId
        : a.cashBoxes.length === 1
          ? a.cashBoxes[0].id
          : null,
    };
  });
}

export async function createJournalTx(tx: Tx, actor: Actor, input: JournalInputT) {
  assertCan(actor, "journal.create");
  const d = parseInput(JournalInput, input);
  const branchId = d.branchId ?? (await actorBranch(tx, actor)).id;
  const entry = await post(tx, actor, {
    source: d.kind,
    reference: d.reference || undefined,
    description: d.description,
    branchId,
    date: d.date,
    lines: await dimensions(tx, d.lines),
  });
  await audit(tx, actor, `journal.${d.kind.toLowerCase()}`, "JournalEntry", entry.id, {
    number: entry.number,
    description: d.description,
  });
  return entry;
}

export async function createJournal(actor: Actor, input: JournalInputT) {
  const e = await db.$transaction((tx) => createJournalTx(tx, actor, input));
  return getJournal(actor, e.id);
}

const include = {
  branch: { select: { id: true, name: true } },
  createdBy: { select: { id: true, name: true } },
  reversedBy: { select: { id: true, number: true } },
  reverses: { select: { id: true, number: true } },
  lines: {
    include: {
      account: { select: { id: true, code: true, name: true, nameEn: true } },
      customer: { select: { id: true, name: true } },
      supplier: { select: { id: true, name: true } },
      cashBox: { select: { id: true, name: true } },
      bank: { select: { id: true, name: true } },
    },
    orderBy: [{ debit: "desc" as const }, { id: "asc" as const }],
  },
} satisfies Prisma.JournalEntryInclude;

function toJournalDTO(e: Prisma.JournalEntryGetPayload<{ include: typeof include }>) {
  return {
    id: e.id,
    number: e.number,
    date: e.date,
    source: e.source,
    sourceId: e.sourceId,
    reference: e.reference,
    description: e.description,
    branch: e.branch,
    createdBy: e.createdBy,
    createdAt: e.createdAt,
    reversedBy: e.reversedBy,
    reverses: e.reverses,
    total: round2(e.lines.reduce((a, l) => a + n(l.debit), 0)),
    lines: e.lines.map((l) => ({
      id: l.id,
      account: l.account,
      debit: n(l.debit),
      credit: n(l.credit),
      weight: n(l.weight),
      description: l.description,
      customer: l.customer,
      supplier: l.supplier,
      cashBox: l.cashBox,
      bank: l.bank,
    })),
  };
}
export type JournalDTO = ReturnType<typeof toJournalDTO>;

export const JournalFilters = PageQuery.extend({
  source: z
    .enum([
      "MANUAL",
      "OPENING",
      "SALE",
      "SALE_RETURN",
      "SALE_CANCEL",
      "PURCHASE",
      "PURCHASE_RETURN",
      "PURCHASE_CANCEL",
      "SCRAP_PURCHASE",
      "SCRAP_CANCEL",
      "SCRAP_DISPOSAL",
      "GOLD_FIX",
      "RECEIPT",
      "PAYMENT",
      "VOUCHER_CANCEL",
      "REVERSAL",
    ])
    .optional(),
  accountId: z.string().optional(),
  branchId: z.string().optional(),
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  q: z.string().trim().max(100).optional(),
});

export async function listJournal(actor: Actor, filters: z.input<typeof JournalFilters>) {
  assertCan(actor, "journal.view");
  const f = parseInput(JournalFilters, filters);
  const asNumber = f.q && /^\d+$/.test(f.q) ? Number(f.q) : undefined;
  const rows = await db.journalEntry.findMany({
    where: {
      ...(f.source && { source: f.source }),
      ...(f.branchId && { branchId: f.branchId }),
      ...(f.accountId && { lines: { some: { accountId: f.accountId } } }),
      ...((f.from || f.to) && { date: { gte: f.from, lte: f.to } }),
      ...(f.q && {
        OR: [
          { reference: { contains: f.q, mode: "insensitive" as const } },
          { description: { contains: f.q, mode: "insensitive" as const } },
          ...(asNumber ? [{ number: asNumber }] : []),
        ],
      }),
    },
    include,
    orderBy: [{ date: "desc" }, { number: "desc" }],
    ...cursorArgs(f),
  });
  const page = paginate(rows, f.limit);
  return { data: page.data.map(toJournalDTO), nextCursor: page.nextCursor };
}

export async function getJournal(actor: Actor, idOrNumber: string) {
  assertCan(actor, "journal.view");
  const num = /^\d+$/.test(idOrNumber) ? Number(idOrNumber) : undefined;
  const e = await db.journalEntry.findFirst({
    where: { OR: [{ id: idOrNumber }, ...(num ? [{ number: num }] : [])] },
    include,
  });
  if (!e) throw notFound();
  return toJournalDTO(e);
}

/** القيود اليدوية والافتتاحية فقط تُعكس من هنا؛ قيود المستندات تُعكس بإلغاء مستندها */
export async function reverseJournal(actor: Actor, id: string, reason?: string) {
  assertCan(actor, "journal.reverse");
  const e = await getJournal(actor, id);
  if (e.source !== "MANUAL" && e.source !== "OPENING") throw new AppError("forbidden", 403);
  const reversal = await db.$transaction(async (tx) => {
    const r = await reverseEntry(tx, actor, e.id, {
      source: "REVERSAL",
      sourceId: e.id,
      description: reason ? `عكس قيد ${e.number}: ${reason}` : `عكس قيد ${e.number}`,
    });
    await audit(tx, actor, "journal.reverse", "JournalEntry", e.id, { number: e.number, reason: reason ?? null });
    return r;
  });
  return getJournal(actor, reversal.id);
}
