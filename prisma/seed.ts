import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const passwordHash = await bcrypt.hash(process.env.SEED_ADMIN_PASSWORD ?? "admin123", 10);
  await prisma.user.upsert({
    where: { username: "admin" },
    update: {},
    create: { name: "مدير النظام", username: "admin", passwordHash, role: "ADMIN" },
  });

  const karats = [
    { name: "24", purity: 1.0 },
    { name: "22", purity: 0.9167 },
    { name: "21", purity: 0.875 },
    { name: "18", purity: 0.75 },
  ];
  for (const k of karats) {
    await prisma.karat.upsert({ where: { name: k.name }, update: {}, create: k });
  }

  for (const name of ["خاتم", "سوار", "عقد", "حلق", "طقم", "سبيكة", "جنيه"]) {
    await prisma.category.upsert({ where: { name }, update: {}, create: { name } });
  }

  await prisma.warehouse.upsert({
    where: { code: "MAIN" },
    update: {},
    create: { code: "MAIN", name: "المخزن الرئيسي" },
  });
}

main().finally(() => prisma.$disconnect());
