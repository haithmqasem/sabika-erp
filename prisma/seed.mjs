// بيانات أولية. آمن للتشغيل أكثر من مرة (يستخدم upsert)، ويعمل داخل صورة Docker بدون TypeScript.
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function seedAdmin() {
  if (await prisma.user.findUnique({ where: { username: "admin" } })) return;
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!password && process.env.NODE_ENV === "production") {
    console.warn("SEED_ADMIN_PASSWORD is not set: admin user was not created");
    return;
  }
  const passwordHash = await bcrypt.hash(password ?? "admin123", 10);
  await prisma.user.create({ data: { name: "مدير النظام", username: "admin", passwordHash, roleId: "role_admin" } });
}

async function main() {
  await seedAdmin();

  const karats = [
    { name: "24", purity: 1.0 },
    { name: "22", purity: 0.9167 },
    { name: "21", purity: 0.875 },
    { name: "18", purity: 0.75 },
  ];
  for (const k of karats) {
    await prisma.karat.upsert({ where: { name: k.name }, update: {}, create: k });
  }

  const categories = [
    { name: "خاتم", nameEn: "Ring" },
    { name: "سوار", nameEn: "Bracelet" },
    { name: "عقد", nameEn: "Necklace" },
    { name: "حلق", nameEn: "Earrings" },
    { name: "طقم", nameEn: "Set" },
    { name: "سبيكة", nameEn: "Bar", zeroRated: true },
    { name: "جنيه", nameEn: "Coin", zeroRated: true },
  ];
  for (const c of categories) {
    await prisma.category.upsert({
      where: { name: c.name },
      update: { nameEn: c.nameEn, zeroRated: c.zeroRated ?? false },
      create: c,
    });
  }

  await prisma.warehouse.upsert({
    where: { code: "MAIN" },
    update: {},
    // الفرع الرئيسي ودليل الحسابات تُنشئهما الـ migrations
    create: { code: "MAIN", name: "المخزن الرئيسي", branchId: "br_main" },
  });
}

main().finally(() => prisma.$disconnect());
