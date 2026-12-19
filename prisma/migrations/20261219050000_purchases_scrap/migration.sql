-- CreateEnum
CREATE TYPE "GoldSettlement" AS ENUM ('CASH', 'WEIGHT');

-- CreateEnum
CREATE TYPE "ScrapMoveType" AS ENUM ('PURCHASE', 'CANCEL', 'DISPOSAL');

-- AlterEnum
ALTER TYPE "ItemStatus" ADD VALUE 'RETURNED';

-- AlterTable
ALTER TABLE "GoldPrice" ADD COLUMN     "buyPricePerGram" DECIMAL(12,2);

-- CreateTable
CREATE TABLE "Supplier" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "vatNumber" TEXT,
    "crNumber" TEXT,
    "address" TEXT,
    "notes" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Supplier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseInvoice" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "supplierId" TEXT NOT NULL,
    "supplierRef" TEXT,
    "warehouseId" TEXT NOT NULL,
    "settlement" "GoldSettlement" NOT NULL DEFAULT 'CASH',
    "goldValue" DECIMAL(12,2) NOT NULL,
    "makingValue" DECIMAL(12,2) NOT NULL,
    "stonesValue" DECIMAL(12,2) NOT NULL,
    "subtotal" DECIMAL(12,2) NOT NULL,
    "vatAmount" DECIMAL(12,2) NOT NULL,
    "total" DECIMAL(12,2) NOT NULL,
    "cashDue" DECIMAL(12,2) NOT NULL,
    "goldDue" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "totalWeight" DECIMAL(12,3) NOT NULL,
    "notes" TEXT,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cancelledAt" TIMESTAMP(3),
    "cancelledById" TEXT,
    "cancelReason" TEXT,

    CONSTRAINT "PurchaseInvoice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchaseInvoiceLine" (
    "id" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "barcode" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "karatName" TEXT NOT NULL,
    "purity" DECIMAL(6,4) NOT NULL,
    "grossWeight" DECIMAL(10,3) NOT NULL,
    "stoneWeight" DECIMAL(10,3) NOT NULL,
    "netWeight" DECIMAL(10,3) NOT NULL,
    "pureWeight" DECIMAL(12,3) NOT NULL,
    "pricePerGram" DECIMAL(12,2) NOT NULL,
    "makingCost" DECIMAL(12,2) NOT NULL,
    "goldValue" DECIMAL(12,2) NOT NULL,
    "makingValue" DECIMAL(12,2) NOT NULL,
    "stonesValue" DECIMAL(12,2) NOT NULL,
    "vatRate" DECIMAL(5,4) NOT NULL,
    "vatAmount" DECIMAL(12,2) NOT NULL,
    "total" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "PurchaseInvoiceLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SupplierPayment" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "supplierId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "goldWeight" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "method" "PaymentMethod",
    "note" TEXT,
    "disposalId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupplierPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScrapPurchase" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "customerId" TEXT,
    "customerName" TEXT NOT NULL,
    "customerPhone" TEXT,
    "customerIdNumber" TEXT NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "paymentMethod" "PaymentMethod" NOT NULL DEFAULT 'CASH',
    "totalWeight" DECIMAL(12,3) NOT NULL,
    "total" DECIMAL(12,2) NOT NULL,
    "notes" TEXT,
    "status" "InvoiceStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cancelledAt" TIMESTAMP(3),
    "cancelledById" TEXT,
    "cancelReason" TEXT,

    CONSTRAINT "ScrapPurchase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScrapPurchaseLine" (
    "id" TEXT NOT NULL,
    "purchaseId" TEXT NOT NULL,
    "karatId" TEXT NOT NULL,
    "karatName" TEXT NOT NULL,
    "description" TEXT,
    "grossWeight" DECIMAL(10,3) NOT NULL,
    "stoneWeight" DECIMAL(10,3) NOT NULL,
    "netWeight" DECIMAL(10,3) NOT NULL,
    "pureWeight" DECIMAL(12,3) NOT NULL,
    "pricePerGram" DECIMAL(12,2) NOT NULL,
    "listPrice" DECIMAL(12,2) NOT NULL,
    "total" DECIMAL(12,2) NOT NULL,

    CONSTRAINT "ScrapPurchaseLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScrapDisposal" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "supplierId" TEXT,
    "totalWeight" DECIMAL(12,3) NOT NULL,
    "pureWeight" DECIMAL(12,3) NOT NULL,
    "note" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScrapDisposal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScrapDisposalLine" (
    "id" TEXT NOT NULL,
    "disposalId" TEXT NOT NULL,
    "karatId" TEXT NOT NULL,
    "weight" DECIMAL(12,3) NOT NULL,
    "pureWeight" DECIMAL(12,3) NOT NULL,

    CONSTRAINT "ScrapDisposalLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScrapMovement" (
    "id" TEXT NOT NULL,
    "type" "ScrapMoveType" NOT NULL,
    "warehouseId" TEXT NOT NULL,
    "karatId" TEXT NOT NULL,
    "weight" DECIMAL(12,3) NOT NULL,
    "purchaseId" TEXT,
    "disposalId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScrapMovement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Supplier_name_key" ON "Supplier"("name");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseInvoice_number_key" ON "PurchaseInvoice"("number");

-- CreateIndex
CREATE INDEX "PurchaseInvoice_supplierId_createdAt_idx" ON "PurchaseInvoice"("supplierId", "createdAt");

-- CreateIndex
CREATE INDEX "PurchaseInvoice_createdAt_idx" ON "PurchaseInvoice"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "PurchaseInvoiceLine_itemId_key" ON "PurchaseInvoiceLine"("itemId");

-- CreateIndex
CREATE UNIQUE INDEX "SupplierPayment_number_key" ON "SupplierPayment"("number");

-- CreateIndex
CREATE UNIQUE INDEX "SupplierPayment_disposalId_key" ON "SupplierPayment"("disposalId");

-- CreateIndex
CREATE INDEX "SupplierPayment_supplierId_createdAt_idx" ON "SupplierPayment"("supplierId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "ScrapPurchase_number_key" ON "ScrapPurchase"("number");

-- CreateIndex
CREATE INDEX "ScrapPurchase_createdAt_idx" ON "ScrapPurchase"("createdAt");

-- CreateIndex
CREATE INDEX "ScrapPurchase_customerIdNumber_idx" ON "ScrapPurchase"("customerIdNumber");

-- CreateIndex
CREATE UNIQUE INDEX "ScrapDisposal_number_key" ON "ScrapDisposal"("number");

-- CreateIndex
CREATE INDEX "ScrapMovement_warehouseId_karatId_idx" ON "ScrapMovement"("warehouseId", "karatId");

-- CreateIndex
CREATE INDEX "ScrapMovement_createdAt_idx" ON "ScrapMovement"("createdAt");

-- AddForeignKey
ALTER TABLE "PurchaseInvoice" ADD CONSTRAINT "PurchaseInvoice_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseInvoice" ADD CONSTRAINT "PurchaseInvoice_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseInvoice" ADD CONSTRAINT "PurchaseInvoice_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseInvoice" ADD CONSTRAINT "PurchaseInvoice_cancelledById_fkey" FOREIGN KEY ("cancelledById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseInvoiceLine" ADD CONSTRAINT "PurchaseInvoiceLine_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "PurchaseInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchaseInvoiceLine" ADD CONSTRAINT "PurchaseInvoiceLine_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "Item"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierPayment" ADD CONSTRAINT "SupplierPayment_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierPayment" ADD CONSTRAINT "SupplierPayment_disposalId_fkey" FOREIGN KEY ("disposalId") REFERENCES "ScrapDisposal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SupplierPayment" ADD CONSTRAINT "SupplierPayment_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScrapPurchase" ADD CONSTRAINT "ScrapPurchase_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScrapPurchase" ADD CONSTRAINT "ScrapPurchase_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScrapPurchase" ADD CONSTRAINT "ScrapPurchase_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScrapPurchase" ADD CONSTRAINT "ScrapPurchase_cancelledById_fkey" FOREIGN KEY ("cancelledById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScrapPurchaseLine" ADD CONSTRAINT "ScrapPurchaseLine_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "ScrapPurchase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScrapPurchaseLine" ADD CONSTRAINT "ScrapPurchaseLine_karatId_fkey" FOREIGN KEY ("karatId") REFERENCES "Karat"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScrapDisposal" ADD CONSTRAINT "ScrapDisposal_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScrapDisposal" ADD CONSTRAINT "ScrapDisposal_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScrapDisposal" ADD CONSTRAINT "ScrapDisposal_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScrapDisposalLine" ADD CONSTRAINT "ScrapDisposalLine_disposalId_fkey" FOREIGN KEY ("disposalId") REFERENCES "ScrapDisposal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScrapDisposalLine" ADD CONSTRAINT "ScrapDisposalLine_karatId_fkey" FOREIGN KEY ("karatId") REFERENCES "Karat"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScrapMovement" ADD CONSTRAINT "ScrapMovement_warehouseId_fkey" FOREIGN KEY ("warehouseId") REFERENCES "Warehouse"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScrapMovement" ADD CONSTRAINT "ScrapMovement_karatId_fkey" FOREIGN KEY ("karatId") REFERENCES "Karat"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScrapMovement" ADD CONSTRAINT "ScrapMovement_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "ScrapPurchase"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScrapMovement" ADD CONSTRAINT "ScrapMovement_disposalId_fkey" FOREIGN KEY ("disposalId") REFERENCES "ScrapDisposal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScrapMovement" ADD CONSTRAINT "ScrapMovement_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- الصلاحيات الافتراضية للمشتريات والكسر (المدير يملك كل شيء تلقائياً)
INSERT INTO "RolePermission" ("roleId", "permission")
SELECT r.id, p.permission
FROM (VALUES
  ('role_accountant', 'suppliers.view'), ('role_accountant', 'suppliers.manage'), ('role_accountant', 'suppliers.pay'),
  ('role_accountant', 'purchases.view'), ('role_accountant', 'purchases.create'), ('role_accountant', 'purchases.cancel'),
  ('role_accountant', 'scrap.view'), ('role_accountant', 'scrap.cancel'), ('role_accountant', 'scrap.dispose'),
  ('role_sales', 'scrap.buy'),
  ('role_storekeeper', 'suppliers.view'), ('role_storekeeper', 'purchases.view'), ('role_storekeeper', 'purchases.create'),
  ('role_storekeeper', 'scrap.view'), ('role_storekeeper', 'scrap.dispose')
) AS p("roleId", permission)
JOIN "Role" r ON r.id = p."roleId"
ON CONFLICT DO NOTHING;
