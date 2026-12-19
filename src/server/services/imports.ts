import "server-only";
import { Prisma } from "@prisma/client";
import { db, withTransaction } from "@/lib/db";
import { checkBalanced } from "@/lib/accounting";
import { can, type Permission } from "@/lib/permissions";
import { assertCan, type Actor } from "../auth";
import { AppError, type ErrorCode } from "../errors";
import { parseInput } from "../validate";
import { AccountInput, createAccount } from "./accounts";
import { createCustomer, CustomerInput } from "./customers";
import { createItem, CreateItemInput } from "./items";
import { createJournal, JournalInput } from "./journal";
import { updatePrices, UpdatePricesInput } from "./prices";
import { BankInput, BranchInput, CashBoxInput, saveBank, saveBranch, saveCashBox } from "./settings";
import { createSupplier, SupplierInput } from "./suppliers";
import { createVoucher, VoucherInput } from "./vouchers";
import { upsertWarehouse, WarehouseInput } from "./warehouses";

export const IMPORT_MAX_ROWS = 2000;

/** صف من الملف بعد ربط الأعمدة بمفاتيحها */
export type Raw = Record<string, unknown>;
type Column = { key: string; required?: boolean };

/* ───────────── تحويل قيم الخلايا ───────────── */

const ARABIC_DIGITS = /[٠-٩]/g;
const latin = (s: string) => s.replace(ARABIC_DIGITS, (d) => String(d.charCodeAt(0) - 0x0660));

export function text(v: unknown): string | undefined {
  if (v === null || v === undefined) return undefined;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  const s = String(v).trim();
  return s === "" ? undefined : s;
}

export function num(v: unknown): number | undefined {
  if (typeof v === "number") return v;
  const s = text(v);
  if (s === undefined) return undefined;
  const parsed = Number(
    latin(s)
      .replace(/[,\s٬]/g, "")
      .replace("٫", "."),
  );
  return Number.isFinite(parsed) ? parsed : NaN;
}

export function bool(v: unknown, fallback: boolean): boolean {
  if (typeof v === "boolean") return v;
  const s = text(v)?.toLowerCase();
  if (s === undefined) return fallback;
  return ["1", "true", "yes", "y", "نعم", "صح"].includes(latin(s));
}

const upper = (v: unknown) => text(v)?.toUpperCase();
/** الأكواد قد تأتي أرقاماً من إكسل (1101) فتُعامل نصاً */
const code = (v: unknown) => (text(v) === undefined ? undefined : latin(text(v)!));

/* ───────────── مراجع بالأكواد والأسماء ───────────── */

function missing(field: string, value: string): never {
  throw new AppError("notFound", 404, { field: `${field}: ${value}` });
}

/** السجل موجود مسبقاً (أو تكرر في الملف نفسه) */
function duplicate(field: string, value: string): never {
  throw new AppError("importDuplicate", 409, { field: `${field}: ${value}` });
}

/** يحوّل كوداً أو اسماً مكتوباً في الملف إلى معرّف داخلي */
class Refs {
  async account(field: string, v: unknown) {
    const c = code(v);
    if (!c) return undefined;
    const a = await db.account.findUnique({ where: { code: c }, select: { id: true } });
    return a?.id ?? missing(field, c);
  }

  async branch(field: string, v: unknown) {
    const c = upper(v);
    if (!c) return undefined;
    const b = await db.branch.findUnique({ where: { code: c }, select: { id: true } });
    return b?.id ?? missing(field, c);
  }

  async cashBox(field: string, v: unknown) {
    const c = upper(v);
    if (!c) return undefined;
    const b = await db.cashBox.findUnique({ where: { code: c }, select: { id: true } });
    return b?.id ?? missing(field, c);
  }

  async bank(field: string, v: unknown) {
    const c = upper(v);
    if (!c) return undefined;
    const b = await db.bank.findUnique({ where: { code: c }, select: { id: true } });
    return b?.id ?? missing(field, c);
  }

  async warehouse(field: string, v: unknown) {
    const c = upper(v);
    if (!c) return undefined;
    const w = await db.warehouse.findUnique({ where: { code: c }, select: { id: true } });
    return w?.id ?? missing(field, c);
  }

  async karat(field: string, v: unknown) {
    const c = code(v);
    if (!c) return undefined;
    const k = await db.karat.findUnique({ where: { name: c }, select: { id: true } });
    return k?.id ?? missing(field, c);
  }

  async category(field: string, v: unknown) {
    const c = text(v);
    if (!c) return undefined;
    const k = await db.category.findFirst({
      where: { OR: [{ name: c }, { nameEn: { equals: c, mode: "insensitive" } }] },
      select: { id: true },
    });
    return k?.id ?? missing(field, c);
  }

  /** العميل برقمه أو باسمه */
  async customer(field: string, v: unknown) {
    const c = text(v);
    if (!c) return undefined;
    const asCode = /^\d+$/.test(latin(c)) ? Number(latin(c)) : undefined;
    const k = await db.customer.findFirst({
      where: { OR: [{ name: c }, ...(asCode ? [{ code: asCode }] : [])] },
      select: { id: true },
    });
    return k?.id ?? missing(field, c);
  }

  /** المورد برقمه أو باسمه */
  async supplier(field: string, v: unknown) {
    const c = text(v);
    if (!c) return undefined;
    const asCode = /^\d+$/.test(latin(c)) ? Number(latin(c)) : undefined;
    const k = await db.supplier.findFirst({
      where: { OR: [{ name: c }, ...(asCode ? [{ code: asCode }] : [])] },
      select: { id: true },
    });
    return k?.id ?? missing(field, c);
  }
}

/* ───────────── تعريف أنواع الاستيراد ───────────── */

type Entity = {
  permission: Permission;
  columns: Column[];
  /** عمود تُجمع به عدة صفوف في سجل واحد (قيد بعدة أسطر مثلاً)؛ "*" = الملف كله سجل واحد */
  groupBy?: string;
  /** يتحقق من الصفوف ويحوّلها إلى مدخل الخدمة دون حفظ */
  prepare(rows: Raw[], refs: Refs): Promise<unknown>;
  /** يحفظ السجل عبر الخدمة المعتادة (بنفس الصلاحيات والقيود والتدقيق) */
  commit(actor: Actor, input: unknown): Promise<unknown>;
};

const req = (key: string): Column => ({ key, required: true });
const opt = (key: string): Column => ({ key });

/** سند قبض أو صرف: الطرف عميل أو مورد أو حساب من الدليل */
function voucherEntity(type: "RECEIPT" | "PAYMENT", permission: Permission): Entity {
  return {
    permission,
    columns: [
      opt("date"),
      req("amount"),
      opt("method"),
      opt("cashBox"),
      opt("bank"),
      opt("customer"),
      opt("supplier"),
      opt("account"),
      opt("partyName"),
      req("description"),
      opt("reference"),
    ],
    async prepare([r], refs) {
      const input = {
        type,
        date: r.date || undefined,
        amount: num(r.amount),
        method: upper(r.method),
        cashBoxId: await refs.cashBox("cashBox", r.cashBox),
        bankId: await refs.bank("bank", r.bank),
        customerId: await refs.customer("customer", r.customer),
        supplierId: await refs.supplier("supplier", r.supplier),
        accountId: await refs.account("account", r.account),
        partyName: text(r.partyName),
        description: text(r.description),
        reference: text(r.reference),
      };
      parseInput(VoucherInput, input);
      if (input.reference) {
        const dup = await db.voucher.findFirst({
          where: { type, reference: input.reference, cancelledAt: null },
          select: { id: true },
        });
        if (dup) duplicate("reference", input.reference);
      }
      return input;
    },
    commit: (actor, input) => createVoucher(actor, input as Parameters<typeof createVoucher>[1]),
  };
}

export const IMPORT_ENTITIES = {
  branches: {
    permission: "settings.manage",
    columns: [req("code"), req("name"), opt("address"), opt("phone")],
    async prepare([r]) {
      return parseInput(BranchInput, {
        code: upper(r.code),
        name: text(r.name),
        address: text(r.address),
        phone: text(r.phone),
      });
    },
    commit: (actor, input) => saveBranch(actor, null, input as Parameters<typeof saveBranch>[2]),
  },
  accounts: {
    permission: "accounts.manage",
    columns: [opt("code"), req("name"), opt("nameEn"), req("parent"), opt("isGroup"), opt("cashFlow")],
    async prepare([r], refs) {
      const input = {
        parentId: await refs.account("parent", r.parent),
        code: code(r.code),
        name: text(r.name),
        nameEn: text(r.nameEn),
        isGroup: bool(r.isGroup, false),
        cashFlow: upper(r.cashFlow),
      };
      parseInput(AccountInput, input);
      return input;
    },
    commit: (actor, input) => createAccount(actor, input as Parameters<typeof createAccount>[1]),
  },
  cashBoxes: {
    permission: "settings.manage",
    columns: [req("code"), req("name"), req("branch"), req("account")],
    async prepare([r], refs) {
      return parseInput(CashBoxInput, {
        code: upper(r.code),
        name: text(r.name),
        branchId: await refs.branch("branch", r.branch),
        accountId: await refs.account("account", r.account),
      });
    },
    commit: (actor, input) => saveCashBox(actor, null, input as Parameters<typeof saveCashBox>[2]),
  },
  banks: {
    permission: "settings.manage",
    columns: [
      req("code"),
      req("name"),
      opt("accountNumber"),
      opt("iban"),
      opt("branch"),
      opt("parent"),
      opt("account"),
    ],
    async prepare([r], refs) {
      return parseInput(BankInput, {
        code: upper(r.code),
        name: text(r.name),
        accountNumber: text(r.accountNumber),
        iban: upper(r.iban),
        branchId: await refs.branch("branch", r.branch),
        parentAccountId: await refs.account("parent", r.parent),
        accountId: await refs.account("account", r.account),
      });
    },
    commit: (actor, input) => saveBank(actor, null, input as Parameters<typeof saveBank>[2]),
  },
  warehouses: {
    permission: "warehouses.manage",
    columns: [req("code"), req("name"), opt("location"), opt("branch")],
    async prepare([r], refs) {
      return parseInput(WarehouseInput, {
        code: text(r.code),
        name: text(r.name),
        location: text(r.location),
        branchId: await refs.branch("branch", r.branch),
      });
    },
    commit: (actor, input) => upsertWarehouse(actor, input as Parameters<typeof upsertWarehouse>[1]),
  },
  customers: {
    permission: "customers.manage",
    columns: [
      req("name"),
      opt("phone"),
      opt("vatNumber"),
      opt("idNumber"),
      opt("email"),
      opt("address"),
      opt("creditLimit"),
      opt("notes"),
    ],
    async prepare([r]) {
      const input = {
        name: text(r.name),
        phone: text(r.phone),
        vatNumber: text(r.vatNumber),
        idNumber: text(r.idNumber),
        email: text(r.email),
        address: text(r.address),
        creditLimit: num(r.creditLimit) ?? 0,
        notes: text(r.notes),
      };
      parseInput(CustomerInput, input);
      const dup = await db.customer.findFirst({
        where: { name: input.name, ...(input.phone ? { phone: input.phone } : {}) },
        select: { id: true },
      });
      if (dup) duplicate("name", input.name!);
      return input;
    },
    commit: (actor, input) => createCustomer(actor, input as Parameters<typeof createCustomer>[1]),
  },
  suppliers: {
    permission: "suppliers.manage",
    columns: [req("name"), opt("phone"), opt("vatNumber"), opt("crNumber"), opt("address"), opt("notes")],
    async prepare([r]) {
      const input = {
        name: text(r.name),
        phone: text(r.phone),
        vatNumber: text(r.vatNumber),
        crNumber: text(r.crNumber),
        address: text(r.address),
        notes: text(r.notes),
      };
      parseInput(SupplierInput, input);
      return input;
    },
    commit: (actor, input) => createSupplier(actor, input as Parameters<typeof createSupplier>[1]),
  },
  items: {
    permission: "items.create",
    columns: [
      opt("barcode"),
      req("name"),
      req("category"),
      req("karat"),
      req("warehouse"),
      req("grossWeight"),
      opt("stoneWeight"),
      opt("makingCharge"),
      opt("stonesValue"),
      opt("costPrice"),
      opt("notes"),
    ],
    async prepare([r], refs) {
      const input = {
        barcode: text(r.barcode),
        name: text(r.name),
        categoryId: await refs.category("category", r.category),
        karatId: await refs.karat("karat", r.karat),
        warehouseId: await refs.warehouse("warehouse", r.warehouse),
        grossWeight: num(r.grossWeight),
        stoneWeight: num(r.stoneWeight) ?? 0,
        makingCharge: num(r.makingCharge) ?? 0,
        stonesValue: num(r.stonesValue) ?? 0,
        costPrice: num(r.costPrice) ?? 0,
        notes: text(r.notes),
      };
      parseInput(CreateItemInput, input);
      return input;
    },
    commit: (actor, input) => createItem(actor, input as Parameters<typeof createItem>[1]),
  },
  prices: {
    permission: "prices.update",
    columns: [req("karat"), req("pricePerGram"), opt("buyPricePerGram")],
    groupBy: "*",
    async prepare(rows) {
      return parseInput(UpdatePricesInput, {
        prices: rows.map((r) => ({
          karat: code(r.karat),
          pricePerGram: num(r.pricePerGram),
          buyPricePerGram: num(r.buyPricePerGram),
        })),
      });
    },
    commit: (actor, input) => updatePrices(actor, input as Parameters<typeof updatePrices>[1]),
  },
  journal: {
    permission: "journal.create",
    columns: [
      req("reference"),
      opt("kind"),
      opt("date"),
      req("description"),
      req("account"),
      opt("debit"),
      opt("credit"),
      opt("customer"),
      opt("supplier"),
      opt("cashBox"),
      opt("lineDescription"),
    ],
    groupBy: "reference",
    async prepare(rows, refs) {
      const head = rows[0];
      const lines = [];
      for (const [i, r] of rows.entries()) {
        lines.push({
          accountId: (await refs.account("account", r.account)) ?? "",
          debit: num(r.debit) ?? 0,
          credit: num(r.credit) ?? 0,
          description: text(r.lineDescription),
          customerId: await refs.customer("customer", r.customer),
          supplierId: await refs.supplier("supplier", r.supplier),
          cashBoxId: await refs.cashBox("cashBox", r.cashBox),
        });
        if (Number.isNaN(lines[i].debit) || Number.isNaN(lines[i].credit))
          throw new AppError("validation", 422, { field: "debit" });
      }
      const input = {
        kind: upper(head.kind) ?? "MANUAL",
        date: head.date || undefined,
        description: text(head.description),
        reference: text(head.reference),
        lines,
      };
      const parsed = parseInput(JournalInput, input);
      const dup = await db.journalEntry.findFirst({
        where: {
          reference: input.reference,
          source: { in: ["MANUAL", "OPENING"] },
          reverses: null,
          reversedById: null,
        },
        select: { id: true },
      });
      if (dup) duplicate("reference", input.reference!);
      try {
        checkBalanced(parsed.lines);
      } catch {
        throw new AppError("unbalancedEntry", 422);
      }
      return input;
    },
    commit: (actor, input) => createJournal(actor, input as Parameters<typeof createJournal>[1]),
  },
  receipts: voucherEntity("RECEIPT", "vouchers.receipt"),
  payments: voucherEntity("PAYMENT", "vouchers.payment"),
} satisfies Record<string, Entity>;

export type ImportEntity = keyof typeof IMPORT_ENTITIES;
export const IMPORT_ENTITY_KEYS = Object.keys(IMPORT_ENTITIES) as ImportEntity[];

export function importEntity(key: string): Entity & { key: ImportEntity } {
  if (!(key in IMPORT_ENTITIES)) throw new AppError("importUnknown", 404);
  return { ...(IMPORT_ENTITIES[key as ImportEntity] as Entity), key: key as ImportEntity };
}

/** أنواع الاستيراد المتاحة للمستخدم حسب صلاحياته */
export function importableEntities(actor: Actor) {
  if (!can(actor, "import.run")) return [];
  return IMPORT_ENTITY_KEYS.filter((k) => can(actor, IMPORT_ENTITIES[k].permission)).map((k) => ({
    key: k,
    columns: IMPORT_ENTITIES[k].columns as Column[],
    groupBy: (IMPORT_ENTITIES[k] as Entity).groupBy ?? null,
  }));
}

/* ───────────── قراءة الملف وتنفيذ الاستيراد ───────────── */

/** قيم الأعمدة ذات الخيارات المحددة (تُعرض في الشاشة) */
export const IMPORT_ALLOWED: Record<string, string[]> = {
  method: ["CASH", "CARD", "TRANSFER"],
  kind: ["MANUAL", "OPENING"],
  cashFlow: ["OPERATING", "INVESTING", "FINANCING"],
  isGroup: ["1", "0"],
};

/** عنوان العمود في القالب: "الاسم (name)" مع نجمة للإلزامي */
export const headerLabel = (label: string, c: Column) => `${label}${c.required ? " *" : ""} (${c.key})`;

/** عناوين قالب نوع الاستيراد بلغة المستخدم */
export function importTemplate(actor: Actor, entityKey: string, labels: Record<string, string>) {
  assertCan(actor, "import.run");
  const entity = importEntity(entityKey);
  assertCan(actor, entity.permission);
  return entity.columns.map((c) => headerLabel(labels[c.key] ?? c.key, c));
}

/** يربط عناوين الملف بمفاتيح الأعمدة: المفتاح بين قوسين، أو المفتاح نفسه، أو الاسم المترجم */
export function mapHeaders(header: unknown[], columns: Column[], labels: Record<string, string>[]) {
  const keys = header.map((h) => {
    const s = text(h) ?? "";
    const inParens = /\(([A-Za-z]+)\)\s*$/.exec(s)?.[1];
    const plain = s.replace(/\*/g, "").trim();
    return columns.find(
      (c) =>
        c.key === inParens || c.key.toLowerCase() === plain.toLowerCase() || labels.some((l) => l[c.key] === plain),
    )?.key;
  });
  const lost = columns.find((c) => c.required && !keys.includes(c.key));
  if (lost) throw new AppError("importHeaders", 422, { column: labels[0]?.[lost.key] ?? lost.key });
  return keys;
}

export type ImportRowResult = { row: number; ok: boolean; error?: ErrorCode; vars?: Record<string, string> };
export type ImportResult = {
  entity: ImportEntity;
  dryRun: boolean;
  committed: boolean;
  total: number;
  ok: number;
  failed: number;
  rows: ImportRowResult[];
};

/** يجمع الصفوف في سجلات: صف لكل سجل، أو حسب عمود التجميع */
function groupRows(rows: { line: number; data: Raw }[], groupBy?: string) {
  if (!groupBy) return rows.map((r) => ({ line: r.line, rows: [r.data] }));
  const groups = new Map<string, { line: number; rows: Raw[] }>();
  for (const r of rows) {
    const key = groupBy === "*" ? "*" : (text(r.data[groupBy]) ?? `#${r.line}`);
    const g = groups.get(key) ?? { line: r.line, rows: [] };
    g.rows.push(r.data);
    groups.set(key, g);
  }
  return [...groups.values()];
}

function rowError(e: unknown): Pick<ImportRowResult, "error" | "vars"> {
  if (e instanceof AppError) return { error: e.code, vars: e.vars };
  if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") return { error: "importDuplicate" };
  if (e instanceof Prisma.PrismaClientKnownRequestError || e instanceof RangeError) return { error: "validation" };
  throw e;
}

/** يُرمى لإلغاء معاملة الاستيراد مع الإبقاء على نتائج الصفوف */
class Rollback extends Error {
  constructor(public results: ImportRowResult[]) {
    super("import rollback");
  }
}

/** يحوّل ورقة إكسل إلى صفوف بمفاتيح الأعمدة، متجاهلاً الصفوف الفارغة */
function sheetRows(sheet: unknown[][], columns: Column[], labels: Record<string, string>[]) {
  const [header, ...body] = sheet;
  if (!header) throw new AppError("importEmpty", 422);
  const keys = mapHeaders(header, columns, labels);
  const rows = body
    .map((cells, i) => ({
      line: i + 2,
      data: Object.fromEntries(keys.flatMap((k, j) => (k ? [[k, cells[j]]] : []))) as Raw,
    }))
    .filter((r) => Object.values(r.data).some((v) => text(v) !== undefined));
  if (rows.length === 0) throw new AppError("importEmpty", 422);
  if (rows.length > IMPORT_MAX_ROWS) throw new AppError("importTooMany", 422, { max: String(IMPORT_MAX_ROWS) });
  return rows;
}

/**
 * يستورد ورقة إكسل (صف العناوين ثم البيانات) دفعة واحدة ذرّية:
 * كل السجلات تُنفَّذ عبر خدماتها المعتادة داخل معاملة واحدة، ولكل سجل نقطة حفظ
 * (SAVEPOINT) لتسجيل خطئه ومتابعة فحص البقية. إن فشل أي سجل أو كانت معاينة (dryRun)
 * تُلغى المعاملة كاملة، فلا إدخال جزئي أبداً. المعاينة إذن تنفيذ حقيقي يُتراجع عنه،
 * فتكشف التكرار والمراجع لسجلات أُنشئت في صفوف سابقة من الملف نفسه.
 */
export async function runImport(
  actor: Actor,
  entityKey: string,
  sheet: unknown[][],
  opts: { dryRun: boolean; labels: Record<string, string>[] },
): Promise<ImportResult> {
  assertCan(actor, "import.run");
  const entity = importEntity(entityKey);
  assertCan(actor, entity.permission);
  const groups = groupRows(sheetRows(sheet, entity.columns, opts.labels), entity.groupBy);
  const refs = new Refs();

  let results: ImportRowResult[] = [];
  try {
    await withTransaction(
      async (tx) => {
        for (const group of groups) {
          await tx.$executeRawUnsafe("SAVEPOINT import_row");
          try {
            await entity.commit(actor, await entity.prepare(group.rows, refs));
            await tx.$executeRawUnsafe("RELEASE SAVEPOINT import_row");
            results.push({ row: group.line, ok: true });
          } catch (e) {
            await tx.$executeRawUnsafe("ROLLBACK TO SAVEPOINT import_row");
            results.push({ row: group.line, ok: false, ...rowError(e) });
          }
        }
        if (opts.dryRun || results.some((r) => !r.ok)) throw new Rollback(results);
      },
      { timeout: 180_000 },
    );
  } catch (e) {
    if (!(e instanceof Rollback)) throw e;
    results = e.results;
  }
  const ok = results.filter((r) => r.ok).length;
  const failed = results.length - ok;
  return {
    entity: entity.key,
    dryRun: opts.dryRun,
    // عند وجود خطأ لا يُحفظ شيء، فالمحفوظ فعلياً صفر
    committed: !opts.dryRun && failed === 0,
    total: results.length,
    ok,
    failed,
    rows: results,
  };
}
