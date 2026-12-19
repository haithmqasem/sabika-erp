import type React from "react";
import type { Dict } from "@/i18n";

type Opt = { id: string; label: string };

/** نموذج تصفية التقارير (GET): الفترة أو التاريخ، الفرع، والحساب عند الحاجة */
export function Filters({
  t,
  values,
  period = true,
  asOf = false,
  branches,
  accounts,
  showZero = false,
  exportHref,
  children,
}: {
  t: Dict;
  values: Record<string, string | undefined>;
  period?: boolean;
  asOf?: boolean;
  branches?: Opt[];
  accounts?: Opt[];
  showZero?: boolean;
  exportHref?: string;
  children?: React.ReactNode;
}) {
  return (
    <form className="card no-print flex flex-wrap items-end gap-3">
      {accounts && (
        <div className="min-w-72 flex-1">
          <label className="label">{t.finance.account}</label>
          <select className="input" name="accountId" defaultValue={values.accountId ?? ""} required>
            <option value="" disabled>
              {t.reportsUi.chooseAccount}
            </option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        </div>
      )}
      {period && (
        <>
          <div>
            <label className="label">{t.finance.from}</label>
            <input className="input" type="date" name="from" defaultValue={values.from} />
          </div>
          <div>
            <label className="label">{t.finance.to}</label>
            <input className="input" type="date" name="to" defaultValue={values.to} />
          </div>
        </>
      )}
      {asOf && (
        <div>
          <label className="label">{t.finance.asOf}</label>
          <input className="input" type="date" name="asOf" defaultValue={values.asOf} />
        </div>
      )}
      {branches && (
        <div>
          <label className="label">{t.finance.branch}</label>
          <select className="input" name="branchId" defaultValue={values.branchId ?? ""}>
            <option value="">{t.finance.allBranches}</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.label}
              </option>
            ))}
          </select>
        </div>
      )}
      {showZero && (
        <label className="flex items-center gap-2 pb-2 text-sm">
          <input type="checkbox" name="all" value="1" defaultChecked={values.all === "1"} /> {t.reportsUi.showZero}
        </label>
      )}
      {children}
      <button className="btn">{t.finance.apply}</button>
      {exportHref && (
        <a className="btn-ghost" href={exportHref}>
          {t.finance.exportExcel}
        </a>
      )}
    </form>
  );
}

/** عنوان التقرير مع الفترة، يظهر في الطباعة أيضاً */
export function ReportHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div>
      <h1 className="page-title mb-1">{title}</h1>
      {subtitle && <p className="text-sm text-stone-500">{subtitle}</p>}
    </div>
  );
}
