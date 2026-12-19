import type { Locale } from "@/i18n";
import type { Dict } from "@/i18n";
import { money } from "./shared";

type Row = {
  id: string;
  code: string;
  name: string;
  nameEn: string | null;
  level: number;
  isGroup: boolean;
  amount: number;
};

/** جدول شجري لقسم من قائمة مالية (أصول، إيرادات...) مع إجماليه */
export function StatementSection({
  title,
  rows,
  total,
  totalLabel,
  locale,
  extra,
}: {
  t?: Dict;
  title: string;
  rows: Row[];
  total: number;
  totalLabel: string;
  locale: Locale;
  extra?: { label: string; amount: number }[];
}) {
  const name = (r: Row) => (locale === "en" && r.nameEn) || r.name;
  return (
    <table className="table">
      <thead>
        <tr>
          <th colSpan={2}>{title}</th>
        </tr>
      </thead>
      <tbody>
        {rows
          .filter((r) => r.level > 1)
          .map((r) => (
            <tr key={r.id} className={r.isGroup ? "font-semibold" : ""}>
              <td style={{ paddingInlineStart: `${(r.level - 2) * 1.25 + 0.75}rem` }}>
                <span className="font-mono text-xs text-stone-400">{r.code}</span> {name(r)}
              </td>
              <td className="num" dir="ltr">
                {money(r.amount, locale)}
              </td>
            </tr>
          ))}
        {extra?.map((e) => (
          <tr key={e.label} className="italic">
            <td>{e.label}</td>
            <td className="num" dir="ltr">
              {money(e.amount, locale)}
            </td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr>
          <td>{totalLabel}</td>
          <td className="num" dir="ltr">
            {money(total, locale) || "0.00"}
          </td>
        </tr>
      </tfoot>
    </table>
  );
}
