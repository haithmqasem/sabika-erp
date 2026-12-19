import { db } from "@/lib/db";
import { assertCan, type Actor } from "../auth";

export async function listCustomers(actor: Actor) {
  assertCan(actor, "customers.view");
  const [customers, totals, scrap] = await Promise.all([
    db.customer.findMany({ orderBy: { createdAt: "desc" }, take: 500 }),
    db.salesInvoice.groupBy({ by: ["customerId"], where: { status: "ACTIVE" }, _count: true, _sum: { total: true } }),
    db.scrapPurchase.groupBy({ by: ["customerId"], where: { status: "ACTIVE" }, _sum: { total: true } }),
  ]);
  const sold = new Map(scrap.map((x) => [x.customerId, Number(x._sum.total ?? 0)]));
  const t = new Map(totals.map((x) => [x.customerId, x]));
  return customers.map((c) => ({
    ...c,
    invoiceCount: t.get(c.id)?._count ?? 0,
    totalSpent: Number(t.get(c.id)?._sum.total ?? 0),
    /** ما دفعناه للعميل مقابل ذهب كسر باعه لنا */
    scrapSold: sold.get(c.id) ?? 0,
  }));
}
