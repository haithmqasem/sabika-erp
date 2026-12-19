import { beforeAll, describe, expect, it } from "vitest";
import * as cancelRoute from "@/app/api/v1/invoices/[id]/cancel/route";
import * as invoiceRoute from "@/app/api/v1/invoices/[id]/route";
import * as returnsRoute from "@/app/api/v1/invoices/[id]/returns/route";
import * as invoicesRoute from "@/app/api/v1/invoices/route";
import * as itemRoute from "@/app/api/v1/items/[id]/route";
import * as quoteRoute from "@/app/api/v1/items/[id]/quote/route";
import * as itemsRoute from "@/app/api/v1/items/route";
import * as pricesRoute from "@/app/api/v1/gold-prices/route";
import * as meRoute from "@/app/api/v1/me/route";
import { db } from "@/lib/db";
import { revokeApiKey } from "@/server/services/apiKeys";
import { updatePrices } from "@/server/services/prices";
import { adminActor, call, keyWith, makeItem } from "./helpers";

let seller: Awaited<ReturnType<typeof keyWith>>;
let storekeeper: Awaited<ReturnType<typeof keyWith>>;
let manager: Awaited<ReturnType<typeof keyWith>>;

beforeAll(async () => {
  await updatePrices(await adminActor(), {
    prices: [
      { karat: "21", pricePerGram: 367.95 },
      { karat: "24", pricePerGram: 420.5 },
    ],
  });
  seller = await keyWith(["items.view", "sales.create", "sales.view_own", "sales.discount", "sales.return"], 10);
  storekeeper = await keyWith(["items.view", "items.create", "items.edit"]);
  manager = await keyWith(["sales.view_all", "sales.cancel", "items.view", "items.delete", "prices.view"]);
});

describe("المصادقة", () => {
  it("يرفض الطلب بدون مفتاح أو بمفتاح خاطئ", async () => {
    expect((await call(meRoute.GET)).status).toBe(401);
    const r = await call(meRoute.GET, { key: "sbk_wrong" });
    expect(r.status).toBe(401);
    expect(r.body.error.code).toBe("invalidApiKey");
    expect(r.headers.get("x-request-id")).toBeTruthy();
  });

  it("/me يعرض صلاحيات المفتاح فقط", async () => {
    const r = await call(meRoute.GET, { key: seller.key });
    expect(r.status).toBe(200);
    expect(r.body.data.permissions).toContain("sales.create");
    expect(r.body.data.permissions).not.toContain("prices.update");
  });

  it("المفتاح الملغى أو المنتهي يُرفض", async () => {
    const k = await keyWith(["items.view"]);
    expect((await call(meRoute.GET, { key: k.key })).status).toBe(200);
    await revokeApiKey(await adminActor(), k.keyId);
    expect((await call(meRoute.GET, { key: k.key })).status).toBe(401);

    const e = await keyWith(["items.view"]);
    await db.apiKey.update({ where: { id: e.keyId }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await call(meRoute.GET, { key: e.key })).status).toBe(401);
  });
});

describe("الصلاحيات", () => {
  it("لا يحدّث الأسعار من لا يملك prices.update", async () => {
    const r = await call(pricesRoute.POST, { key: manager.key, body: { prices: [{ karat: "21", pricePerGram: 1 }] } });
    expect(r.status).toBe(403);
    expect(r.body.error.code).toBe("forbidden");
  });

  it("أمين المخزن ينشئ قطعة، والتكلفة لا تظهر لمن لا يملك items.view_cost", async () => {
    const r = await call(itemsRoute.POST, {
      key: storekeeper.key,
      body: {
        name: "سوار API",
        categoryId: (await db.category.findFirstOrThrow()).id,
        karatId: (await db.karat.findUniqueOrThrow({ where: { name: "21" } })).id,
        warehouseId: (await db.warehouse.findFirstOrThrow()).id,
        grossWeight: 12,
        costPrice: 4000,
      },
    });
    expect(r.status).toBe(201);
    expect(r.body.data.barcode).toMatch(/^SB\d{8}$/);
    expect(r.body.data.costPrice).toBeNull();
  });

  it("تعديل الاسم مسموح، وتعديل الوزن يحتاج items.edit_pricing", async () => {
    const item = await makeItem();
    const ok = await call(itemRoute.PATCH, {
      key: storekeeper.key,
      method: "PATCH",
      params: { id: item.barcode },
      body: { name: "اسم جديد" },
    });
    expect(ok.status).toBe(200);
    expect(ok.body.data.name).toBe("اسم جديد");

    const denied = await call(itemRoute.PATCH, {
      key: storekeeper.key,
      method: "PATCH",
      params: { id: item.id },
      body: { grossWeight: 1 },
    });
    expect(denied.status).toBe(403);
    expect(Number((await db.item.findUniqueOrThrow({ where: { id: item.id } })).grossWeight)).toBe(5.25);
  });

  it("أخطاء التحقق تُرجع 422 مع اسم الحقل", async () => {
    const r = await call(itemsRoute.POST, { key: storekeeper.key, body: { name: "" } });
    expect(r.status).toBe(422);
    expect(r.body.error.details.field).toBeTruthy();
  });
});

describe("المبيعات عبر API", () => {
  it("عرض السعر ثم البيع بسعر يحسبه الخادم", async () => {
    const item = await makeItem();
    const q = await call(quoteRoute.GET, { key: seller.key, params: { id: item.barcode } });
    expect(q.status).toBe(200);
    expect(q.body.data.subtotal).toBe(2164.75);
    expect(q.body.data.total).toBe(2489.46);
    expect(q.body.data.maxDiscount).toBe(17.5); // 10% من المصنعية 175

    const r = await call(invoicesRoute.POST, {
      key: seller.key,
      body: { lines: [{ barcode: item.barcode }], paymentMethod: "CARD" },
    });
    expect(r.status).toBe(201);
    expect(r.body.data.total).toBe(2489.46);
    expect(r.body.data.source).toBe("API");
    expect((await db.item.findUniqueOrThrow({ where: { id: item.id } })).status).toBe("SOLD");
  });

  it("Idempotency-Key: إعادة نفس الطلب تُرجع نفس الفاتورة، وطلب مختلف بنفس المفتاح يُرفض", async () => {
    const item = await makeItem();
    const headers = { "idempotency-key": `order-${item.id}` };
    const body = { lines: [{ barcode: item.barcode }] };
    const first = await call(invoicesRoute.POST, { key: seller.key, body, headers });
    const again = await call(invoicesRoute.POST, { key: seller.key, body, headers });
    expect(first.status).toBe(201);
    expect(again.status).toBe(200);
    expect(again.headers.get("idempotent-replayed")).toBe("true");
    expect(again.body.data.id).toBe(first.body.data.id);

    const other = await makeItem();
    const conflict = await call(invoicesRoute.POST, {
      key: seller.key,
      body: { lines: [{ barcode: other.barcode }] },
      headers,
    });
    expect(conflict.status).toBe(409);
    expect(conflict.body.error.code).toBe("idempotencyConflict");
  });

  it("حد الخصم حسب الدور، والخصم بدون صلاحية مرفوض", async () => {
    const item = await makeItem();
    const over = await call(invoicesRoute.POST, {
      key: seller.key,
      body: { lines: [{ barcode: item.barcode, discount: 17.51 }] },
    });
    expect(over.status).toBe(422);
    expect(over.body.error.code).toBe("discountOverLimit");

    const noDiscount = await keyWith(["sales.create", "sales.view_own"]);
    const denied = await call(invoicesRoute.POST, {
      key: noDiscount.key,
      body: { lines: [{ barcode: item.barcode, discount: 1 }] },
    });
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe("discountNotAllowed");

    const ok = await call(invoicesRoute.POST, {
      key: seller.key,
      body: { lines: [{ barcode: item.barcode, discount: 17.5 }] },
    });
    expect(ok.status).toBe(201);
    expect(ok.body.data.discount).toBe(17.5);
  });

  it("لا تُباع القطعة مرتين حتى لو وصل طلبان في نفس اللحظة", async () => {
    const item = await makeItem();
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        call(invoicesRoute.POST, { key: seller.key, body: { lines: [{ barcode: item.barcode }] } }),
      ),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(4);
    expect(await db.salesInvoiceLine.count({ where: { itemId: item.id } })).toBe(1);
  });

  it("البائع يرى فواتيره فقط", async () => {
    const other = await keyWith(["sales.create", "sales.view_own"]);
    const item = await makeItem();
    const inv = await call(invoicesRoute.POST, { key: other.key, body: { lines: [{ barcode: item.barcode }] } });
    expect((await call(invoiceRoute.GET, { key: seller.key, params: { id: inv.body.data.invoiceNo } })).status).toBe(
      403,
    );
    expect((await call(invoiceRoute.GET, { key: other.key, params: { id: inv.body.data.invoiceNo } })).status).toBe(
      200,
    );
    expect(
      (await call(invoiceRoute.GET, { key: manager.key, params: { id: String(inv.body.data.number) } })).status,
    ).toBe(200);

    const list = await call(invoicesRoute.GET, { key: seller.key });
    expect(list.body.data.every((i: { id: string }) => i.id !== inv.body.data.id)).toBe(true);
  });

  it("الإلغاء يحتاج صلاحية، ويعيد القطع للمخزن، ولا يتكرر", async () => {
    const item = await makeItem();
    const inv = await call(invoicesRoute.POST, { key: seller.key, body: { lines: [{ barcode: item.barcode }] } });
    const id = inv.body.data.id;
    expect((await call(cancelRoute.POST, { key: seller.key, params: { id }, body: { reason: "x" } })).status).toBe(403);

    const c = await call(cancelRoute.POST, { key: manager.key, params: { id }, body: { reason: "خطأ إدخال" } });
    expect(c.status).toBe(200);
    expect(c.body.data.status).toBe("CANCELLED");
    expect((await db.item.findUniqueOrThrow({ where: { id: item.id } })).status).toBe("IN_STOCK");

    const again = await call(cancelRoute.POST, { key: manager.key, params: { id }, body: { reason: "مرة ثانية" } });
    expect(again.status).toBe(409);
    expect(await db.auditLog.count({ where: { action: "invoice.cancel", entityId: id } })).toBe(1);
  });

  it("فاتورة عليها مرتجع لا تُلغى، والقطعة المباعة لا تُحذف", async () => {
    const item = await makeItem();
    const inv = await call(invoicesRoute.POST, { key: seller.key, body: { lines: [{ barcode: item.barcode }] } });
    const ret = await call(returnsRoute.POST, {
      key: seller.key,
      params: { id: inv.body.data.id },
      body: { lineIds: [inv.body.data.lines[0].id], reason: "مقاس" },
    });
    expect(ret.status).toBe(201);
    expect(ret.body.data.returns).toHaveLength(1);

    const c = await call(cancelRoute.POST, {
      key: manager.key,
      params: { id: inv.body.data.id },
      body: { reason: "x" },
    });
    expect(c.body.error.code).toBe("cannotCancelWithReturns");

    const del = await call(itemRoute.DELETE, { key: manager.key, method: "DELETE", params: { id: item.id } });
    expect(del.status).toBe(409);
    expect(del.body.error.code).toBe("itemHasSales");
  });
});
