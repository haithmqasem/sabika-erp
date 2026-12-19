/** مواصفات OpenAPI للمالية: الدليل والقيود والسندات والعملاء والتقارير والإعدادات */
import { body, errors, list, money, ok, page, pathId, perm, ref } from "./openapi-helpers";
import { AccountInput, AccountUpdate } from "./services/accounts";
import { CustomerInput } from "./services/customers";
import { JournalInput } from "./services/journal";
import { PurchaseReturnBody } from "./services/purchases";
import { VoucherInput } from "./services/vouchers";
import { ReasonBody } from "./validate";

const nullable = (type: string) => ({ type: [type, "null"] });
const named = { type: "object", properties: { id: { type: "string" }, name: { type: "string" } } };
const date = (name: string, description?: string) => ({
  name,
  in: "query",
  schema: { type: "string", format: "date" },
  ...(description ? { description } : {}),
});
const period = [date("from"), date("to"), { name: "branchId", in: "query", schema: { type: "string" } }];
const obj = { type: "object", additionalProperties: true };

export const financeTags = [
  { name: "Accounting", description: "Chart of accounts (5 roots) and the double-entry general ledger" },
  { name: "Vouchers", description: "Receipt and payment vouchers, each posted to the ledger" },
  { name: "Reports", description: "Financial statements and receivables/payables aging" },
  { name: "Settings", description: "Branches, cash boxes and banks" },
];

const reportNames = [
  "trial-balance",
  "income-statement",
  "balance-sheet",
  "cash-flow",
  "vat",
  "account-statement",
  "customers-aging",
  "suppliers-aging",
];

export const financePaths = {
  "/customers/{id}": {
    parameters: [pathId("Customer id")],
    get: {
      tags: ["Customers"],
      operationId: "getCustomer",
      summary: "Get a customer",
      ...perm("customers.view"),
      responses: { 200: ok(ref("Customer")), ...errors(401, 403, 404) },
    },
    patch: {
      tags: ["Customers"],
      operationId: "updateCustomer",
      summary: "Update a customer (send only the fields to change)",
      ...perm("customers.manage"),
      requestBody: body(CustomerInput.partial(), { creditLimit: 20000 }),
      responses: { 200: ok(ref("Customer")), ...errors(401, 403, 404, 409, 422) },
    },
  },
  "/customers/{id}/statement": {
    parameters: [pathId("Customer id"), date("from"), date("to")],
    get: {
      tags: ["Customers"],
      operationId: "customerStatement",
      summary: "Receivables statement from the general ledger with running balance",
      ...perm("customers.view", "reports.customers"),
      responses: { 200: ok(obj), ...errors(401, 403, 404) },
    },
  },
  "/purchases/{id}/returns": {
    parameters: [pathId("Purchase id")],
    post: {
      tags: ["Purchases"],
      operationId: "returnPurchase",
      summary: "Return in-stock pieces of a purchase to the supplier (reverses their share of the entry)",
      ...perm("purchases.return"),
      requestBody: body(PurchaseReturnBody, { lineIds: ["cl..."], reason: "Defective clasp" }),
      responses: { 201: ok(ref("Purchase"), "Created"), ...errors(401, 403, 404, 409, 422) },
    },
  },
  "/accounts": {
    get: {
      tags: ["Accounting"],
      operationId: "listAccounts",
      summary: "Chart of accounts (flat list, ordered by code; use parentId to build the tree)",
      ...perm("accounts.view"),
      responses: { 200: ok({ type: "array", items: ref("Account") }), ...errors(401, 403) },
    },
    post: {
      tags: ["Accounting"],
      operationId: "createAccount",
      summary: "Add an account under a group account (type is inherited; code generated when omitted)",
      ...perm("accounts.manage"),
      requestBody: body(AccountInput, { parentId: "acc_52", name: "Rent", nameEn: "Rent" }),
      responses: { 201: ok(ref("Account"), "Created"), ...errors(401, 403, 404, 409, 422) },
    },
  },
  "/accounts/{id}": {
    parameters: [pathId("Account id")],
    patch: {
      tags: ["Accounting"],
      operationId: "updateAccount",
      summary: "Rename or deactivate an account; shape changes are refused once it has entries",
      ...perm("accounts.manage"),
      requestBody: body(AccountUpdate, { active: false }),
      responses: { 200: ok(ref("Account")), ...errors(401, 403, 404, 409, 422) },
    },
  },
  "/journal": {
    get: {
      tags: ["Accounting"],
      operationId: "listJournal",
      summary: "Journal entries, newest first",
      ...perm("journal.view"),
      parameters: [
        ...page,
        { name: "source", in: "query", schema: { type: "string", example: "SALE" } },
        { name: "accountId", in: "query", schema: { type: "string" } },
        { name: "q", in: "query", schema: { type: "string" } },
        ...period,
      ],
      responses: { 200: list("JournalEntry"), ...errors(401, 403) },
    },
    post: {
      tags: ["Accounting"],
      operationId: "createJournal",
      summary: "Post a manual or opening-balance entry (must balance)",
      ...perm("journal.create"),
      requestBody: body(JournalInput, {
        kind: "OPENING",
        description: "Opening balances",
        lines: [
          { accountId: "acc_110101", debit: 10000, cashBoxId: "cb_main" },
          { accountId: "acc_3101", credit: 10000 },
        ],
      }),
      responses: { 201: ok(ref("JournalEntry"), "Created"), ...errors(401, 403, 404, 422) },
    },
  },
  "/journal/{id}": {
    parameters: [pathId("Entry id or number")],
    get: {
      tags: ["Accounting"],
      operationId: "getJournal",
      summary: "Get an entry with its lines",
      ...perm("journal.view"),
      responses: { 200: ok(ref("JournalEntry")), ...errors(401, 403, 404) },
    },
  },
  "/journal/{id}/reverse": {
    parameters: [pathId("Entry id")],
    post: {
      tags: ["Accounting"],
      operationId: "reverseJournal",
      summary: "Reverse a manual/opening entry with a mirror entry (posted entries are never deleted)",
      ...perm("journal.reverse"),
      requestBody: body(ReasonBody, { reason: "Wrong account" }),
      responses: { 201: ok(ref("JournalEntry"), "Created"), ...errors(401, 403, 404, 409, 422) },
    },
  },
  "/vouchers": {
    get: {
      tags: ["Vouchers"],
      operationId: "listVouchers",
      summary: "Receipt and payment vouchers",
      ...perm("vouchers.view"),
      parameters: [
        ...page,
        { name: "type", in: "query", schema: { enum: ["RECEIPT", "PAYMENT"] } },
        { name: "status", in: "query", schema: { enum: ["ACTIVE", "CANCELLED"] } },
        { name: "customerId", in: "query", schema: { type: "string" } },
        { name: "supplierId", in: "query", schema: { type: "string" } },
        date("from"),
        date("to"),
      ],
      responses: { 200: list("Voucher"), ...errors(401, 403) },
    },
    post: {
      tags: ["Vouchers"],
      operationId: "createVoucher",
      summary: "Create a receipt or payment voucher; exactly one party (customer, supplier or account)",
      ...perm("vouchers.receipt", "vouchers.payment"),
      requestBody: body(VoucherInput, {
        type: "RECEIPT",
        amount: 1500,
        method: "CASH",
        customerId: "cl...",
        description: "Collection on account",
      }),
      responses: { 201: ok(ref("Voucher"), "Created"), ...errors(401, 403, 404, 409, 422) },
    },
  },
  "/vouchers/{id}": {
    parameters: [pathId("Voucher id")],
    get: {
      tags: ["Vouchers"],
      operationId: "getVoucher",
      summary: "Get a voucher",
      ...perm("vouchers.view"),
      responses: { 200: ok(ref("Voucher")), ...errors(401, 403, 404) },
    },
  },
  "/vouchers/{id}/cancel": {
    parameters: [pathId("Voucher id")],
    post: {
      tags: ["Vouchers"],
      operationId: "cancelVoucher",
      summary: "Cancel a voucher (its entry is reversed)",
      ...perm("vouchers.cancel"),
      requestBody: body(ReasonBody, { reason: "Duplicate" }),
      responses: { 200: ok(ref("Voucher")), ...errors(401, 403, 404, 409, 422) },
    },
  },
  "/reports/{report}": {
    parameters: [
      { name: "report", in: "path", required: true, schema: { enum: reportNames } },
      ...period,
      date("asOf", "balance-sheet and aging"),
      { name: "accountId", in: "query", schema: { type: "string" }, description: "account-statement" },
      { name: "nonZero", in: "query", schema: { type: "boolean", default: true }, description: "aging reports" },
    ],
    get: {
      tags: ["Reports"],
      operationId: "getReport",
      summary: "Financial statements and aging, same figures as the screens",
      ...perm("reports.financial", "reports.vat", "reports.customers", "reports.suppliers"),
      responses: { 200: ok(obj), ...errors(401, 403, 404, 422) },
    },
  },
  ...Object.fromEntries(
    (
      [
        ["/branches", "listBranches", "Branches with default cash box and bank"],
        ["/cash-boxes", "listCashBoxes", "Cash boxes (analytical dimension on a chart account)"],
        ["/banks", "listBanks", "Banks, each with its own sub-account in the chart"],
      ] as const
    ).map(([path, operationId, summary]) => [
      path,
      {
        get: {
          tags: ["Settings"],
          operationId,
          summary,
          ...perm("settings.view"),
          responses: { 200: ok({ type: "array", items: obj }), ...errors(401, 403) },
        },
      },
    ]),
  ),
};

export const financeSchemas = {
  Account: {
    type: "object",
    properties: {
      id: { type: "string" },
      code: { type: "string", example: "110101" },
      name: { type: "string" },
      nameEn: nullable("string"),
      type: { enum: ["ASSET", "LIABILITY", "EQUITY", "REVENUE", "EXPENSE"] },
      parentId: nullable("string"),
      level: { type: "integer" },
      isGroup: { type: "boolean", description: "Group accounts only total their children; no posting" },
      systemKey: { ...nullable("string"), description: "Set on accounts used by automatic postings" },
      cashFlow: { ...nullable("string"), enum: ["OPERATING", "INVESTING", "FINANCING", null] },
      active: { type: "boolean" },
    },
  },
  JournalEntry: {
    type: "object",
    properties: {
      id: { type: "string" },
      number: { type: "integer" },
      date: { type: "string", format: "date-time" },
      source: { type: "string", example: "SALE", description: "The operation that produced the entry" },
      sourceId: { ...nullable("string"), description: "Id of the source document" },
      reference: nullable("string"),
      description: { type: "string" },
      total: money,
      branch: named,
      reversedBy: { ...obj, nullable: true },
      reverses: { ...obj, nullable: true },
      lines: {
        type: "array",
        items: {
          type: "object",
          properties: {
            account: obj,
            debit: money,
            credit: money,
            weight: { type: "number", description: "Pure gold grams (owed-gold account only)" },
            description: nullable("string"),
            customer: { ...named, nullable: true },
            supplier: { ...named, nullable: true },
            cashBox: { ...named, nullable: true },
            bank: { ...named, nullable: true },
          },
        },
      },
    },
  },
  Voucher: {
    type: "object",
    properties: {
      id: { type: "string" },
      type: { enum: ["RECEIPT", "PAYMENT"] },
      number: { type: "integer" },
      voucherNo: { type: "string", example: "RV-000012" },
      date: { type: "string", format: "date-time" },
      amount: money,
      status: { enum: ["ACTIVE", "CANCELLED"] },
      partyName: nullable("string"),
      customer: { ...named, nullable: true },
      supplier: { ...named, nullable: true },
      account: { ...obj, nullable: true },
      cashBox: { ...named, nullable: true },
      bank: { ...named, nullable: true },
      description: { type: "string" },
      reference: nullable("string"),
    },
  },
};
