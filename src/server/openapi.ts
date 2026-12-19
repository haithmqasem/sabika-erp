import { ALL_PERMISSIONS } from "@/lib/permissions";
import { UpdatePricesInput } from "./services/prices";
import { CreateItemInput, UpdateItemInput } from "./services/items";
import { CreateInvoiceInput } from "./services/sales";
import { body, errors, list, money, ok, page, pathId, perm, ref, weight } from "./openapi-helpers";
import { CustomerInput } from "./services/customers";
import { financePaths, financeSchemas, financeTags } from "./openapi-finance";
import { purchasePaths, purchaseSchemas, purchaseTags } from "./openapi-purchases";

export function buildOpenApi(serverUrl: string) {
  return {
    openapi: "3.1.0",
    info: {
      title: "Sabika ERP API",
      version: "1.0.0",
      description: [
        "REST API for integrating Sabika with e-commerce platforms, accounting systems and other services.",
        "",
        "## Authentication",
        "Create a key in **Administration → API keys** and send it as a bearer token:",
        "```\nAuthorization: Bearer sbk_xxxxxxxx\n```",
        "Each key is tied to a role, and only has that role's permissions. A missing permission returns `403`.",
        "",
        "## Conventions",
        "- Amounts are in SAR, weights in grams, timestamps in ISO-8601 UTC.",
        "- Lists use cursor pagination: pass `nextCursor` as `cursor`.",
        '- Errors always look like `{ "error": { "code": "...", "message": "..." } }`.',
        "- Send an `Idempotency-Key` header when creating invoices so retries never create duplicates.",
        "- Rate limit: 120 requests per minute per key (`429` when exceeded).",
        "- Every response carries `X-Request-Id`. Include it when reporting a problem.",
      ].join("\n"),
    },
    servers: [{ url: `${serverUrl}/api/v1` }],
    security: [{ bearer: [] }],
    tags: [
      { name: "Account", description: "Check the key and what it can do" },
      { name: "Gold prices", description: "Daily price per gram for each karat" },
      { name: "Items", description: "Individual gold pieces tracked by barcode" },
      { name: "Warehouses", description: "Branches and storage locations" },
      { name: "Invoices", description: "Sales, returns and cancellations" },
      { name: "Customers", description: "Customers and their purchase totals" },
      ...purchaseTags,
      ...financeTags,
    ],
    paths: {
      "/me": {
        get: {
          tags: ["Account"],
          operationId: "getMe",
          summary: "Current key and its permissions",
          responses: { 200: ok(ref("Me")), ...errors(401) },
        },
      },
      "/gold-prices": {
        get: {
          tags: ["Gold prices"],
          operationId: "listGoldPrices",
          summary: "Current price per gram for each karat",
          ...perm("prices.view"),
          responses: { 200: ok({ type: "array", items: ref("GoldPrice") }), ...errors(401, 403) },
        },
        post: {
          tags: ["Gold prices"],
          operationId: "updateGoldPrices",
          summary: "Update prices (e.g. from a market feed)",
          ...perm("prices.update"),
          requestBody: body(UpdatePricesInput, {
            prices: [
              { karat: "24", pricePerGram: 420.5 },
              { karat: "21", pricePerGram: 367.95 },
            ],
          }),
          responses: { 200: ok({ type: "array", items: ref("GoldPrice") }), ...errors(401, 403, 404, 422) },
        },
      },
      "/warehouses": {
        get: {
          tags: ["Warehouses"],
          operationId: "listWarehouses",
          summary: "List warehouses with stock totals",
          ...perm("warehouses.view"),
          responses: { 200: ok({ type: "array", items: ref("Warehouse") }), ...errors(401, 403) },
        },
      },
      "/items": {
        get: {
          tags: ["Items"],
          operationId: "listItems",
          summary: "List items",
          ...perm("items.view"),
          parameters: [
            ...page,
            { name: "q", in: "query", schema: { type: "string" }, description: "Search barcode or name" },
            {
              name: "status",
              in: "query",
              schema: { enum: ["IN_STOCK", "SOLD", "RESERVED", "SCRAPPED", "ALL"], default: "IN_STOCK" },
            },
            { name: "warehouseId", in: "query", schema: { type: "string" } },
            { name: "karatId", in: "query", schema: { type: "string" } },
          ],
          responses: { 200: list("Item"), ...errors(401, 403, 422) },
        },
        post: {
          tags: ["Items"],
          operationId: "createItem",
          summary: "Add an item to stock",
          ...perm("items.create"),
          requestBody: body(CreateItemInput),
          responses: { 201: ok(ref("Item"), "Created"), ...errors(401, 403, 409, 422) },
        },
      },
      "/items/{id}": {
        parameters: [pathId("Item id or barcode")],
        get: {
          tags: ["Items"],
          operationId: "getItem",
          summary: "Get an item",
          ...perm("items.view"),
          responses: { 200: ok(ref("Item")), ...errors(401, 403, 404) },
        },
        patch: {
          tags: ["Items"],
          operationId: "updateItem",
          summary: "Update an item (in stock only)",
          description:
            "**Required permission:** `items.edit`. Changing karat, weights, making charge, stones value or cost also requires `items.edit_pricing`.",
          requestBody: body(UpdateItemInput),
          responses: { 200: ok(ref("Item")), ...errors(401, 403, 404, 409, 422) },
        },
        delete: {
          tags: ["Items"],
          operationId: "deleteItem",
          summary: "Delete an item that was never sold",
          ...perm("items.delete"),
          responses: { 204: { description: "Deleted" }, ...errors(401, 403, 404, 409) },
        },
      },
      "/items/{id}/transfer": {
        parameters: [pathId("Item id or barcode")],
        post: {
          tags: ["Items"],
          operationId: "transferItem",
          summary: "Move an item to another warehouse",
          ...perm("items.transfer"),
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["warehouseId"],
                  properties: { warehouseId: { type: "string" }, note: { type: "string" } },
                },
              },
            },
          },
          responses: { 200: ok(ref("Item")), ...errors(401, 403, 404, 409, 422) },
        },
      },
      "/items/{id}/quote": {
        parameters: [pathId("Item barcode")],
        get: {
          tags: ["Items"],
          operationId: "quoteItem",
          summary: "Selling price at today's gold rate, incl. VAT",
          ...perm("sales.create"),
          responses: { 200: ok(ref("Quote")), ...errors(401, 403, 404, 409) },
        },
      },
      "/invoices": {
        get: {
          tags: ["Invoices"],
          operationId: "listInvoices",
          summary: "List invoices",
          description:
            "**Required permission:** `sales.view_all`, or `sales.view_own` to see only invoices created by this key's owner.",
          parameters: [
            ...page,
            { name: "from", in: "query", schema: { type: "string", format: "date-time" } },
            { name: "to", in: "query", schema: { type: "string", format: "date-time" } },
            { name: "status", in: "query", schema: { enum: ["ACTIVE", "CANCELLED"] } },
          ],
          responses: { 200: list("Invoice"), ...errors(401, 403, 422) },
        },
        post: {
          tags: ["Invoices"],
          operationId: "createInvoice",
          summary: "Create a sales invoice",
          description: [
            "**Required permission:** `sales.create` (and `sales.discount` for any discount, capped by the role's max discount).",
            "",
            "Prices are always computed by Sabika at the current gold rate; the request only names the items.",
            "Items can be referenced by `barcode` or `itemId`.",
          ].join("\n"),
          parameters: [
            {
              name: "Idempotency-Key",
              in: "header",
              schema: { type: "string", minLength: 8, maxLength: 100 },
              description:
                "Unique value per order. Repeating it returns the original invoice instead of creating another.",
            },
          ],
          requestBody: body(CreateInvoiceInput, {
            lines: [{ barcode: "SB26000002", discount: 0 }],
            customerName: "Ahmed",
            customerPhone: "0500000000",
            paymentMethod: "CARD",
          }),
          responses: {
            201: ok(ref("Invoice"), "Created"),
            200: ok(ref("Invoice"), "Replayed: same Idempotency-Key, original invoice returned"),
            ...errors(401, 403, 404, 409, 422),
          },
        },
      },
      "/invoices/{id}": {
        parameters: [pathId("Invoice id, number (42) or INV-000042")],
        get: {
          tags: ["Invoices"],
          operationId: "getInvoice",
          summary: "Get an invoice",
          ...perm("sales.view_all", "sales.view_own"),
          responses: { 200: ok(ref("Invoice")), ...errors(401, 403, 404) },
        },
      },
      "/invoices/{id}/returns": {
        parameters: [pathId("Invoice id or number")],
        post: {
          tags: ["Invoices"],
          operationId: "createReturn",
          summary: "Return some lines of an invoice",
          ...perm("sales.return"),
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["lineIds"],
                  properties: { lineIds: { type: "array", items: { type: "string" } }, reason: { type: "string" } },
                },
              },
            },
          },
          responses: { 201: ok(ref("Invoice")), ...errors(401, 403, 404, 409, 422) },
        },
      },
      "/invoices/{id}/cancel": {
        parameters: [pathId("Invoice id or number")],
        post: {
          tags: ["Invoices"],
          operationId: "cancelInvoice",
          summary: "Cancel an invoice and return its items to stock",
          ...perm("sales.cancel"),
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: { type: "object", required: ["reason"], properties: { reason: { type: "string" } } },
              },
            },
          },
          responses: { 200: ok(ref("Invoice")), ...errors(401, 403, 404, 409, 422) },
        },
      },
      ...purchasePaths,
      ...financePaths,
      "/customers": {
        get: {
          tags: ["Customers"],
          operationId: "listCustomers",
          summary: "List customers with purchase totals",
          ...perm("customers.view"),
          parameters: [
            { name: "q", in: "query", schema: { type: "string" }, description: "Search name, phone or number" },
            { name: "activeOnly", in: "query", schema: { type: "boolean" } },
          ],
          responses: { 200: ok({ type: "array", items: ref("Customer") }), ...errors(401, 403) },
        },
        post: {
          tags: ["Customers"],
          operationId: "createCustomer",
          summary: "Add a customer (credit limit 0 = unlimited)",
          ...perm("customers.manage"),
          requestBody: body(CustomerInput, { name: "Sara Ahmed", phone: "0551234567", creditLimit: 5000 }),
          responses: { 201: ok(ref("Customer"), "Created"), ...errors(401, 403, 409, 422) },
        },
      },
    },
    components: {
      securitySchemes: { bearer: { type: "http", scheme: "bearer", description: "API key starting with `sbk_`" } },
      responses: Object.fromEntries(
        [
          [401, "Missing, invalid, expired or revoked API key"],
          [403, "The key's role lacks the required permission"],
          [404, "Not found"],
          [409, "Conflict with current state (e.g. item already sold, invoice already cancelled)"],
          [422, "Validation failed; `details.field` names the field"],
        ].map(([c, d]) => [`E${c}`, { description: d, content: { "application/json": { schema: ref("Error") } } }]),
      ),
      schemas: {
        Error: {
          type: "object",
          properties: {
            error: {
              type: "object",
              properties: {
                code: { type: "string", example: "notInStock" },
                message: { type: "string", example: "This item is not available for sale (status: SOLD)" },
                details: { type: "object", additionalProperties: { type: "string" } },
              },
            },
          },
        },
        Me: {
          type: "object",
          properties: {
            name: { type: "string" },
            role: { type: "string" },
            maxDiscountPct: { type: "number" },
            permissions: { type: "array", items: { enum: ALL_PERMISSIONS } },
          },
        },
        GoldPrice: {
          type: "object",
          properties: {
            karatId: { type: "string" },
            karat: { type: "string", example: "21" },
            purity: { type: "number", example: 0.875 },
            pricePerGram: { type: ["number", "null"], example: 367.95 },
            buyPricePerGram: {
              type: ["number", "null"],
              example: 355,
              description: "Price per gram paid when buying scrap (used) gold",
            },
            effectiveAt: { type: ["string", "null"], format: "date-time" },
          },
        },
        Warehouse: {
          type: "object",
          properties: {
            id: { type: "string" },
            code: { type: "string", example: "MAIN" },
            name: { type: "string" },
            location: { type: ["string", "null"] },
            itemCount: { type: "integer" },
            grossWeight: weight,
          },
        },
        Item: {
          type: "object",
          properties: {
            id: { type: "string" },
            barcode: { type: "string", example: "SB26000002" },
            name: { type: "string" },
            status: { enum: ["IN_STOCK", "SOLD", "RESERVED", "SCRAPPED"] },
            category: {
              type: "object",
              properties: {
                id: { type: "string" },
                name: { type: "string" },
                nameEn: { type: ["string", "null"] },
                zeroRated: { type: "boolean" },
              },
            },
            karat: {
              type: "object",
              properties: { id: { type: "string" }, name: { type: "string" }, purity: { type: "number" } },
            },
            warehouse: {
              type: "object",
              properties: { id: { type: "string" }, code: { type: "string" }, name: { type: "string" } },
            },
            grossWeight: weight,
            stoneWeight: weight,
            netWeight: weight,
            makingCharge: { type: "number", description: "Per gram" },
            stonesValue: money,
            costPrice: { type: ["number", "null"], description: "null unless the key has `items.view_cost`" },
            notes: { type: ["string", "null"] },
            createdAt: { type: "string", format: "date-time" },
            updatedAt: { type: "string", format: "date-time" },
          },
        },
        Quote: {
          type: "object",
          properties: {
            itemId: { type: "string" },
            barcode: { type: "string" },
            name: { type: "string" },
            karat: { type: "string" },
            netWeight: weight,
            pricePerGram: money,
            goldValue: money,
            making: money,
            stonesValue: money,
            vatRate: { type: "number", example: 0.15 },
            subtotal: money,
            vat: money,
            total: money,
            maxDiscount: { ...money, description: "Largest discount this key may give on this item" },
          },
        },
        Invoice: {
          type: "object",
          properties: {
            id: { type: "string" },
            number: { type: "integer", example: 42 },
            invoiceNo: { type: "string", example: "INV-000042" },
            uuid: { type: "string", format: "uuid" },
            status: { enum: ["ACTIVE", "CANCELLED"] },
            source: { enum: ["POS", "API"] },
            createdAt: { type: "string", format: "date-time" },
            customer: {
              type: "object",
              properties: {
                id: { type: ["string", "null"] },
                name: { type: ["string", "null"] },
                phone: { type: ["string", "null"] },
              },
            },
            paymentMethod: { enum: ["CASH", "CARD", "TRANSFER"] },
            subtotal: money,
            discount: money,
            vatAmount: money,
            total: money,
            lines: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  id: { type: "string" },
                  itemId: { type: "string" },
                  barcode: { type: "string" },
                  description: { type: "string" },
                  karat: { type: "string" },
                  netWeight: weight,
                  pricePerGram: money,
                  goldValue: money,
                  makingValue: money,
                  stonesValue: money,
                  discount: money,
                  taxable: money,
                  vatRate: { type: "number" },
                  vatAmount: money,
                  total: money,
                  returned: { type: "boolean" },
                },
              },
            },
            returns: {
              type: "array",
              items: {
                type: "object",
                properties: {
                  id: { type: "string" },
                  returnNo: { type: "string", example: "RET-000001" },
                  total: money,
                  reason: { type: ["string", "null"] },
                  lineIds: { type: "array", items: { type: "string" } },
                  createdAt: { type: "string", format: "date-time" },
                },
              },
            },
            cancelledAt: { type: ["string", "null"], format: "date-time" },
            cancelReason: { type: ["string", "null"] },
          },
        },
        ...purchaseSchemas,
        ...financeSchemas,
        Customer: {
          type: "object",
          properties: {
            id: { type: "string" },
            name: { type: "string" },
            code: { type: "integer" },
            phone: { type: ["string", "null"] },
            vatNumber: { type: ["string", "null"] },
            creditLimit: { ...money, description: "0 = unlimited" },
            active: { type: "boolean" },
            balance: { ...money, description: "Receivable balance from the ledger (positive = owes us)" },
            invoiceCount: { type: "integer" },
            totalSpent: money,
          },
        },
      },
    },
  };
}
