/** مواصفات OpenAPI للمشتريات والموردين والذهب الكسر */
import { body, errors, list, money, ok, page, pathId, perm, ref, weight } from "./openapi-helpers";
import { CreatePurchaseInput } from "./services/purchases";
import { CreateScrapInput, DisposeInput } from "./services/scrap";
import { FixGoldInput, PaymentInput, SupplierInput } from "./services/suppliers";

const pure = { type: "number", example: 8.75, description: "Pure gold grams (24k equivalent)" };
const nullable = (type: string) => ({ type: [type, "null"] });
const cancelBody = {
  required: true,
  content: {
    "application/json": {
      schema: { type: "object", required: ["reason"], properties: { reason: { type: "string", maxLength: 300 } } },
    },
  },
};

export const purchaseTags = [
  { name: "Suppliers", description: "Suppliers with cash and gold-weight balances" },
  { name: "Purchases", description: "Purchase invoices that receive new pieces into stock" },
  { name: "Scrap gold", description: "Buying used gold from customers, scrap stock and disposal" },
];

export const purchasePaths = {
  "/suppliers": {
    get: {
      tags: ["Suppliers"],
      operationId: "listSuppliers",
      summary: "List suppliers with balances",
      ...perm("suppliers.view"),
      responses: { 200: ok({ type: "array", items: ref("Supplier") }), ...errors(401, 403) },
    },
    post: {
      tags: ["Suppliers"],
      operationId: "createSupplier",
      summary: "Add a supplier",
      ...perm("suppliers.manage"),
      requestBody: body(SupplierInput, {
        name: "Al Noor Gold Factory",
        phone: "0112345678",
        vatNumber: "300000000000003",
      }),
      responses: { 201: ok(ref("Supplier"), "Created"), ...errors(401, 403, 409, 422) },
    },
  },
  "/suppliers/{id}": {
    parameters: [pathId("Supplier id")],
    get: {
      tags: ["Suppliers"],
      operationId: "getSupplier",
      summary: "Get a supplier",
      ...perm("suppliers.view"),
      responses: { 200: ok(ref("Supplier")), ...errors(401, 403, 404) },
    },
    patch: {
      tags: ["Suppliers"],
      operationId: "updateSupplier",
      summary: "Update a supplier (send only the fields to change)",
      ...perm("suppliers.manage"),
      requestBody: body(SupplierInput.partial(), { phone: "0119999999", active: false }),
      responses: { 200: ok(ref("Supplier")), ...errors(401, 403, 404, 409, 422) },
    },
  },
  "/suppliers/{id}/statement": {
    parameters: [
      pathId("Supplier id"),
      { name: "from", in: "query", schema: { type: "string", format: "date" } },
      { name: "to", in: "query", schema: { type: "string", format: "date" } },
    ],
    get: {
      tags: ["Suppliers"],
      operationId: "supplierStatement",
      summary: "Statement from the general ledger with running cash and gold balances",
      ...perm("suppliers.view"),
      responses: {
        200: ok({
          type: "object",
          properties: {
            supplier: ref("Supplier"),
            opening: { type: "object", properties: { cash: money, gold: pure } },
            entries: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  number: { type: "integer", description: "Journal entry number" },
                  source: { type: "string", example: "PURCHASE" },
                  sourceId: nullable("string"),
                  ref: nullable("string"),
                  description: { type: "string" },
                  date: { type: "string", format: "date-time" },
                  cash: { ...money, description: "Positive increases what we owe" },
                  gold: pure,
                  balance: { type: "object", properties: { cash: money, gold: pure } },
                },
              },
            },
            closing: { type: "object", properties: { cash: money, gold: pure } },
          },
        }),
        ...errors(401, 403, 404),
      },
    },
  },
  "/suppliers/{id}/payments": {
    parameters: [pathId("Supplier id")],
    post: {
      tags: ["Suppliers"],
      operationId: "paySupplier",
      summary: "Pay a supplier in cash (creates a payment voucher and its journal entry)",
      ...perm("suppliers.pay"),
      requestBody: body(PaymentInput, { amount: 5000, method: "TRANSFER", bankId: "bank_main", note: "Bank transfer" }),
      responses: {
        201: ok(
          {
            type: "object",
            properties: {
              id: { type: "string" },
              voucherNo: { type: "string", example: "PV-000004" },
              supplier: ref("Supplier"),
            },
          },
          "Created",
        ),
        ...errors(401, 403, 404, 409, 422),
      },
    },
  },
  "/suppliers/{id}/gold-fix": {
    parameters: [pathId("Supplier id")],
    post: {
      tags: ["Suppliers"],
      operationId: "fixSupplierGold",
      summary:
        "Fix (price) owed gold grams into a cash debt at an agreed rate; the book-value difference goes to gold price differences",
      ...perm("suppliers.pay"),
      requestBody: body(FixGoldInput, { grams: 4, rate: 360, note: "Fixed by phone" }),
      responses: {
        201: ok(
          {
            type: "object",
            properties: { id: { type: "string" }, paymentNo: { type: "string" }, supplier: ref("Supplier") },
          },
          "Created",
        ),
        ...errors(401, 403, 404, 409, 422),
      },
    },
  },
  "/purchases": {
    get: {
      tags: ["Purchases"],
      operationId: "listPurchases",
      summary: "List purchase invoices",
      ...perm("purchases.view"),
      parameters: [
        ...page,
        { name: "supplierId", in: "query", schema: { type: "string" } },
        { name: "status", in: "query", schema: { enum: ["ACTIVE", "CANCELLED"] } },
      ],
      responses: { 200: list("Purchase"), ...errors(401, 403, 422) },
    },
    post: {
      tags: ["Purchases"],
      operationId: "createPurchase",
      summary: "Create a purchase invoice and receive its pieces into stock",
      description: [
        "**Required permission:** `purchases.create`",
        "",
        "Each line becomes a stock item with its own barcode (generated when omitted) and cost.",
        "`pricePerGram` defaults to today's gold rate for the karat.",
        "",
        "**Settlement:** `CASH` owes the full total in money. `WEIGHT` owes the gold as pure grams",
        "(net weight × purity) while making, stones and VAT are owed in cash.",
      ].join("\n"),
      requestBody: body(CreatePurchaseInput, {
        supplierId: "clsupplier123",
        supplierRef: "F-2291",
        warehouseId: "clwarehouse123",
        settlement: "WEIGHT",
        lines: [
          {
            name: "Ring 21k",
            categoryId: "clcategory123",
            karatId: "clkarat21",
            grossWeight: 5.25,
            makingCost: 18,
            makingCharge: 35,
          },
        ],
      }),
      responses: { 201: ok(ref("Purchase"), "Created"), ...errors(401, 403, 409, 422) },
    },
  },
  "/purchases/{id}": {
    parameters: [pathId("Purchase id, number (12) or PUR-000012")],
    get: {
      tags: ["Purchases"],
      operationId: "getPurchase",
      summary: "Get a purchase invoice",
      ...perm("purchases.view"),
      responses: { 200: ok(ref("Purchase")), ...errors(401, 403, 404) },
    },
  },
  "/purchases/{id}/cancel": {
    parameters: [pathId("Purchase id, number or PUR-000012")],
    post: {
      tags: ["Purchases"],
      operationId: "cancelPurchase",
      summary: "Cancel a purchase invoice (only while all its pieces are still in stock)",
      ...perm("purchases.cancel"),
      requestBody: cancelBody,
      responses: { 200: ok(ref("Purchase")), ...errors(401, 403, 404, 409, 422) },
    },
  },
  "/scrap/prices": {
    get: {
      tags: ["Scrap gold"],
      operationId: "listScrapPrices",
      summary: "Today's scrap buy price per gram for each karat",
      ...perm("scrap.buy", "scrap.view"),
      responses: {
        200: ok({
          type: "array",
          items: {
            type: "object",
            properties: {
              karatId: { type: "string" },
              karat: { type: "string", example: "21" },
              purity: { type: "number", example: 0.875 },
              buyPricePerGram: { ...nullable("number"), example: 355 },
            },
          },
        }),
        ...errors(401, 403),
      },
    },
  },
  "/scrap/purchases": {
    get: {
      tags: ["Scrap gold"],
      operationId: "listScrapPurchases",
      summary: "List scrap purchase receipts",
      description:
        "**Required permission:** `scrap.view`, or `scrap.buy` to see only receipts created by this key's owner.",
      parameters: [
        ...page,
        { name: "idNumber", in: "query", schema: { type: "string" }, description: "Seller ID number" },
        { name: "status", in: "query", schema: { enum: ["ACTIVE", "CANCELLED"] } },
      ],
      responses: { 200: list("ScrapPurchase"), ...errors(401, 403, 422) },
    },
    post: {
      tags: ["Scrap gold"],
      operationId: "createScrapPurchase",
      summary: "Buy scrap gold from a customer",
      description: [
        "**Required permission:** `scrap.buy`",
        "",
        "The seller's ID number is mandatory. Lines are priced at today's scrap buy price;",
        "sending a different `pricePerGram` also needs `scrap.price_override`. No VAT applies.",
      ].join("\n"),
      requestBody: body(CreateScrapInput, {
        customerName: "Fahad",
        customerIdNumber: "1012345678",
        customerPhone: "0551112222",
        warehouseId: "clwarehouse123",
        lines: [{ karatId: "clkarat21", grossWeight: 12.4, stoneWeight: 0.4, description: "Old bracelet" }],
      }),
      responses: { 201: ok(ref("ScrapPurchase"), "Created"), ...errors(401, 403, 422) },
    },
  },
  "/scrap/purchases/{id}": {
    parameters: [pathId("Receipt id, number or SCR-000007")],
    get: {
      tags: ["Scrap gold"],
      operationId: "getScrapPurchase",
      summary: "Get a scrap purchase receipt",
      ...perm("scrap.view", "scrap.buy"),
      responses: { 200: ok(ref("ScrapPurchase")), ...errors(401, 403, 404) },
    },
  },
  "/scrap/purchases/{id}/cancel": {
    parameters: [pathId("Receipt id, number or SCR-000007")],
    post: {
      tags: ["Scrap gold"],
      operationId: "cancelScrapPurchase",
      summary: "Cancel a scrap receipt (its weight must still be in scrap stock)",
      ...perm("scrap.cancel"),
      requestBody: cancelBody,
      responses: { 200: ok(ref("ScrapPurchase")), ...errors(401, 403, 404, 409, 422) },
    },
  },
  "/scrap/stock": {
    get: {
      tags: ["Scrap gold"],
      operationId: "scrapStock",
      summary: "Scrap gold on hand per warehouse and karat",
      ...perm("scrap.view", "scrap.dispose"),
      responses: {
        200: ok({
          type: "array",
          items: {
            type: "object",
            properties: {
              warehouse: ref("Warehouse"),
              karat: { type: "object", properties: { id: { type: "string" }, name: { type: "string" } } },
              weight,
              pureWeight: pure,
            },
          },
        }),
        ...errors(401, 403),
      },
    },
  },
  "/scrap/disposals": {
    get: {
      tags: ["Scrap gold"],
      operationId: "listDisposals",
      summary: "Recent scrap disposals",
      ...perm("scrap.view", "scrap.dispose"),
      responses: { 200: ok({ type: "array", items: ref("ScrapDisposal") }), ...errors(401, 403) },
    },
    post: {
      tags: ["Scrap gold"],
      operationId: "disposeScrap",
      summary: "Send scrap to a supplier (credits their gold balance) or to the refinery",
      ...perm("scrap.dispose"),
      requestBody: body(DisposeInput, {
        warehouseId: "clwarehouse123",
        supplierId: "clsupplier123",
        lines: [{ karatId: "clkarat21", weight: 40 }],
      }),
      responses: { 201: ok(ref("ScrapDisposal"), "Created"), ...errors(401, 403, 409, 422) },
    },
  },
};

const docState = {
  status: { enum: ["ACTIVE", "CANCELLED"] },
  createdAt: { type: "string", format: "date-time" },
  cancelledAt: { ...nullable("string"), format: "date-time" },
  cancelReason: nullable("string"),
};

export const purchaseSchemas = {
  Supplier: {
    type: "object",
    properties: {
      id: { type: "string" },
      name: { type: "string" },
      phone: nullable("string"),
      vatNumber: nullable("string"),
      crNumber: nullable("string"),
      address: nullable("string"),
      active: { type: "boolean" },
      balance: {
        type: "object",
        description: "Positive = owed to the supplier; negative = paid in advance",
        properties: { cash: money, gold: pure, goldValue: { ...money, description: "Book value of owed gold" } },
      },
      code: { type: "integer" },
      purchaseCount: { type: "integer" },
    },
  },
  Purchase: {
    type: "object",
    properties: {
      id: { type: "string" },
      purchaseNo: { type: "string", example: "PUR-000012" },
      supplier: { type: "object", properties: { id: { type: "string" }, name: { type: "string" } } },
      supplierRef: nullable("string"),
      warehouse: ref("Warehouse"),
      settlement: { enum: ["CASH", "WEIGHT"] },
      goldValue: money,
      makingValue: money,
      stonesValue: money,
      subtotal: money,
      vatAmount: money,
      total: money,
      cashDue: money,
      goldDue: pure,
      totalWeight: weight,
      ...docState,
      lines: {
        type: "array",
        items: {
          type: "object",
          properties: {
            itemId: { type: "string" },
            itemStatus: { type: "string" },
            barcode: { type: "string" },
            description: { type: "string" },
            karat: { type: "string" },
            netWeight: weight,
            pureWeight: pure,
            pricePerGram: money,
            makingCost: money,
            goldValue: money,
            makingValue: money,
            stonesValue: money,
            vatAmount: money,
            total: money,
          },
        },
      },
    },
  },
  ScrapPurchase: {
    type: "object",
    properties: {
      id: { type: "string" },
      scrapNo: { type: "string", example: "SCR-000007" },
      customer: {
        type: "object",
        properties: { name: { type: "string" }, phone: nullable("string"), idNumber: { type: "string" } },
      },
      warehouse: ref("Warehouse"),
      paymentMethod: { enum: ["CASH", "CARD", "TRANSFER"] },
      totalWeight: weight,
      total: money,
      ...docState,
      lines: {
        type: "array",
        items: {
          type: "object",
          properties: {
            karat: { type: "string" },
            description: nullable("string"),
            grossWeight: weight,
            stoneWeight: weight,
            netWeight: weight,
            pureWeight: pure,
            pricePerGram: money,
            listPrice: { ...money, description: "Today's approved price when bought" },
            total: money,
          },
        },
      },
    },
  },
  ScrapDisposal: {
    type: "object",
    properties: {
      id: { type: "string" },
      disposalNo: { type: "string", example: "SCD-000003" },
      warehouse: ref("Warehouse"),
      supplier: { type: ["object", "null"], properties: { id: { type: "string" }, name: { type: "string" } } },
      totalWeight: weight,
      pureWeight: pure,
      note: nullable("string"),
      createdAt: { type: "string", format: "date-time" },
      lines: {
        type: "array",
        items: { type: "object", properties: { karat: { type: "string" }, weight, pureWeight: pure } },
      },
    },
  },
};
