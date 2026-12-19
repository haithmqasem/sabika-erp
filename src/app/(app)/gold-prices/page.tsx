import { revalidatePath } from "next/cache";
import { fill } from "@/i18n";
import { getI18n } from "@/i18n/server";
import { fmtDate, fmtMoney } from "@/lib/format";
import { can } from "@/lib/permissions";
import { runAction } from "@/server/action";
import { requirePage } from "@/server/auth";
import { listCurrentPrices, priceHistory, updatePrices } from "@/server/services/prices";

export const dynamic = "force-dynamic";

async function savePrices(form: FormData) {
  "use server";
  const prices = [...form.entries()]
    .filter(([k, v]) => k.startsWith("price_") && String(v).trim() !== "")
    .map(([k, v]) => ({ karat: k.slice("price_".length), pricePerGram: Number(v) }))
    .filter((e) => Number.isFinite(e.pricePerGram) && e.pricePerGram > 0);
  if (prices.length) await runAction((a) => updatePrices(a, { prices }));
  revalidatePath("/", "layout");
}

export default async function GoldPricesPage() {
  const actor = await requirePage("prices.view");
  const { t, locale } = await getI18n();
  const [prices, history] = await Promise.all([listCurrentPrices(actor), priceHistory(actor)]);
  const editable = can(actor, "prices.update");

  return (
    <div className="space-y-6">
      <h1 className="page-title">{t.prices.title}</h1>
      <form action={savePrices} className="card">
        <h2 className="mb-4 text-lg font-semibold">{t.prices.formTitle}</h2>
        <div className="grid gap-4 md:grid-cols-4">
          {prices.map((p) => (
            <div key={p.karatId}>
              <label className="label">{fill(t.common.karatN, { n: p.karat })}</label>
              <input
                className="input disabled:bg-stone-100"
                name={`price_${p.karatId}`}
                type="number"
                step="0.01"
                min="0"
                defaultValue={p.pricePerGram ?? ""}
                disabled={!editable}
              />
            </div>
          ))}
        </div>
        {editable && <button className="btn mt-4">{t.prices.save}</button>}
      </form>

      <div className="card">
        <h2 className="mb-4 text-lg font-semibold">{t.prices.history}</h2>
        <table className="table">
          <thead>
            <tr>
              <th>{t.common.date}</th>
              <th>{t.common.karat}</th>
              <th>{t.dashboard.pricePerGram}</th>
              <th>{t.common.by}</th>
            </tr>
          </thead>
          <tbody>
            {history.map((h) => (
              <tr key={h.id}>
                <td>{fmtDate(h.effectiveAt, locale)}</td>
                <td>{fill(t.common.karatN, { n: h.karat.name })}</td>
                <td>{fmtMoney(h.pricePerGram, locale)}</td>
                <td>{h.createdBy?.name ?? t.common.none}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
