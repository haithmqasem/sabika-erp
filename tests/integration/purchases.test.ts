import { beforeAll, describe, expect, it } from "vitest";
import * as purchaseCancelRoute from "@/app/api/v1/purchases/[id]/cancel/route";
import * as purchasesRoute from "@/app/api/v1/purchases/route";
import * as disposalsRoute from "@/app/api/v1/scrap/disposals/route";
import * as scrapCancelRoute from "@/app/api/v1/scrap/purchases/[id]/cancel/route";
import * as scrapOneRoute from "@/app/api/v1/scrap/purchases/[id]/route";
import * as scrapRoute from "@/app/api/v1/scrap/purchases/route";
import * as stockRoute from "@/app/api/v1/scrap/stock/route";
import * as paymentsRoute from "@/app/api/v1/suppliers/[id]/payments/route";
import * as supplierRoute from "@/app/api/v1/suppliers/[id]/route";
import * as statementRoute from "@/app/api/v1/suppliers/[id]/statement/route";
import * as suppliersRoute from "@/app/api/v1/suppliers/route";
import { db } from "@/lib/db";
import { latestPrices } from "@/lib/prices";
import { updatePrices } from "@/server/services/prices";
import { createInvoice } from "@/server/services/sales";
import { adminActor, call, keyWith } from "./helpers";

type Key = Awaited<ReturnType<typeof keyWith>>;
let clerk: Key, accountant: Key, buyer: Key, buyer2: Key, chief: Key;
const run = Date.now();
let ids: { k21: string; k22: string; k24: string; ring: string; bar: string; wh: string };
let supplierId: string;

/** أرصدة الكسر تتراكم بين التشغيلات، فنستخدم مستودعاً جديداً لكل تشغيل */
beforeAll(async () => {
  await updatePrices(await adminActor(), {
    prices: [
      { karat: "21", pricePerGram: 367.95, buyPricePerGram: 350 },
      { karat: "24", pricePerGram: 420.5, buyPricePerGram: 400 },
    ],
  });
  const [k21, k22, k24, ring, bar] = await Promise.all([
    db.karat.findUniqueOrThrow({ where: { name: "21" } }),
    db.karat.findUniqueOrThrow({ where: { name: "22" } }),
    db.karat.findUniqueOrThrow({ where: { name: "24" } }),
    db.category.findUniqueOrThrow({ where: { name: "خاتم" } }),
    db.category.findUniqueOrThrow({ where: { name: "سبيكة" } }),
  ]);
  const wh = await db.warehouse.create({ data: { code: `T${run}`, name: `Test ${run}`, branchId: "br_main" } });
  ids = { k21: k21.id, k22: k22.id, k24: k24.id, ring: ring.id, bar: bar.id, wh: wh.id };
  clerk = await keyWith(["purchases.create", "purchases.view", "suppliers.view"]);
  accountant = await keyWith([
    "suppliers.view",
    "suppliers.manage",
    "suppliers.pay",
    "purchases.view",
    "purchases.cancel",
    "scrap.view",
    "scrap.cancel",
    "scrap.dispose",
  ]);
  buyer = await keyWith(["scrap.buy"]);
  buyer2 = await keyWith(["scrap.buy"]);
  chief = await keyWith(["scrap.buy", "scrap.price_override", "scrap.view"]);
});

const balance = async () =>
  (await call(supplierRoute.GET, { key: accountant.key, params: { id: supplierId } })).body.data.balance;

describe("الموردون", () => {
  it("المحاسب يضيف مورداً، والاسم لا يتكرر، ومدخل الفواتير لا يضيف", async () => {
    const r = await call(suppliersRoute.POST, { key: accountant.key, body: { name: `مصنع النور ${run}` } });
    expect(r.status).toBe(201);
    expect(r.body.data.balance).toEqual({ cash: 0, gold: 0, goldValue: 0 });
    supplierId = r.body.data.id;
    const dup = await call(suppliersRoute.POST, { key: accountant.key, body: { name: `مصنع النور ${run}` } });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe("supplierNameTaken");
    expect((await call(suppliersRoute.POST, { key: clerk.key, body: { name: `x${run}` } })).status).toBe(403);
  });
});

let cashPurchase: { id: string; lines: { itemId: string; barcode: string }[] };
let weightPurchase: { id: string; lines: { itemId: string }[] };

describe("فواتير الشراء", () => {
  it("سداد نقدي: القطع تدخل المخزن بتكلفتها، والضريبة صفر للسبائك", async () => {
    const r = await call(purchasesRoute.POST, {
      key: clerk.key,
      body: {
        supplierId,
        warehouseId: ids.wh,
        supplierRef: "F-1",
        lines: [
          {
            name: "خاتم",
            categoryId: ids.ring,
            karatId: ids.k21,
            grossWeight: 10.5,
            stoneWeight: 0.5,
            pricePerGram: 300,
            makingCost: 20,
            stonesCost: 100,
            makingCharge: 35,
          },
          {
            name: "سبيكة",
            categoryId: ids.bar,
            karatId: ids.k24,
            grossWeight: 10,
            pricePerGram: 400,
            barcode: `BAR${run}`,
          },
        ],
      },
    });
    expect(r.status).toBe(201);
    const p = r.body.data;
    expect(p).toMatchObject({
      settlement: "CASH",
      subtotal: 7300,
      vatAmount: 495,
      total: 7795,
      cashDue: 7795,
      goldDue: 0,
    });
    expect(p.purchaseNo).toMatch(/^PUR-\d{6}$/);
    expect(p.lines.find((l: { barcode: string }) => l.barcode === `BAR${run}`).vatAmount).toBe(0);
    const ring = p.lines.find((l: { barcode: string }) => l.barcode !== `BAR${run}`);
    expect(ring.barcode).toMatch(/^SB\d{8}$/);
    const item = await db.item.findUniqueOrThrow({ where: { id: ring.itemId } });
    expect(item.status).toBe("IN_STOCK");
    expect(Number(item.costPrice)).toBe(3300); // بدون الضريبة
    expect(Number(item.makingCharge)).toBe(35); // مصنعية البيع
    expect(Number(item.stonesValue)).toBe(100);
    cashPurchase = p;
    expect(await balance()).toEqual({ cash: 7795, gold: 0, goldValue: 0 });
  });

  it("سداد وزناً: الذهب يُستحق ذهباً صافياً والباقي نقداً، وسعر الجرام الافتراضي سعر اليوم", async () => {
    const r = await call(purchasesRoute.POST, {
      key: clerk.key,
      body: {
        supplierId,
        warehouseId: ids.wh,
        settlement: "WEIGHT",
        lines: [{ name: "سوار", categoryId: ids.ring, karatId: ids.k21, grossWeight: 10, makingCost: 20 }],
      },
    });
    expect(r.status).toBe(201);
    const p = r.body.data;
    expect(p.lines[0].pricePerGram).toBe(367.95);
    // ذهب 3679.50 + مصنعية 200 = 3879.50، ضريبة 581.93
    expect(p).toMatchObject({ total: 4461.43, cashDue: 781.93, goldDue: 8.75 });
    weightPurchase = p;
    expect(await balance()).toEqual({ cash: 8576.93, gold: 8.75, goldValue: 3679.5 });
  });

  it("يرفض باركوداً مستخدماً وفاتورة بلا أسطر", async () => {
    const dup = await call(purchasesRoute.POST, {
      key: clerk.key,
      body: {
        supplierId,
        warehouseId: ids.wh,
        lines: [{ name: "x", categoryId: ids.ring, karatId: ids.k21, grossWeight: 1, barcode: `BAR${run}` }],
      },
    });
    expect(dup.status).toBe(409);
    expect(dup.body.error.code).toBe("barcodeTaken");
    const empty = await call(purchasesRoute.POST, {
      key: clerk.key,
      body: { supplierId, warehouseId: ids.wh, lines: [] },
    });
    expect(empty.body.error.code).toBe("emptyLines");
  });

  it("السداد للمورد يخفض رصيده، ولا يُقبل سداد فارغ", async () => {
    const r = await call(paymentsRoute.POST, {
      key: accountant.key,
      params: { id: supplierId },
      body: { amount: 576.93, method: "TRANSFER" },
    });
    expect(r.status).toBe(201);
    expect(r.body.data.voucherNo).toMatch(/^PV-\d{6}$/);
    expect(r.body.data.supplier.balance).toEqual({ cash: 8000, gold: 8.75, goldValue: 3679.5 });
    // السداد يصدر سند صرف من البنك الافتراضي للفرع
    const v = await db.voucher.findUniqueOrThrow({ where: { id: r.body.data.id } });
    expect(v).toMatchObject({ type: "PAYMENT", supplierId, bankId: "bank_main" });
    const empty = await call(paymentsRoute.POST, { key: accountant.key, params: { id: supplierId }, body: {} });
    expect(empty.status).toBe(422);
    expect(
      (await call(paymentsRoute.POST, { key: clerk.key, params: { id: supplierId }, body: { amount: 1 } })).status,
    ).toBe(403);
  });

  it("إلغاء الفاتورة يُخرج قطعها ويعيد رصيد المورد", async () => {
    const r = await call(purchaseCancelRoute.POST, {
      key: accountant.key,
      params: { id: weightPurchase.id },
      body: { reason: "خطأ إدخال" },
    });
    expect(r.status).toBe(200);
    expect(r.body.data.status).toBe("CANCELLED");
    const item = await db.item.findUniqueOrThrow({ where: { id: weightPurchase.lines[0].itemId } });
    expect(item.status).toBe("RETURNED");
    expect(await balance()).toEqual({ cash: 7218.07, gold: 0, goldValue: 0 });
  });

  it("لا تُلغى فاتورة بيعت إحدى قطعها، ويبقى كل شيء كما كان", async () => {
    const ring = cashPurchase.lines.find((l) => l.barcode !== `BAR${run}`)!;
    await createInvoice(await adminActor(), { lines: [{ itemId: ring.itemId }] });
    const r = await call(purchaseCancelRoute.POST, {
      key: accountant.key,
      params: { id: cashPurchase.id },
      body: { reason: "x" },
    });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe("purchaseItemsNotInStock");
    const p = await db.purchaseInvoice.findUniqueOrThrow({ where: { id: cashPurchase.id } });
    expect(p.status).toBe("ACTIVE");
    const bar = await db.item.findUniqueOrThrow({ where: { barcode: `BAR${run}` } });
    expect(bar.status).toBe("IN_STOCK");
  });
});

let receiptId: string;

describe("شراء الذهب الكسر", () => {
  const seller = { customerName: "فهد", customerIdNumber: "1012345678", customerPhone: `05${String(run).slice(-8)}` };

  it("هوية البائع إلزامية", async () => {
    const r = await call(scrapRoute.POST, {
      key: buyer.key,
      body: { ...seller, customerIdNumber: "", warehouseId: ids.wh, lines: [{ karatId: ids.k21, grossWeight: 1 }] },
    });
    expect(r.status).toBe(422);
    expect(r.body.error.code).toBe("idNumberRequired");
  });

  it("يُسعَّر بسعر الشراء المعتمد، بلا ضريبة", async () => {
    const r = await call(scrapRoute.POST, {
      key: buyer.key,
      body: { ...seller, warehouseId: ids.wh, lines: [{ karatId: ids.k21, grossWeight: 12.4, stoneWeight: 0.4 }] },
    });
    expect(r.status).toBe(201);
    expect(r.body.data).toMatchObject({ total: 4200, totalWeight: 12 });
    expect(r.body.data.lines[0]).toMatchObject({ pricePerGram: 350, listPrice: 350, pureWeight: 10.5 });
    receiptId = r.body.data.id;
  });

  it("تغيير السعر يحتاج صلاحية، ويُسجَّل في سجل العمليات", async () => {
    const line = { karatId: ids.k21, grossWeight: 8, pricePerGram: 360 };
    const denied = await call(scrapRoute.POST, {
      key: buyer.key,
      body: { ...seller, warehouseId: ids.wh, lines: [line] },
    });
    expect(denied.status).toBe(403);
    expect(denied.body.error.code).toBe("priceOverrideNotAllowed");
    const ok = await call(scrapRoute.POST, { key: chief.key, body: { ...seller, warehouseId: ids.wh, lines: [line] } });
    expect(ok.status).toBe(201);
    expect(ok.body.data.total).toBe(2880);
    const log = await db.auditLog.findFirst({ where: { entityId: ok.body.data.id } });
    expect(log?.action).toBe("scrap.buy_price_override");
  });

  it("عيار بلا سعر شراء يُرفض", async () => {
    const r = await call(scrapRoute.POST, {
      key: buyer.key,
      body: { ...seller, warehouseId: ids.wh, lines: [{ karatId: ids.k22, grossWeight: 1 }] },
    });
    expect(r.body.error.code).toBe("noScrapPrice");
  });

  it("من يملك الشراء فقط يرى سنداته وحده", async () => {
    expect((await call(scrapOneRoute.GET, { key: buyer.key, params: { id: receiptId } })).status).toBe(200);
    expect((await call(scrapOneRoute.GET, { key: buyer2.key, params: { id: receiptId } })).status).toBe(403);
    const list = await call(scrapRoute.GET, { key: buyer2.key });
    expect(list.body.data.some((s: { id: string }) => s.id === receiptId)).toBe(false);
  });

  it("تحديث سعر البيع وحده لا يمسح سعر شراء الكسر", async () => {
    await updatePrices(await adminActor(), { prices: [{ karat: "21", pricePerGram: 370 }] });
    expect((await latestPrices()).find((p) => p.karat === "21")?.buyPricePerGram).toBe(350);
  });
});

describe("رصيد الكسر وتصريفه", () => {
  const stock21 = async () =>
    (await call(stockRoute.GET, { key: accountant.key })).body.data.find(
      (r: { warehouse: { id: string }; karat: { name: string } }) => r.warehouse.id === ids.wh && r.karat.name === "21",
    )?.weight ?? 0;

  it("الرصيد = مجموع المشتريات", async () => {
    expect(await stock21()).toBe(20);
  });

  it("لا يُصرَّف أكثر من المتاح", async () => {
    const r = await call(disposalsRoute.POST, {
      key: accountant.key,
      body: { warehouseId: ids.wh, supplierId, lines: [{ karatId: ids.k21, weight: 25 }] },
    });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe("insufficientScrap");
    expect(r.body.error.details.available).toBe("20");
  });

  it("التسليم للمورد يخصم الذهب الصافي من رصيده ويظهر في كشف الحساب", async () => {
    const r = await call(disposalsRoute.POST, {
      key: accountant.key,
      body: { warehouseId: ids.wh, supplierId, lines: [{ karatId: ids.k21, weight: 10 }] },
    });
    expect(r.status).toBe(201);
    expect(r.body.data.pureWeight).toBe(8.75);
    expect(await stock21()).toBe(10);
    expect(await balance()).toMatchObject({ cash: 7218.07, gold: -8.75 });
    const st = await call(statementRoute.GET, { key: accountant.key, params: { id: supplierId } });
    expect(st.body.data.entries.at(-1)).toMatchObject({ source: "SCRAP_DISPOSAL", gold: -8.75 });
    expect(st.body.data.closing).toEqual({ cash: 7218.07, gold: -8.75 });
  });

  it("لا يُلغى سند كسر صُرِّف وزنه، ويبقى السند سارياً", async () => {
    // الرصيد 10 جم، والسند الأول 12 جم
    const r = await call(scrapCancelRoute.POST, {
      key: accountant.key,
      params: { id: receiptId },
      body: { reason: "x" },
    });
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe("insufficientScrap");
    expect((await db.scrapPurchase.findUniqueOrThrow({ where: { id: receiptId } })).status).toBe("ACTIVE");
  });

  it("تصريفان متزامنان من نفس الرصيد: ينجح واحد فقط", async () => {
    const dispose = () =>
      call(disposalsRoute.POST, {
        key: accountant.key,
        body: { warehouseId: ids.wh, lines: [{ karatId: ids.k21, weight: 7 }] },
      });
    const results = await Promise.all([dispose(), dispose(), dispose()]);
    expect(results.filter((r) => r.status === 201)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(2);
    expect(await stock21()).toBe(3);
  });

  it("البائع وحده لا يرى الرصيد ولا يصرّف", async () => {
    expect((await call(stockRoute.GET, { key: buyer.key })).status).toBe(403);
    const r = await call(disposalsRoute.POST, {
      key: buyer.key,
      body: { warehouseId: ids.wh, lines: [{ karatId: ids.k21, weight: 1 }] },
    });
    expect(r.status).toBe(403);
  });
});
