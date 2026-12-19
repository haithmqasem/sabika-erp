import { execSync } from "node:child_process";

/**
 * يجهّز قاعدة الاختبار: يطبّق الـ migrations ثم البيانات الأولية (دون مسح أي شيء).
 * للحماية من الكتابة في بيانات حقيقية: يرفض العمل إلا إذا كان اسم القاعدة يحتوي "test" أو كنا داخل CI.
 * لبداية نظيفة محلياً: dropdb sabika_test && createdb sabika_test
 */
export default function setup() {
  const url = process.env.DATABASE_URL ?? "";
  if (!/test/i.test(new URL(url).pathname) && !process.env.CI) {
    throw new Error(`Refusing to run integration tests on a non-test database: ${url}`);
  }
  execSync("npx prisma migrate deploy", { stdio: "inherit" });
  execSync("node prisma/seed.mjs", {
    stdio: "inherit",
    env: { ...process.env, SEED_ADMIN_PASSWORD: "test-admin-pass" },
  });
}
