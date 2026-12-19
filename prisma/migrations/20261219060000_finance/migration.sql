-- CreateEnum
CREATE TYPE "GoldSettlementKind" AS ENUM ('SCRAP', 'FIX', 'LEGACY');

-- CreateEnum
CREATE TYPE "AccountType" AS ENUM ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE');

-- CreateEnum
CREATE TYPE "CashFlowCategory" AS ENUM ('OPERATING', 'INVESTING', 'FINANCING');

-- CreateEnum
CREATE TYPE "JournalSource" AS ENUM ('MANUAL', 'OPENING', 'SALE', 'SALE_RETURN', 'SALE_CANCEL', 'PURCHASE', 'PURCHASE_RETURN', 'PURCHASE_CANCEL', 'SCRAP_PURCHASE', 'SCRAP_CANCEL', 'SCRAP_DISPOSAL', 'GOLD_FIX', 'RECEIPT', 'PAYMENT', 'VOUCHER_CANCEL', 'REVERSAL');

-- CreateEnum
CREATE TYPE "VoucherType" AS ENUM ('RECEIPT', 'PAYMENT');

-- AlterEnum
ALTER TYPE "PaymentMethod" ADD VALUE 'CREDIT';

-- AlterTable
ALTER TABLE "Customer" ADD COLUMN     "active" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "address" TEXT,
ADD COLUMN     "code" SERIAL NOT NULL,
ADD COLUMN     "creditLimit" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "email" TEXT,
ADD COLUMN     "idNumber" TEXT,
ADD COLUMN     "notes" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "SalesInvoice" ADD COLUMN     "branchId" TEXT;

-- AlterTable
ALTER TABLE "SalesInvoiceLine" ADD COLUMN     "cost" DECIMAL(12,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "ScrapMovement" ADD COLUMN     "value" DECIMAL(12,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "ScrapPurchase" ADD COLUMN     "branchId" TEXT;

-- AlterTable
ALTER TABLE "Supplier" ADD COLUMN     "code" SERIAL NOT NULL;

-- AlterTable
ALTER TABLE "SupplierPayment" ADD COLUMN     "kind" "GoldSettlementKind" NOT NULL DEFAULT 'LEGACY',
ADD COLUMN     "rate" DECIMAL(12,2);

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "branchId" TEXT;

-- AlterTable
ALTER TABLE "Warehouse" ADD COLUMN     "branchId" TEXT;

-- CreateTable
CREATE TABLE "Branch" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "phone" TEXT,
    "isMain" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "defaultCashBoxId" TEXT,
    "defaultBankId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Branch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CashBox" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "branchId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CashBox_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Bank" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "accountNumber" TEXT,
    "iban" TEXT,
    "branchId" TEXT,
    "accountId" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Bank_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Account" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameEn" TEXT,
    "type" "AccountType" NOT NULL,
    "parentId" TEXT,
    "level" INTEGER NOT NULL DEFAULT 1,
    "isGroup" BOOLEAN NOT NULL DEFAULT false,
    "systemKey" TEXT,
    "cashFlow" "CashFlowCategory" NOT NULL DEFAULT 'OPERATING',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Account_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JournalEntry" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "source" "JournalSource" NOT NULL,
    "sourceId" TEXT,
    "reference" TEXT,
    "description" TEXT NOT NULL,
    "branchId" TEXT,
    "reversedById" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JournalEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JournalLine" (
    "id" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "debit" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "credit" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "description" TEXT,
    "date" TIMESTAMP(3) NOT NULL,
    "branchId" TEXT,
    "cashBoxId" TEXT,
    "bankId" TEXT,
    "customerId" TEXT,
    "supplierId" TEXT,

    CONSTRAINT "JournalLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Voucher" (
    "id" TEXT NOT NULL,
    "type" "VoucherType" NOT NULL,
    "number" INTEGER NOT NULL,
    "date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "amount" DECIMAL(14,2) NOT NULL,
    "branchId" TEXT,
    "cashBoxId" TEXT,
    "bankId" TEXT,
    "customerId" TEXT,
    "supplierId" TEXT,
    "accountId" TEXT,
    "partyName" TEXT,
    "description" TEXT NOT NULL,
    "reference" TEXT,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cancelledAt" TIMESTAMP(3),
    "cancelledById" TEXT,
    "cancelReason" TEXT,

    CONSTRAINT "Voucher_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseReturn" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "supplierId" TEXT NOT NULL,
    "reason" TEXT,
    "subtotal" DECIMAL(12,2) NOT NULL,
    "vatAmount" DECIMAL(12,2) NOT NULL,
    "total" DECIMAL(12,2) NOT NULL,
    "cashDue" DECIMAL(12,2) NOT NULL,
    "goldDue" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PurchaseReturn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseReturnLine" (
    "id" TEXT NOT NULL,
    "returnId" TEXT NOT NULL,
    "purchaseLineId" TEXT NOT NULL,
    "total" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "PurchaseReturnLine_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Branch_code_key" ON "Branch"("code");

-- CreateIndex
CREATE UNIQUE INDEX "CashBox_code_key" ON "CashBox"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Bank_code_key" ON "Bank"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Bank_accountId_key" ON "Bank"("accountId");

-- CreateIndex
CREATE UNIQUE INDEX "Account_code_key" ON "Account"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Account_systemKey_key" ON "Account"("systemKey");

-- CreateIndex
CREATE INDEX "Account_parentId_idx" ON "Account"("parentId");

-- CreateIndex
CREATE UNIQUE INDEX "JournalEntry_number_key" ON "JournalEntry"("number");

-- CreateIndex
CREATE UNIQUE INDEX "JournalEntry_reversedById_key" ON "JournalEntry"("reversedById");

-- CreateIndex
CREATE INDEX "JournalEntry_date_idx" ON "JournalEntry"("date");

-- CreateIndex
CREATE INDEX "JournalEntry_source_sourceId_idx" ON "JournalEntry"("source", "sourceId");

-- CreateIndex
CREATE INDEX "JournalLine_accountId_date_idx" ON "JournalLine"("accountId", "date");

-- CreateIndex
CREATE INDEX "JournalLine_customerId_date_idx" ON "JournalLine"("customerId", "date");

-- CreateIndex
CREATE INDEX "JournalLine_supplierId_date_idx" ON "JournalLine"("supplierId", "date");

-- CreateIndex
CREATE INDEX "JournalLine_cashBoxId_date_idx" ON "JournalLine"("cashBoxId", "date");

-- CreateIndex
CREATE INDEX "JournalLine_bankId_date_idx" ON "JournalLine"("bankId", "date");

-- CreateIndex
CREATE INDEX "Voucher_date_idx" ON "Voucher"("date");

-- CreateIndex
CREATE UNIQUE INDEX "Voucher_type_number_key" ON "Voucher"("type", "number");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseReturn_number_key" ON "PurchaseReturn"("number");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseReturnLine_purchaseLineId_key" ON "PurchaseReturnLine"("purchaseLineId");

-- CreateIndex
CREATE UNIQUE INDEX "Customer_code_key" ON "Customer"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Supplier_code_key" ON "Supplier"("code");

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Warehouse" ADD CONSTRAINT "Warehouse_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesInvoice" ADD CONSTRAINT "SalesInvoice_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScrapPurchase" ADD CONSTRAINT "ScrapPurchase_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Branch" ADD CONSTRAINT "Branch_defaultCashBoxId_fkey" FOREIGN KEY ("defaultCashBoxId") REFERENCES "CashBox"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Branch" ADD CONSTRAINT "Branch_defaultBankId_fkey" FOREIGN KEY ("defaultBankId") REFERENCES "Bank"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashBox" ADD CONSTRAINT "CashBox_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CashBox" ADD CONSTRAINT "CashBox_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bank" ADD CONSTRAINT "Bank_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Bank" ADD CONSTRAINT "Bank_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Account" ADD CONSTRAINT "Account_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "Account"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JournalEntry" ADD CONSTRAINT "JournalEntry_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JournalEntry" ADD CONSTRAINT "JournalEntry_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JournalEntry" ADD CONSTRAINT "JournalEntry_reversedById_fkey" FOREIGN KEY ("reversedById") REFERENCES "JournalEntry"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JournalLine" ADD CONSTRAINT "JournalLine_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "JournalEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JournalLine" ADD CONSTRAINT "JournalLine_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JournalLine" ADD CONSTRAINT "JournalLine_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JournalLine" ADD CONSTRAINT "JournalLine_cashBoxId_fkey" FOREIGN KEY ("cashBoxId") REFERENCES "CashBox"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JournalLine" ADD CONSTRAINT "JournalLine_bankId_fkey" FOREIGN KEY ("bankId") REFERENCES "Bank"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JournalLine" ADD CONSTRAINT "JournalLine_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JournalLine" ADD CONSTRAINT "JournalLine_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Voucher" ADD CONSTRAINT "Voucher_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "Branch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Voucher" ADD CONSTRAINT "Voucher_cashBoxId_fkey" FOREIGN KEY ("cashBoxId") REFERENCES "CashBox"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Voucher" ADD CONSTRAINT "Voucher_bankId_fkey" FOREIGN KEY ("bankId") REFERENCES "Bank"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Voucher" ADD CONSTRAINT "Voucher_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Voucher" ADD CONSTRAINT "Voucher_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Voucher" ADD CONSTRAINT "Voucher_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "Account"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Voucher" ADD CONSTRAINT "Voucher_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Voucher" ADD CONSTRAINT "Voucher_cancelledById_fkey" FOREIGN KEY ("cancelledById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseReturn" ADD CONSTRAINT "PurchaseReturn_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "PurchaseInvoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseReturn" ADD CONSTRAINT "PurchaseReturn_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseReturn" ADD CONSTRAINT "PurchaseReturn_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseReturnLine" ADD CONSTRAINT "PurchaseReturnLine_returnId_fkey" FOREIGN KEY ("returnId") REFERENCES "PurchaseReturn"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseReturnLine" ADD CONSTRAINT "PurchaseReturnLine_purchaseLineId_fkey" FOREIGN KEY ("purchaseLineId") REFERENCES "PurchaseInvoiceLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;



-- ═══ بيانات أساسية ═══

-- الفرع الرئيسي، وتُربط به كل المستودعات الحالية
INSERT INTO "Branch" ("id", "code", "name", "isMain") VALUES ('br_main', 'MAIN', 'الفرع الرئيسي', true);
UPDATE "Warehouse" SET "branchId" = 'br_main' WHERE "branchId" IS NULL;
ALTER TABLE "Warehouse" ALTER COLUMN "branchId" SET NOT NULL;

-- دليل الحسابات: خمسة حسابات رئيسية وفروعها لمحل ذهب
INSERT INTO "Account" ("id", "code", "name", "nameEn", "type", "parentId", "level", "isGroup", "systemKey", "cashFlow") VALUES
  ('acc_1', '1', 'الأصول', 'Assets', 'ASSET', NULL, 1, true, NULL, 'OPERATING'),
  ('acc_11', '11', 'الأصول المتداولة', 'Current assets', 'ASSET', 'acc_1', 2, true, NULL, 'OPERATING'),
  ('acc_1101', '1101', 'النقدية في الصناديق', 'Cash on hand', 'ASSET', 'acc_11', 3, true, 'CASH_GROUP', 'OPERATING'),
  ('acc_110101', '110101', 'الصندوق الرئيسي', 'Main cash box', 'ASSET', 'acc_1101', 4, false, 'CASH_MAIN', 'OPERATING'),
  ('acc_1102', '1102', 'النقدية لدى البنوك', 'Cash at banks', 'ASSET', 'acc_11', 3, true, 'BANK_GROUP', 'OPERATING'),
  ('acc_1103', '1103', 'العملاء', 'Customers (receivables)', 'ASSET', 'acc_11', 3, false, 'RECEIVABLES', 'OPERATING'),
  ('acc_1104', '1104', 'مخزون المشغولات الذهبية', 'Jewelry inventory', 'ASSET', 'acc_11', 3, false, 'INVENTORY', 'OPERATING'),
  ('acc_1105', '1105', 'مخزون الذهب الكسر', 'Scrap gold inventory', 'ASSET', 'acc_11', 3, false, 'SCRAP_INVENTORY', 'OPERATING'),
  ('acc_1106', '1106', 'ذهب لدى المصافي', 'Gold at refinery', 'ASSET', 'acc_11', 3, false, 'REFINERY', 'OPERATING'),
  ('acc_1107', '1107', 'ضريبة القيمة المضافة - مدخلات', 'VAT input', 'ASSET', 'acc_11', 3, false, 'VAT_INPUT', 'OPERATING'),
  ('acc_1108', '1108', 'سلف وعهد الموظفين', 'Employee advances', 'ASSET', 'acc_11', 3, false, NULL, 'OPERATING'),
  ('acc_12', '12', 'الأصول الثابتة', 'Fixed assets', 'ASSET', 'acc_1', 2, true, NULL, 'INVESTING'),
  ('acc_1201', '1201', 'الأثاث والديكور', 'Furniture and fit-out', 'ASSET', 'acc_12', 3, false, NULL, 'INVESTING'),
  ('acc_1202', '1202', 'الأجهزة والمعدات', 'Equipment', 'ASSET', 'acc_12', 3, false, NULL, 'INVESTING'),
  ('acc_1203', '1203', 'مجمع الإهلاك', 'Accumulated depreciation', 'ASSET', 'acc_12', 3, false, NULL, 'INVESTING'),
  ('acc_2', '2', 'الخصوم', 'Liabilities', 'LIABILITY', NULL, 1, true, NULL, 'OPERATING'),
  ('acc_21', '21', 'الخصوم المتداولة', 'Current liabilities', 'LIABILITY', 'acc_2', 2, true, NULL, 'OPERATING'),
  ('acc_2101', '2101', 'الموردون', 'Suppliers (payables)', 'LIABILITY', 'acc_21', 3, false, 'PAYABLES', 'OPERATING'),
  ('acc_2102', '2102', 'ذهب مستحق للموردين', 'Gold owed to suppliers', 'LIABILITY', 'acc_21', 3, false, 'GOLD_PAYABLE', 'OPERATING'),
  ('acc_2103', '2103', 'ضريبة القيمة المضافة - مخرجات', 'VAT output', 'LIABILITY', 'acc_21', 3, false, 'VAT_OUTPUT', 'OPERATING'),
  ('acc_2104', '2104', 'مصروفات مستحقة', 'Accrued expenses', 'LIABILITY', 'acc_21', 3, false, NULL, 'OPERATING'),
  ('acc_22', '22', 'الخصوم طويلة الأجل', 'Long-term liabilities', 'LIABILITY', 'acc_2', 2, true, NULL, 'FINANCING'),
  ('acc_2201', '2201', 'قروض طويلة الأجل', 'Long-term loans', 'LIABILITY', 'acc_22', 3, false, NULL, 'FINANCING'),
  ('acc_3', '3', 'حقوق الملكية', 'Equity', 'EQUITY', NULL, 1, true, NULL, 'FINANCING'),
  ('acc_3101', '3101', 'رأس المال', 'Capital', 'EQUITY', 'acc_3', 2, false, 'CAPITAL', 'FINANCING'),
  ('acc_3102', '3102', 'جاري المالك', 'Owner''s current account', 'EQUITY', 'acc_3', 2, false, NULL, 'FINANCING'),
  ('acc_3103', '3103', 'الأرباح المبقاة', 'Retained earnings', 'EQUITY', 'acc_3', 2, false, 'RETAINED', 'FINANCING'),
  ('acc_3104', '3104', 'الأرصدة الافتتاحية', 'Opening balances', 'EQUITY', 'acc_3', 2, false, 'OPENING', 'FINANCING'),
  ('acc_4', '4', 'الإيرادات', 'Revenue', 'REVENUE', NULL, 1, true, NULL, 'OPERATING'),
  ('acc_4101', '4101', 'مبيعات المشغولات الذهبية', 'Jewelry sales', 'REVENUE', 'acc_4', 2, false, 'SALES', 'OPERATING'),
  ('acc_4102', '4102', 'مردودات المبيعات', 'Sales returns', 'REVENUE', 'acc_4', 2, false, 'SALES_RETURNS', 'OPERATING'),
  ('acc_4103', '4103', 'الخصم المسموح به', 'Sales discounts', 'REVENUE', 'acc_4', 2, false, 'SALES_DISCOUNT', 'OPERATING'),
  ('acc_4104', '4104', 'فروقات أسعار الذهب', 'Gold price differences', 'REVENUE', 'acc_4', 2, false, 'GOLD_DIFF', 'OPERATING'),
  ('acc_4105', '4105', 'إيرادات أخرى', 'Other income', 'REVENUE', 'acc_4', 2, false, NULL, 'OPERATING'),
  ('acc_5', '5', 'المصروفات', 'Expenses', 'EXPENSE', NULL, 1, true, NULL, 'OPERATING'),
  ('acc_5101', '5101', 'تكلفة المبيعات', 'Cost of sales', 'EXPENSE', 'acc_5', 2, false, 'COGS', 'OPERATING'),
  ('acc_52', '52', 'المصروفات التشغيلية', 'Operating expenses', 'EXPENSE', 'acc_5', 2, true, NULL, 'OPERATING'),
  ('acc_5201', '5201', 'الرواتب والأجور', 'Salaries and wages', 'EXPENSE', 'acc_52', 3, false, NULL, 'OPERATING'),
  ('acc_5202', '5202', 'الإيجار', 'Rent', 'EXPENSE', 'acc_52', 3, false, NULL, 'OPERATING'),
  ('acc_5203', '5203', 'الكهرباء والمياه', 'Utilities', 'EXPENSE', 'acc_52', 3, false, NULL, 'OPERATING'),
  ('acc_5204', '5204', 'الاتصالات والإنترنت', 'Telecom', 'EXPENSE', 'acc_52', 3, false, NULL, 'OPERATING'),
  ('acc_5205', '5205', 'عمولات بنكية ونقاط البيع', 'Bank and card fees', 'EXPENSE', 'acc_52', 3, false, NULL, 'OPERATING'),
  ('acc_5206', '5206', 'الصيانة', 'Maintenance', 'EXPENSE', 'acc_52', 3, false, NULL, 'OPERATING'),
  ('acc_5207', '5207', 'الإهلاك', 'Depreciation', 'EXPENSE', 'acc_52', 3, false, NULL, 'OPERATING'),
  ('acc_5208', '5208', 'مصروفات متنوعة', 'Miscellaneous expenses', 'EXPENSE', 'acc_52', 3, false, NULL, 'OPERATING');

-- الصندوق الرئيسي للفرع الرئيسي
INSERT INTO "CashBox" ("id", "code", "name", "branchId", "accountId") VALUES ('cb_main', 'MAIN', 'الصندوق الرئيسي', 'br_main', 'acc_110101');
UPDATE "Branch" SET "defaultCashBoxId" = 'cb_main' WHERE "id" = 'br_main';

-- تسويات الذهب القديمة الناتجة عن تسليم الكسر
UPDATE "SupplierPayment" SET "kind" = 'SCRAP' WHERE "disposalId" IS NOT NULL;

-- الصلاحيات الافتراضية للمالية والإعدادات
INSERT INTO "RolePermission" ("roleId", "permission")
SELECT r.id, p.permission
FROM (VALUES
  ('role_accountant', 'settings.view'), ('role_accountant', 'accounts.view'), ('role_accountant', 'accounts.manage'),
  ('role_accountant', 'journal.view'), ('role_accountant', 'journal.create'), ('role_accountant', 'journal.reverse'),
  ('role_accountant', 'vouchers.view'), ('role_accountant', 'vouchers.receipt'), ('role_accountant', 'vouchers.payment'),
  ('role_accountant', 'vouchers.cancel'), ('role_accountant', 'reports.financial'), ('role_accountant', 'reports.customers'),
  ('role_accountant', 'reports.suppliers'), ('role_accountant', 'reports.vat'), ('role_accountant', 'customers.manage'),
  ('role_accountant', 'purchases.return'), ('role_accountant', 'import.run'),
  ('role_sales', 'customers.manage'), ('role_sales', 'vouchers.receipt'), ('role_sales', 'vouchers.view'),
  ('role_storekeeper', 'purchases.return'), ('role_storekeeper', 'import.run')
) AS p("roleId", permission)
JOIN "Role" r ON r.id = p."roleId"
ON CONFLICT DO NOTHING;
