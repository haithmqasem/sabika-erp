-- النوع القديم "Role" يتعارض مع اسم الجدول الجديد، فنعيد تسميته مؤقتاً
ALTER TYPE "Role" RENAME TO "Role_old";

-- CreateEnum
CREATE TYPE "InvoiceStatus" AS ENUM ('ACTIVE', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SaleSource" AS ENUM ('POS', 'API');

-- AlterEnum
ALTER TYPE "MovementType" ADD VALUE 'CANCEL';

-- AlterTable
ALTER TABLE "Item" ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "SalesInvoice" ADD COLUMN     "apiKeyId" TEXT,
ADD COLUMN     "cancelReason" TEXT,
ADD COLUMN     "cancelledAt" TIMESTAMP(3),
ADD COLUMN     "cancelledById" TEXT,
ADD COLUMN     "idempotencyKey" TEXT,
ADD COLUMN     "source" "SaleSource" NOT NULL DEFAULT 'POS',
ADD COLUMN     "status" "InvoiceStatus" NOT NULL DEFAULT 'ACTIVE';

-- CreateTable
CREATE TABLE "Role" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "isSuperAdmin" BOOLEAN NOT NULL DEFAULT false,
    "maxDiscountPct" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RolePermission" (
    "roleId" TEXT NOT NULL,
    "permission" TEXT NOT NULL,

    CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("roleId","permission")
);

-- ───── نقل المستخدمين من الأدوار الثابتة إلى جدول الأدوار (بدون فقد بيانات) ─────
INSERT INTO "Role" ("id", "name", "description", "isSystem", "isSuperAdmin", "maxDiscountPct", "updatedAt") VALUES
  ('role_admin',       'مدير النظام', 'كل الصلاحيات',                          true, true,  100, CURRENT_TIMESTAMP),
  ('role_accountant',  'محاسب',       'الأسعار والفواتير والمرتجعات والتقارير', true, false, 25,  CURRENT_TIMESTAMP),
  ('role_sales',       'بائع',        'البيع والمرتجعات لفواتيره',             true, false, 10,  CURRENT_TIMESTAMP),
  ('role_storekeeper', 'أمين مخزن',   'إدخال القطع وتعديلها والتحويل',          true, false, 0,   CURRENT_TIMESTAMP);

INSERT INTO "RolePermission" ("roleId", "permission")
SELECT 'role_accountant', p FROM unnest(ARRAY[
  'dashboard.view', 'dashboard.view_sales', 'prices.view', 'prices.update',
  'items.view', 'items.view_cost', 'warehouses.view',
  'sales.create', 'sales.view_all', 'sales.discount', 'sales.return', 'sales.cancel',
  'customers.view', 'audit.view'
]) AS p
UNION ALL
SELECT 'role_sales', p FROM unnest(ARRAY[
  'dashboard.view', 'prices.view', 'items.view',
  'sales.create', 'sales.view_own', 'sales.discount', 'sales.return', 'customers.view'
]) AS p
UNION ALL
SELECT 'role_storekeeper', p FROM unnest(ARRAY[
  'dashboard.view', 'prices.view',
  'items.view', 'items.view_cost', 'items.create', 'items.edit', 'items.edit_pricing', 'items.transfer',
  'warehouses.view', 'warehouses.manage'
]) AS p;

ALTER TABLE "User"
  ADD COLUMN "roleId" TEXT,
  ADD COLUMN "lastLoginAt" TIMESTAMP(3),
  ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE "User" SET "roleId" = CASE "role"::text
  WHEN 'ADMIN' THEN 'role_admin'
  WHEN 'ACCOUNTANT' THEN 'role_accountant'
  WHEN 'STOREKEEPER' THEN 'role_storekeeper'
  ELSE 'role_sales'
END;

ALTER TABLE "User" ALTER COLUMN "roleId" SET NOT NULL, DROP COLUMN "role";
DROP TYPE "Role_old";

-- CreateTable
CREATE TABLE "ApiKey" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "keyHash" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "lastUsedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApiKey_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entity" TEXT NOT NULL,
    "entityId" TEXT,
    "userId" TEXT,
    "apiKeyId" TEXT,
    "data" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Role_name_key" ON "Role"("name");

-- CreateIndex
CREATE UNIQUE INDEX "ApiKey_keyHash_key" ON "ApiKey"("keyHash");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_entity_entityId_idx" ON "AuditLog"("entity", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_userId_createdAt_idx" ON "AuditLog"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "Item_status_karatId_idx" ON "Item"("status", "karatId");

-- CreateIndex
CREATE UNIQUE INDEX "SalesInvoice_idempotencyKey_key" ON "SalesInvoice"("idempotencyKey");

-- CreateIndex
CREATE INDEX "SalesInvoice_createdById_createdAt_idx" ON "SalesInvoice"("createdById", "createdAt");

-- CreateIndex
CREATE INDEX "SalesInvoice_customerId_idx" ON "SalesInvoice"("customerId");

-- CreateIndex
CREATE INDEX "StockMovement_createdAt_idx" ON "StockMovement"("createdAt");

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApiKey" ADD CONSTRAINT "ApiKey_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ApiKey" ADD CONSTRAINT "ApiKey_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_apiKeyId_fkey" FOREIGN KEY ("apiKeyId") REFERENCES "ApiKey"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesInvoice" ADD CONSTRAINT "SalesInvoice_cancelledById_fkey" FOREIGN KEY ("cancelledById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesInvoice" ADD CONSTRAINT "SalesInvoice_apiKeyId_fkey" FOREIGN KEY ("apiKeyId") REFERENCES "ApiKey"("id") ON DELETE SET NULL ON UPDATE CASCADE;

