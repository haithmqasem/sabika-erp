// ينشئ ملف .env من .env.example إن لم يكن موجوداً، ويولّد AUTH_SECRET عشوائياً.
// يعمل على ويندوز وماك ولينكس: npm run setup
import { randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const say = (line) => process.stdout.write(`${line}\n`);

if (!existsSync(".env.example")) {
  console.error("لم يُعثر على .env.example. شغّل الأمر من مجلد المشروع.");
  process.exit(1);
}

let env = existsSync(".env") ? readFileSync(".env", "utf8") : readFileSync(".env.example", "utf8");
const created = !existsSync(".env");
const secret = randomBytes(36).toString("base64url");
const current = /^AUTH_SECRET="?([^"\n]*)"?/m.exec(env)?.[1] ?? "";

if (current.length < 32) {
  env = /^AUTH_SECRET=.*$/m.test(env)
    ? env.replace(/^AUTH_SECRET=.*$/m, `AUTH_SECRET="${secret}"`)
    : `${env.trimEnd()}\nAUTH_SECRET="${secret}"\n`;
}
writeFileSync(".env", env);

say(created ? "✓ أُنشئ ملف .env" : "✓ ملف .env موجود");
if (current.length < 32) say("✓ وُلّد AUTH_SECRET عشوائي");
if (/USER:PASSWORD@/.test(env)) say("! عدّل DATABASE_URL في ملف .env ليشير إلى قاعدة PostgreSQL لديك");
