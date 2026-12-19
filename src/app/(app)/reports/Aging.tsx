import type { Dict, Locale } from "@/i18n";
import { AGING_BUCKETS, type Aging } from "@/lib/accounting";
import { money } from "./shared";

export function AgingHead({ t }: { t: Dict }) {
  return (
    <>
      {AGING_BUCKETS.map((b) => (
        <th key={b} className="num whitespace-nowrap">
          {t.reportsUi.aging[b]}
        </th>
      ))}
    </>
  );
}

export function AgingCells({ a, locale }: { a: Aging; locale: Locale }) {
  return (
    <>
      {AGING_BUCKETS.map((b) => (
        <td key={b} className={`num ${b === "over120" && a[b] ? "text-red-700" : ""}`} dir="ltr">
          {money(a[b], locale)}
        </td>
      ))}
    </>
  );
}
