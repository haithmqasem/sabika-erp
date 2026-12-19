import type { Account, Prisma } from "@prisma/client";
import { z } from "zod";
import { isDebitNature, rollup } from "@/lib/accounting";
import { db } from "@/lib/db";
import { audit } from "../audit";
import { assertCan, assertCanAny, type Actor } from "../auth";
import { AppError, notFound } from "../errors";
import { parseInput } from "../validate";

type Tx = Prisma.TransactionClient;

/** من يحتاج قائمة الحسابات: المحاسب، ومن يضبط الصناديق، ومن يُدخل قيوداً أو سندات */
const READERS = [
  "accounts.view",
  "settings.manage",
  "journal.create",
  "vouchers.receipt",
  "vouchers.payment",
  "reports.financial",
] as const;

export function toAccountDTO(a: Account) {
  return {
    id: a.id,
    code: a.code,
    name: a.name,
    nameEn: a.nameEn,
    type: a.type,
    parentId: a.parentId,
    level: a.level,
    isGroup: a.isGroup,
    systemKey: a.systemKey,
    cashFlow: a.cashFlow,
    active: a.active,
  };
}
export type AccountDTO = ReturnType<typeof toAccountDTO>;

export async function listAccounts(actor: Actor) {
  assertCanAny(actor, [...READERS]);
  const rows = await db.account.findMany({ orderBy: { code: "asc" } });
  return rows.map(toAccountDTO);
}

/** الحسابات التي يُرحَّل إليها (غير تجميعية ونشطة) */
export async function postableAccounts(actor: Actor) {
  return (await listAccounts(actor)).filter((a) => !a.isGroup && a.active);
}

/**
 * الرمز التالي تحت حساب أب: الجذر (رقم واحد) يُضاف له رقم، وما دونه رقمان.
 * مثال: 1 → 11، 11 → 1101، 1101 → 110101.
 */
export async function nextChildCode(tx: Tx, parent: { id: string; code: string }) {
  const width = parent.code.length === 1 ? 1 : 2;
  const children = await tx.account.findMany({ where: { parentId: parent.id }, select: { code: true } });
  const used = children
    .filter((c) => c.code.startsWith(parent.code) && c.code.length === parent.code.length + width)
    .map((c) => Number(c.code.slice(parent.code.length)));
  const next = (used.length ? Math.max(...used) : 0) + 1;
  if (String(next).length > width) throw new AppError("codeTaken", 409, { field: "code" });
  return parent.code + String(next).padStart(width, "0");
}

export const AccountInput = z.object({
  parentId: z.string().min(1, "validation"),
  code: z
    .string()
    .trim()
    .regex(/^\d{1,12}$/, "validation")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  name: z.string().trim().min(1, "nameRequired").max(120),
  nameEn: z.string().trim().max(120).optional(),
  isGroup: z.boolean().default(false),
  cashFlow: z.enum(["OPERATING", "INVESTING", "FINANCING"]).optional(),
});

/** ينشئ حساباً داخل معاملة قائمة (يُستخدم أيضاً لحساب البنك والاستيراد) */
export async function createAccountTx(tx: Tx, actor: Actor, input: z.input<typeof AccountInput>) {
  assertCanAny(actor, ["accounts.manage", "settings.manage"]);
  const d = parseInput(AccountInput, input);
  const parent = await tx.account.findUnique({ where: { id: d.parentId } });
  if (!parent) throw new AppError("notFound", 404, { field: "parentId" });
  if (!parent.isGroup) throw new AppError("parentNotGroup", 422, { field: "parentId" });
  const code = d.code ?? (await nextChildCode(tx, parent));
  if (!code.startsWith(parent.code) || code === parent.code) throw new AppError("validation", 422, { field: "code" });
  if (await tx.account.findUnique({ where: { code } })) throw new AppError("codeTaken", 409, { field: "code" });
  const a = await tx.account.create({
    data: {
      code,
      name: d.name,
      nameEn: d.nameEn || null,
      type: parent.type,
      parentId: parent.id,
      level: parent.level + 1,
      isGroup: d.isGroup,
      cashFlow: d.cashFlow ?? parent.cashFlow,
    },
  });
  await audit(tx, actor, "account.create", "Account", a.id, { code, name: d.name });
  return a;
}

export async function createAccount(actor: Actor, input: z.input<typeof AccountInput>) {
  assertCan(actor, "accounts.manage");
  return toAccountDTO(await db.$transaction((tx) => createAccountTx(tx, actor, input)));
}

export const AccountUpdate = z.object({
  name: z.string().trim().min(1, "nameRequired").max(120).optional(),
  nameEn: z.string().trim().max(120).optional(),
  isGroup: z.boolean().optional(),
  cashFlow: z.enum(["OPERATING", "INVESTING", "FINANCING"]).optional(),
  active: z.boolean().optional(),
});

/** حسابات النظام والجذور لا تُوقف ولا يتغير نوعها؛ والتحويل بين تجميعي وفرعي مشروط */
function checkShapeChange(
  a: Account & { _count: { children: number; journalLines: number; cashBoxes: number }; bank: unknown },
  d: z.output<typeof AccountUpdate>,
) {
  const toggles = d.isGroup !== undefined && d.isGroup !== a.isGroup;
  if ((a.systemKey || a.parentId === null) && (toggles || d.active === false)) throw new AppError("systemAccount", 409);
  if (toggles && a.isGroup && a._count.children > 0) throw new AppError("accountHasChildren", 409);
  if (toggles && !a.isGroup && (a._count.journalLines > 0 || a._count.cashBoxes > 0 || a.bank))
    throw new AppError("accountHasEntries", 409);
}

export async function updateAccount(actor: Actor, id: string, input: z.input<typeof AccountUpdate>) {
  assertCan(actor, "accounts.manage");
  const d = parseInput(AccountUpdate, input);
  const updated = await db.$transaction(async (tx) => {
    const a = await tx.account.findUnique({
      where: { id },
      include: { _count: { select: { children: true, journalLines: true, cashBoxes: true } }, bank: true },
    });
    if (!a) throw notFound();
    checkShapeChange(a, d);
    const row = await tx.account.update({
      where: { id },
      data: { ...d, ...(d.nameEn !== undefined && { nameEn: d.nameEn || null }) },
    });
    await audit(tx, actor, "account.update", "Account", id, d);
    return row;
  });
  return toAccountDTO(updated);
}

/** رصيد كل حساب بطبيعته، مجمّعاً من الفروع إلى الآباء */
export async function accountBalances(actor: Actor) {
  assertCan(actor, "accounts.view");
  const [accounts, sums] = await Promise.all([
    db.account.findMany({ select: { id: true, parentId: true, code: true, type: true } }),
    db.journalLine.groupBy({ by: ["accountId"], _sum: { debit: true, credit: true } }),
  ]);
  const own = new Map(
    sums.map((s) => {
      const a = accounts.find((x) => x.id === s.accountId)!;
      const dr = Number(s._sum.debit ?? 0) - Number(s._sum.credit ?? 0);
      return [s.accountId, { v: isDebitNature(a.type) ? dr : -dr }];
    }),
  );
  const all = rollup(accounts, own, () => ({ v: 0 }));
  return new Map([...all].map(([id, x]) => [id, x.v]));
}
