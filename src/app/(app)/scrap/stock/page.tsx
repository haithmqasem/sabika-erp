import { getI18n } from "@/i18n/server";
import { fmtDate, fmtWeight } from "@/lib/format";
import { can } from "@/lib/permissions";
import { requirePage } from "@/server/auth";
import { listDisposals, scrapStock } from "@/server/services/scrap";
import { supplierOptions } from "@/server/services/suppliers";
import { DisposeForm } from "./DisposeForm";

export const dynamic = "force-dynamic";

export default async function ScrapStockPage() {
  const actor = await requirePage("scrap.view", "scrap.dispose");
  const { t, locale } = await getI18n();
  const canDispose = can(actor, "scrap.dispose");
  const [stock, disposals, suppliers] = await Promise.all([
    scrapStock(actor),
    listDisposals(actor),
    canDispose ? supplierOptions(actor) : [],
  ]);
  const grams = (n: number) => `${fmtWeight(n, locale)} ${t.common.gram}`;
  const totalPure = stock.reduce((a, r) => a + r.pureWeight, 0);

  return (
    <div className="space-y-6">
      <h1 className="page-title">{t.scrap.stockTitle}</h1>
      <div className="card">
        <table className="table">
          <thead>
            <tr>
              <th>{t.common.warehouse}</th>
              <th>{t.common.karat}</th>
              <th>{t.scrap.weight}</th>
              <th>{t.scrap.pure}</th>
            </tr>
          </thead>
          <tbody>
            {stock.map((r) => (
              <tr key={r.warehouse.id + r.karat.id} data-testid={`scrap-stock-${r.karat.name}`}>
                <td>{r.warehouse.name}</td>
                <td>{r.karat.name}</td>
                <td className="font-semibold">{grams(r.weight)}</td>
                <td>{grams(r.pureWeight)}</td>
              </tr>
            ))}
            {stock.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-8 text-center text-stone-400">
                  {t.scrap.empty}
                </td>
              </tr>
            ) : (
              <tr className="font-bold">
                <td colSpan={3}>{t.common.total}</td>
                <td>{grams(totalPure)}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {canDispose && <DisposeForm stock={stock} suppliers={suppliers} />}

      <div className="card">
        <h2 className="mb-4 text-lg font-semibold">{t.scrap.disposals}</h2>
        <table className="table">
          <thead>
            <tr>
              <th>{t.scrap.disposalNo}</th>
              <th>{t.common.date}</th>
              <th>{t.scrap.disposeTo}</th>
              <th>{t.scrap.weight}</th>
              <th>{t.scrap.pure}</th>
              <th>{t.common.by}</th>
            </tr>
          </thead>
          <tbody>
            {disposals.map((d) => (
              <tr key={d.id}>
                <td className="font-mono">{d.disposalNo}</td>
                <td>{fmtDate(d.createdAt, locale)}</td>
                <td>{d.supplier?.name ?? t.scrap.toMelt}</td>
                <td>{d.lines.map((l) => `${l.karat}: ${fmtWeight(l.weight, locale)}`).join(" · ")}</td>
                <td>{grams(d.pureWeight)}</td>
                <td>{d.createdBy.name}</td>
              </tr>
            ))}
            {disposals.length === 0 && (
              <tr>
                <td colSpan={6} className="py-8 text-center text-stone-400">
                  {t.common.noResults}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
