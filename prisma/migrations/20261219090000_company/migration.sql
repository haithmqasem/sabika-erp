-- CreateTable
CREATE TABLE "Company" (
    "id" TEXT NOT NULL DEFAULT 'main',
    "nameAr" TEXT NOT NULL,
    "nameEn" TEXT,
    "crNumber" TEXT,
    "vatNumber" TEXT,
    "addressAr" TEXT,
    "addressEn" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "website" TEXT,
    "logo" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Company_pkey" PRIMARY KEY ("id")
);


-- بيانات أولية من الإعدادات السابقة؛ تُعدَّل من شاشة بيانات المنشأة
INSERT INTO "Company" ("id", "nameAr", "nameEn", "vatNumber", "updatedAt")
VALUES ('main', 'مجوهرات سبيكة', 'Sabika Jewelry', '300000000000003', CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;
