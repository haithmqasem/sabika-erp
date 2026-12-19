import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { latestPrices } from "@/lib/prices";
import { fmtMoney } from "@/lib/pricing";
import { requireSession } from "@/lib/session";

export const dynamic = "force-dynamic";

async function savePrices(form: FormData) {
  "use server";
  const s = await requireSession(["ACCOUNTANT"]);
  const entries = [...form.entries()]
    .filter(([k, v]) => k.startsWith("price_") && String(v).trim() !== "")
    .map(([k, v]) => ({ karatId: k.slice(6), pricePerGram: Number(v) }))
    .filter((e) => Number.isFinite(e.pricePerGram) && e.pricePerGram > 0);
  if (entries.length) {
    await db.goldPrice.createMany({ data: entries.map((e) => ({ ...e, createdById: s.userId })) });
  }
  revalidatePath("/", "layout");
}

export default async function GoldPricesPage() {
  await requireSession(["ACCOUNTANT"]);
  const prices = await latestPrices();
  const history = await db.goldPrice.findMany({
    orderBy: { effectiveAt: "desc" },
    take: 30,
    include: { karat: true, createdBy: true },
  });

  return (
    <div className="space-y-6">
      <h1 className="page-title">أسعار الذهب</h1>
      <form action={savePrices} className="card">
        <h2 className="mb-4 text-lg font-semibold">تحديث سعر الجرام (ر.س)</h2>
        <div className="grid gap-4 md:grid-cols-4">
          {prices.map((p) => (
            <div key={p.karatId}>
              <label className="label">عيار {p.karat}</label>
              <input className="input" name={`price_${p.karatId}`} type="number" step="0.01" min="0" defaultValue={p.pricePerGram ?? ""} />
            </div>
          ))}
        </div>
        <button className="btn mt-4">حفظ الأسعار</button>
      </form>

      <div className="card">
        <h2 className="mb-4 text-lg font-semibold">سجل الأسعار</h2>
        <table className="table">
          <thead><tr><th>التاريخ</th><th>العيار</th><th>سعر الجرام</th><th>بواسطة</th></tr></thead>
          <tbody>
            {history.map((h) => (
              <tr key={h.id}>
                <td>{h.effectiveAt.toLocaleString("ar-SA")}</td>
                <td>عيار {h.karat.name}</td>
                <td>{fmtMoney(h.pricePerGram.toString())}</td>
                <td>{h.createdBy?.name ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
