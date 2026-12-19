"use client";

import { useActionState, useMemo, useState } from "react";
import { FormError } from "@/components/FormError";
import { useI18n } from "@/i18n/client";
import { round2 } from "@/lib/pricing";
import { postJournalAction } from "../actions";

type Opt = { id: string; label: string };
export type AccountOpt = Opt & { systemKey: string | null; cashBoxes: Opt[] };
type Line = {
  key: number;
  accountId: string;
  debit: string;
  credit: string;
  description: string;
  customerId: string;
  supplierId: string;
  cashBoxId: string;
};

const blank = (key: number): Line => ({
  key,
  accountId: "",
  debit: "",
  credit: "",
  description: "",
  customerId: "",
  supplierId: "",
  cashBoxId: "",
});

export function JournalForm({
  kind,
  accounts,
  customers,
  suppliers,
  branches,
  openingAccountId,
}: {
  kind: "MANUAL" | "OPENING";
  accounts: AccountOpt[];
  customers: Opt[];
  suppliers: Opt[];
  branches: Opt[];
  openingAccountId?: string;
}) {
  const { t } = useI18n();
  const [result, action, pending] = useActionState(postJournalAction.bind(null, kind), undefined);
  const [lines, setLines] = useState<Line[]>([blank(1), blank(2)]);
  const [autoBalance, setAutoBalance] = useState(kind === "OPENING");
  const byId = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const num = (s: string) => Number(s) || 0;
  const debit = round2(lines.reduce((a, l) => a + num(l.debit), 0));
  const credit = round2(lines.reduce((a, l) => a + num(l.credit), 0));
  const diff = round2(debit - credit);
  const set = (key: number, patch: Partial<Line>) =>
    setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const payload = [
    ...lines
      .filter((l) => l.accountId && (num(l.debit) || num(l.credit)))
      .map((l) => ({
        accountId: l.accountId,
        debit: num(l.debit),
        credit: num(l.credit),
        description: l.description || undefined,
        customerId: l.customerId || null,
        supplierId: l.supplierId || null,
        cashBoxId: l.cashBoxId || null,
      })),
    ...(autoBalance && openingAccountId && diff !== 0
      ? [{ accountId: openingAccountId, debit: diff < 0 ? -diff : 0, credit: diff > 0 ? diff : 0 }]
      : []),
  ];

  return (
    <form action={action} className="space-y-4" data-testid="journal-form">
      <input type="hidden" name="lines" value={JSON.stringify(payload)} />
      <div className="card grid gap-4 md:grid-cols-4">
        <div>
          <label className="label">{t.common.date}</label>
          <input className="input" type="date" name="date" defaultValue={new Date().toISOString().slice(0, 10)} />
        </div>
        <div className="md:col-span-2">
          <label className="label">{t.finance.description}</label>
          <input className="input" name="description" required />
        </div>
        <div>
          <label className="label">{t.finance.reference}</label>
          <input className="input" name="reference" />
        </div>
        <div>
          <label className="label">{t.finance.branch}</label>
          <select className="input" name="branchId" defaultValue="">
            <option value="">{t.common.choose}</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="card overflow-x-auto">
        <p className="mb-2 text-xs text-stone-500">{t.journalUi.dimensionHint}</p>
        <table className="table">
          <thead>
            <tr>
              <th className="w-1/3">{t.finance.account}</th>
              <th>{t.finance.debit}</th>
              <th>{t.finance.credit}</th>
              <th>{t.finance.description}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {lines.map((l) => (
              <LineRow
                key={l.key}
                line={l}
                account={byId.get(l.accountId)}
                accounts={accounts}
                customers={customers}
                suppliers={suppliers}
                onChange={(patch) => set(l.key, patch)}
                onRemove={lines.length > 2 ? () => setLines((ls) => ls.filter((x) => x.key !== l.key)) : undefined}
              />
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td>
                <button
                  type="button"
                  className="btn-ghost"
                  onClick={() => setLines((ls) => [...ls, blank(Math.max(...ls.map((x) => x.key)) + 1)])}
                >
                  {t.journalUi.addLine}
                </button>
              </td>
              <td dir="ltr">{debit.toFixed(2)}</td>
              <td dir="ltr">{credit.toFixed(2)}</td>
              <td colSpan={2} className={diff === 0 ? "text-green-700" : "text-red-700"}>
                {diff === 0 ? t.journalUi.balanced : `${t.journalUi.difference}: ${diff.toFixed(2)}`}
              </td>
            </tr>
          </tfoot>
        </table>
        {openingAccountId && (
          <label className="mt-3 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={autoBalance} onChange={(e) => setAutoBalance(e.target.checked)} />{" "}
            {t.journalUi.balanceWithOpening}
          </label>
        )}
      </div>
      <button className="btn" disabled={pending || (diff !== 0 && !(autoBalance && openingAccountId))}>
        {pending ? t.common.saving : t.journalUi.post}
      </button>
      <FormError result={result} />
    </form>
  );
}

function LineRow({
  line: l,
  account,
  accounts,
  customers,
  suppliers,
  onChange,
  onRemove,
}: {
  line: Line;
  account?: AccountOpt;
  accounts: AccountOpt[];
  customers: Opt[];
  suppliers: Opt[];
  onChange: (patch: Partial<Line>) => void;
  onRemove?: () => void;
}) {
  const { t } = useI18n();
  return (
    <tr>
      <td className="space-y-1">
        <select
          className="input"
          value={l.accountId}
          onChange={(e) => onChange({ accountId: e.target.value, customerId: "", supplierId: "", cashBoxId: "" })}
          data-testid="line-account"
        >
          <option value="">{t.reportsUi.chooseAccount}</option>
          {accounts.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
        {account?.systemKey === "RECEIVABLES" && (
          <select className="input" value={l.customerId} onChange={(e) => onChange({ customerId: e.target.value })}>
            <option value="">{t.journalUi.customer}</option>
            {customers.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        )}
        {(account?.systemKey === "PAYABLES" || account?.systemKey === "GOLD_PAYABLE") && (
          <select className="input" value={l.supplierId} onChange={(e) => onChange({ supplierId: e.target.value })}>
            <option value="">{t.journalUi.supplier}</option>
            {suppliers.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        )}
        {account && account.cashBoxes.length > 1 && (
          <select className="input" value={l.cashBoxId} onChange={(e) => onChange({ cashBoxId: e.target.value })}>
            <option value="">{t.journalUi.cashBox}</option>
            {account.cashBoxes.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        )}
      </td>
      <td>
        <input
          className="input"
          type="number"
          step="0.01"
          min="0"
          value={l.debit}
          onChange={(e) => onChange({ debit: e.target.value, credit: e.target.value ? "" : l.credit })}
          data-testid="line-debit"
        />
      </td>
      <td>
        <input
          className="input"
          type="number"
          step="0.01"
          min="0"
          value={l.credit}
          onChange={(e) => onChange({ credit: e.target.value, debit: e.target.value ? "" : l.debit })}
          data-testid="line-credit"
        />
      </td>
      <td>
        <input className="input" value={l.description} onChange={(e) => onChange({ description: e.target.value })} />
      </td>
      <td>
        {onRemove && (
          <button type="button" className="text-sm text-red-600" onClick={onRemove}>
            {t.journalUi.remove}
          </button>
        )}
      </td>
    </tr>
  );
}
