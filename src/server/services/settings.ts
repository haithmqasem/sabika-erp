import { Prisma } from "@prisma/client";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "../audit";
import { assertCan, assertCanAny, type Actor } from "../auth";
import { AppError, notFound } from "../errors";
import { parseInput } from "../validate";
import { createAccountTx } from "./accounts";

type Tx = Prisma.TransactionClient;

const code = z
  .string()
  .trim()
  .min(1, "validation")
  .max(20)
  .transform((s) => s.toUpperCase());
const optText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((s) => s || null);
const optId = z
  .string()
  .optional()
  .nullable()
  .transform((s) => s || null);

function uniqueCode<T>(fn: () => Promise<T>) {
  return fn().catch((e) => {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      throw new AppError("codeTaken", 409, { field: "code" });
    throw e;
  });
}

// ───── الفروع ─────

export const BranchInput = z.object({
  code,
  name: z.string().trim().min(1, "nameRequired").max(100),
  address: optText(300),
  phone: optText(20),
  active: z.boolean().default(true),
  defaultCashBoxId: optId,
  defaultBankId: optId,
});

export async function listBranches(actor: Actor) {
  assertCanAny(actor, ["settings.view", "settings.manage", "reports.financial", "users.manage", "warehouses.manage"]);
  return db.branch.findMany({
    orderBy: [{ isMain: "desc" }, { code: "asc" }],
    include: {
      defaultCashBox: { select: { id: true, name: true } },
      defaultBank: { select: { id: true, name: true } },
      _count: { select: { warehouses: true, users: true, cashBoxes: true } },
    },
  });
}

async function checkDefaults(tx: Tx, branchId: string | null, d: z.output<typeof BranchInput>) {
  if (d.defaultCashBoxId) {
    const cb = await tx.cashBox.findUnique({ where: { id: d.defaultCashBoxId } });
    if (!cb?.active || (branchId && cb.branchId !== branchId))
      throw new AppError("moneySourceRequired", 422, { field: "defaultCashBoxId" });
  }
  if (d.defaultBankId) {
    const bank = await tx.bank.findUnique({ where: { id: d.defaultBankId } });
    if (!bank?.active || (branchId && bank.branchId && bank.branchId !== branchId))
      throw new AppError("moneySourceRequired", 422, { field: "defaultBankId" });
  }
}

export async function saveBranch(actor: Actor, id: string | null, input: z.input<typeof BranchInput>) {
  assertCan(actor, "settings.manage");
  const d = parseInput(BranchInput, input);
  return uniqueCode(() =>
    db.$transaction(async (tx) => {
      if (id) {
        const b = await tx.branch.findUnique({ where: { id } });
        if (!b) throw notFound();
        if (b.isMain && !d.active) throw new AppError("mainBranch", 409);
      }
      // صندوق فرع جديد لا يوجد بعد؛ يُحدَّد الافتراضي بعد إنشاء الصندوق
      await checkDefaults(tx, id, d);
      const b = id ? await tx.branch.update({ where: { id }, data: d }) : await tx.branch.create({ data: d });
      await audit(tx, actor, id ? "branch.update" : "branch.create", "Branch", b.id, d);
      return b;
    }),
  );
}

// ───── الصناديق ─────

export const CashBoxInput = z.object({
  code,
  name: z.string().trim().min(1, "nameRequired").max(100),
  branchId: z.string().min(1, "validation"),
  /** الحساب الرئيسي في الدليل الذي يُرحَّل إليه الصندوق (الصندوق بُعد تحليلي عليه) */
  accountId: z.string().min(1, "validation"),
  active: z.boolean().default(true),
});

export async function listCashBoxes(actor: Actor) {
  assertCanAny(actor, ["settings.view", "settings.manage", "vouchers.receipt", "vouchers.payment", "suppliers.pay"]);
  return db.cashBox.findMany({
    orderBy: { code: "asc" },
    include: {
      branch: { select: { id: true, name: true } },
      account: { select: { id: true, code: true, name: true, nameEn: true } },
    },
  });
}

/** حساب الصندوق أو البنك: أصل نشط يُرحَّل إليه */
async function assertMoneyAccount(tx: Tx, accountId: string) {
  const a = await tx.account.findUnique({ where: { id: accountId } });
  if (!a) throw new AppError("notFound", 404, { field: "accountId" });
  if (a.isGroup || !a.active) throw new AppError("accountNotPostable", 422, { code: a.code, field: "accountId" });
  if (a.type !== "ASSET") throw new AppError("accountTypeMismatch", 422, { field: "accountId" });
  return a;
}

export async function saveCashBox(actor: Actor, id: string | null, input: z.input<typeof CashBoxInput>) {
  assertCan(actor, "settings.manage");
  const d = parseInput(CashBoxInput, input);
  return uniqueCode(() =>
    db.$transaction(async (tx) => {
      await assertMoneyAccount(tx, d.accountId);
      if (!(await tx.branch.findUnique({ where: { id: d.branchId } })))
        throw new AppError("notFound", 404, { field: "branchId" });
      const cb = id ? await tx.cashBox.update({ where: { id }, data: d }) : await tx.cashBox.create({ data: d });
      await audit(tx, actor, id ? "cashbox.update" : "cashbox.create", "CashBox", cb.id, d);
      return cb;
    }),
  );
}

// ───── البنوك ─────

export const BankInput = z.object({
  code,
  name: z.string().trim().min(1, "nameRequired").max(100),
  accountNumber: optText(40),
  iban: optText(34),
  branchId: optId,
  /** الحساب الرئيسي الذي يُنشأ تحته حساب فرعي للبنك (الافتراضي: النقدية لدى البنوك) */
  parentAccountId: optId,
  /** أو ربط البنك بحساب فرعي موجود */
  accountId: optId,
  active: z.boolean().default(true),
});

export async function listBanks(actor: Actor) {
  assertCanAny(actor, ["settings.view", "settings.manage", "vouchers.receipt", "vouchers.payment", "suppliers.pay"]);
  return db.bank.findMany({
    orderBy: { code: "asc" },
    include: {
      branch: { select: { id: true, name: true } },
      account: {
        select: { id: true, code: true, name: true, nameEn: true, parent: { select: { code: true, name: true } } },
      },
    },
  });
}

/**
 * لكل بنك حساب فرعي خاص به في الدليل تحت حساب رئيسي (مثل 1102 النقدية لدى البنوك)،
 * فيظهر رصيد كل بنك مستقلاً في ميزان المراجعة.
 */
export async function saveBank(actor: Actor, id: string | null, input: z.input<typeof BankInput>) {
  assertCan(actor, "settings.manage");
  const d = parseInput(BankInput, input);
  const { parentAccountId, accountId, ...data } = d;
  return uniqueCode(() =>
    db.$transaction(async (tx) => {
      const existing = id ? await tx.bank.findUnique({ where: { id } }) : null;
      if (id && !existing) throw notFound();
      let linked = accountId ?? existing?.accountId ?? null;
      if (!linked) {
        const parent = parentAccountId
          ? await tx.account.findUnique({ where: { id: parentAccountId } })
          : await tx.account.findUnique({ where: { systemKey: "BANK_GROUP" } });
        if (!parent) throw new AppError("notFound", 404, { field: "parentAccountId" });
        if (parent.type !== "ASSET") throw new AppError("accountTypeMismatch", 422, { field: "parentAccountId" });
        linked = (await createAccountTx(tx, actor, { parentId: parent.id, name: d.name, nameEn: d.name })).id;
      }
      await assertMoneyAccount(tx, linked);
      const other = await tx.bank.findUnique({ where: { accountId: linked } });
      if (other && other.id !== id) throw new AppError("accountInUse", 409, { field: "accountId" });
      const bank = existing
        ? await tx.bank.update({ where: { id: existing.id }, data: { ...data, accountId: linked } })
        : await tx.bank.create({ data: { ...data, accountId: linked } });
      await audit(tx, actor, id ? "bank.update" : "bank.create", "Bank", bank.id, { ...data, accountId: linked });
      return bank;
    }),
  );
}

/** خيارات الفروع للنماذج (المستخدمون، المستودعات) */
export async function branchOptions() {
  return db.branch.findMany({
    where: { active: true },
    orderBy: [{ isMain: "desc" }, { code: "asc" }],
    select: { id: true, code: true, name: true },
  });
}
