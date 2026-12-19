/**
 * قواعد الترحيل الآلي: كل مستند يُترجم إلى أسطر قيد متوازنة.
 * دوال نقية بلا قاعدة بيانات حتى تُختبر وحدها؛ التنفيذ في src/server/ledger.ts.
 * القيم السالبة مسموحة هنا، وتُقلب إلى الجانب الآخر عند الترحيل (normalizeLines).
 */
import { round2 } from "./pricing";

/** مفاتيح حسابات النظام كما زُرعت في دليل الحسابات */
export type SystemAccount =
  | "CASH_MAIN"
  | "RECEIVABLES"
  | "INVENTORY"
  | "SCRAP_INVENTORY"
  | "REFINERY"
  | "VAT_INPUT"
  | "PAYABLES"
  | "GOLD_PAYABLE"
  | "VAT_OUTPUT"
  | "CAPITAL"
  | "RETAINED"
  | "OPENING"
  | "SALES"
  | "SALES_RETURNS"
  | "SALES_DISCOUNT"
  | "GOLD_DIFF"
  | "COGS";

export type PostLine = {
  /** مفتاح حساب نظام أو معرّف حساب */
  account: SystemAccount | { id: string };
  debit?: number;
  credit?: number;
  /** جرامات ذهب صافٍ: موجبة مع المدين وسالبة مع الدائن */
  weight?: number;
  description?: string;
  cashBoxId?: string | null;
  bankId?: string | null;
  customerId?: string | null;
  supplierId?: string | null;
};

/** الطرف الذي تدخل إليه النقدية أو تخرج منه: صندوق أو بنك أو ذمة عميل */
export type MoneySide = Omit<PostLine, "debit" | "credit">;

/** يعكس الأسطر (للمرتجعات): المدين يصبح دائناً والعكس */
export const flip = (lines: PostLine[]): PostLine[] =>
  lines.map((l) => ({ ...l, debit: l.credit ?? 0, credit: l.debit ?? 0, weight: -(l.weight ?? 0) }));

export function saleEntry(p: {
  money: MoneySide;
  subtotal: number;
  discount: number;
  vat: number;
  total: number;
  cost: number;
  customerId?: string | null;
}): PostLine[] {
  return [
    { ...p.money, debit: p.total },
    { account: "SALES", credit: p.subtotal },
    { account: "SALES_DISCOUNT", debit: p.discount },
    { account: "VAT_OUTPUT", credit: p.vat },
    { account: "COGS", debit: p.cost },
    { account: "INVENTORY", credit: p.cost },
  ];
}

export function saleReturnEntry(p: {
  money: MoneySide;
  taxable: number;
  vat: number;
  total: number;
  cost: number;
}): PostLine[] {
  return [
    { account: "SALES_RETURNS", debit: p.taxable },
    { account: "VAT_OUTPUT", debit: p.vat },
    { ...p.money, credit: p.total },
    { account: "INVENTORY", debit: p.cost },
    { account: "COGS", credit: p.cost },
  ];
}

/**
 * فاتورة شراء: المخزون بالقيمة قبل الضريبة، والمستحق للمورد يُقسم إلى
 * نقدي (ذمم الموردين) وذهبي (ذهب مستحق للموردين بقيمته يوم الشراء).
 */
export function purchaseEntry(p: {
  supplierId: string;
  subtotal: number;
  vat: number;
  cashDue: number;
  goldValue: number;
  /** الذهب الصافي المستحق للمورد بالجرام */
  goldDue: number;
}): PostLine[] {
  return [
    { account: "INVENTORY", debit: p.subtotal },
    { account: "VAT_INPUT", debit: p.vat },
    { account: "PAYABLES", credit: p.cashDue, supplierId: p.supplierId },
    { account: "GOLD_PAYABLE", credit: p.goldValue, weight: -p.goldDue, supplierId: p.supplierId },
  ];
}

export function scrapPurchaseEntry(p: { money: MoneySide; total: number }): PostLine[] {
  return [
    { account: "SCRAP_INVENTORY", debit: p.total },
    { ...p.money, credit: p.total },
  ];
}

/**
 * تصريف الكسر: للمورد يُسقط من الذهب المستحق له بقيمته الدفترية،
 * والفرق بينها وبين تكلفة الكسر ربح أو خسارة فروقات ذهب. للصهر يُنقل إلى حساب المصفاة بالتكلفة.
 */
export function scrapDisposalEntry(p: {
  cost: number;
  supplierId?: string | null;
  bookValue?: number;
  pureWeight?: number;
}): PostLine[] {
  if (!p.supplierId) {
    return [
      { account: "REFINERY", debit: p.cost },
      { account: "SCRAP_INVENTORY", credit: p.cost },
    ];
  }
  const book = p.bookValue ?? p.cost;
  return [
    { account: "GOLD_PAYABLE", debit: book, weight: p.pureWeight ?? 0, supplierId: p.supplierId },
    { account: "SCRAP_INVENTORY", credit: p.cost },
    { account: "GOLD_DIFF", credit: round2(book - p.cost) },
  ];
}

/** تثبيت الذهب: تحويل الوزن المستحق للمورد إلى مبلغ نقدي بسعر متفق عليه */
export function goldFixEntry(p: {
  supplierId: string;
  grams: number;
  bookValue: number;
  fixedAmount: number;
}): PostLine[] {
  return [
    { account: "GOLD_PAYABLE", debit: p.bookValue, weight: p.grams, supplierId: p.supplierId },
    { account: "PAYABLES", credit: p.fixedAmount, supplierId: p.supplierId },
    { account: "GOLD_DIFF", credit: round2(p.bookValue - p.fixedAmount) },
  ];
}

/**
 * القيمة الدفترية لجرامات من الذهب المستحق للمورد:
 * بمتوسط قيمة الجرام في رصيده، وإن لم يكن له رصيد ذهبي فبالقيمة البديلة.
 */
export function goldBookValue(p: { grams: number; balanceGrams: number; balanceValue: number; fallback: number }) {
  if (p.balanceGrams <= 0 || p.balanceValue <= 0) return round2(p.fallback);
  if (p.grams >= p.balanceGrams) return round2(p.balanceValue);
  return round2((p.balanceValue * p.grams) / p.balanceGrams);
}

/** متوسط تكلفة وزن يُسحب من رصيد كسر (وزن وقيمة) */
export function averageCost(p: { weight: number; stockWeight: number; stockValue: number }) {
  if (p.stockWeight <= 0 || p.stockValue <= 0) return 0;
  if (p.weight >= p.stockWeight) return round2(p.stockValue);
  return round2((p.stockValue * p.weight) / p.stockWeight);
}
