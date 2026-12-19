/**
 * منطق محاسبي نقي (بلا قاعدة بيانات): التوازن، الأرصدة، أعمار الذمم، تجميع الشجرة، والتدفقات النقدية.
 */
import { round2 } from "./pricing";

export type AccountType = "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
export type CashFlowCategory = "OPERATING" | "INVESTING" | "FINANCING";

/** الأصول والمصروفات طبيعتها مدينة، والباقي دائن */
export const isDebitNature = (t: AccountType) => t === "ASSET" || t === "EXPENSE";

/** الرصيد بإشارة طبيعة الحساب: موجب = رصيد طبيعي */
export const natural = (t: AccountType, debit: number, credit: number) =>
  round2(isDebitNature(t) ? debit - credit : credit - debit);

/** weight: كمية ذهب مرافقة للسطر (اختيارية)، تُبقي السطر حتى لو كانت قيمته صفراً */
export type DraftLine = { debit: number; credit: number; weight?: number };

export class UnbalancedEntryError extends Error {
  constructor(
    public debit: number,
    public credit: number,
  ) {
    super(`Unbalanced entry: ${debit} != ${credit}`);
  }
}

/** يتحقق من القيد: كل سطر إما مدين أو دائن بقيمة موجبة، والمجموعان متساويان وغير صفريين (إلا قيد كمية ذهب فقط) */
export function checkBalanced(lines: DraftLine[]) {
  const clean = lines.map((l) => ({ debit: round2(l.debit), credit: round2(l.credit) }));
  if (clean.some((l) => l.debit < 0 || l.credit < 0 || (l.debit > 0 && l.credit > 0)))
    throw new RangeError("A line must be either debit or credit, and not negative");
  const debit = round2(clean.reduce((a, l) => a + l.debit, 0));
  const credit = round2(clean.reduce((a, l) => a + l.credit, 0));
  const weightOnly = debit === 0 && lines.some((l) => (l.weight ?? 0) !== 0);
  if (debit !== credit || (debit === 0 && !weightOnly)) throw new UnbalancedEntryError(debit, credit);
  return { debit, credit };
}

/** يحذف الأسطر الصفرية ويحوّل القيم السالبة للجهة المقابلة (مثلاً فرق سعر ذهب قد يكون ربحاً أو خسارة) */
export function normalizeLines<T extends DraftLine>(lines: T[]): T[] {
  return lines
    .map((l) => {
      const net = round2(l.debit - l.credit);
      return { ...l, debit: net > 0 ? net : 0, credit: net < 0 ? -net : 0 };
    })
    .filter((l) => l.debit > 0 || l.credit > 0 || (l.weight ?? 0) !== 0);
}

// ───── أعمار الذمم ─────

export const AGING_BUCKETS = ["d0_30", "d31_60", "d61_90", "d91_120", "over120"] as const;
export type AgingBucket = (typeof AGING_BUCKETS)[number];
export type Aging = Record<AgingBucket, number> & { total: number };

const DAY = 86_400_000;

/**
 * أعمار الذمم بطريقة الوارد أولاً يُسدَّد أولاً (FIFO):
 * كل سداد أو مرتجع يُخصم من أقدم مستحق، والباقي يُوزَّع على الفترات حسب عمره.
 * side = "debit" للعملاء (الفواتير مدينة)، و"credit" للموردين (الفواتير دائنة).
 */
export function agingFIFO(
  moves: { date: Date; debit: number; credit: number }[],
  asOf: Date,
  side: "debit" | "credit",
): Aging {
  const sorted = [...moves].sort((a, b) => a.date.getTime() - b.date.getTime());
  const open: { date: Date; amount: number }[] = [];
  let credit = 0; // المبالغ التي تخفض المستحق ولم تُخصم بعد
  for (const m of sorted) {
    const due = side === "debit" ? m.debit : m.credit;
    const paid = side === "debit" ? m.credit : m.debit;
    if (due > 0) open.push({ date: m.date, amount: due });
    credit += paid;
    while (credit > 0 && open.length) {
      const take = Math.min(credit, open[0].amount);
      open[0].amount = round2(open[0].amount - take);
      credit = round2(credit - take);
      if (open[0].amount <= 0) open.shift();
    }
  }
  const result: Aging = { d0_30: 0, d31_60: 0, d61_90: 0, d91_120: 0, over120: 0, total: 0 };
  for (const o of open) {
    const days = Math.floor((asOf.getTime() - o.date.getTime()) / DAY);
    const bucket: AgingBucket =
      days <= 30 ? "d0_30" : days <= 60 ? "d31_60" : days <= 90 ? "d61_90" : days <= 120 ? "d91_120" : "over120";
    result[bucket] = round2(result[bucket] + o.amount);
  }
  result.total = round2(AGING_BUCKETS.reduce((a, b) => a + result[b], 0) - credit);
  return result;
}

// ───── شجرة الحسابات ─────

export type TreeAccount = { id: string; parentId: string | null; code: string };

/** يجمع أرصدة الحسابات الفرعية إلى آبائها حتى الجذر */
export function rollup<V extends Record<string, number>>(
  accounts: TreeAccount[],
  own: Map<string, V>,
  zero: () => V,
): Map<string, V> {
  const out = new Map<string, V>(accounts.map((a) => [a.id, { ...zero(), ...own.get(a.id) }]));
  const byId = new Map(accounts.map((a) => [a.id, a]));
  for (const a of accounts) {
    const v = own.get(a.id);
    if (!v) continue;
    let p = a.parentId ? byId.get(a.parentId) : undefined;
    while (p) {
      const acc = out.get(p.id)!;
      for (const k of Object.keys(v)) (acc as Record<string, number>)[k] = round2(acc[k] + v[k]);
      p = p.parentId ? byId.get(p.parentId) : undefined;
    }
  }
  return out;
}

// ───── التدفقات النقدية (الطريقة المباشرة) ─────

/**
 * لكل قيد يمسّ النقدية: صافي التغير في النقدية يُوزَّع على فئات الحسابات المقابلة
 * (تشغيلية، استثمارية، تمويلية) بنسبة مبالغها.
 */
export function classifyCashFlow(
  entries: { cash: number; counter: { category: CashFlowCategory; amount: number }[] }[],
): Record<CashFlowCategory, number> {
  const out: Record<CashFlowCategory, number> = { OPERATING: 0, INVESTING: 0, FINANCING: 0 };
  for (const e of entries) {
    if (e.cash === 0) continue;
    const total = e.counter.reduce((a, c) => a + Math.abs(c.amount), 0);
    if (total === 0) {
      out.OPERATING = round2(out.OPERATING + e.cash);
      continue;
    }
    let assigned = 0;
    e.counter.forEach((c, i) => {
      const share =
        i === e.counter.length - 1 ? round2(e.cash - assigned) : round2((e.cash * Math.abs(c.amount)) / total);
      assigned = round2(assigned + share);
      out[c.category] = round2(out[c.category] + share);
    });
  }
  return out;
}

/**
 * مثل classifyCashFlow لكن لكل حساب مقابل: صافي النقدية في كل قيد يُوزَّع على
 * حساباته المقابلة بنسبة مبالغها، لتفصيل قائمة التدفقات حسب الحساب.
 */
export function splitCash(entries: { cash: number; counter: { key: string; amount: number }[] }[]) {
  const out = new Map<string, number>();
  const add = (k: string, v: number) => out.set(k, round2((out.get(k) ?? 0) + v));
  for (const e of entries) {
    if (e.cash === 0) continue;
    const total = e.counter.reduce((a, c) => a + Math.abs(c.amount), 0);
    if (total === 0) {
      add("", e.cash);
      continue;
    }
    let assigned = 0;
    e.counter.forEach((c, i) => {
      const share =
        i === e.counter.length - 1 ? round2(e.cash - assigned) : round2((e.cash * Math.abs(c.amount)) / total);
      assigned = round2(assigned + share);
      add(c.key, share);
    });
  }
  return out;
}
