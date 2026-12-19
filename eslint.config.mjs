import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({ baseDirectory: __dirname });

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    rules: {
      // المتغيرات المقصود تجاهلها تبدأ بشرطة سفلية
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": ["error", { fixStyle: "inline-type-imports" }],
      eqeqeq: ["error", "always"],
      "no-console": ["warn", { allow: ["warn", "error"] }],
      "prefer-const": "error",
      // الدوال الكبيرة جداً علامة على أنها تحتاج تقسيماً
      "max-lines-per-function": ["warn", { max: 200, skipBlankLines: true, skipComments: true }],
      complexity: ["warn", 15],
    },
  },
  {
    // في مكونات React كل شرط عرض (مثل إظهار زر حسب الصلاحية) يُحسب تعقيداً؛ القاعدة مفيدة لملفات المنطق فقط
    files: ["**/*.tsx"],
    rules: { complexity: "off" },
  },
  {
    // ملف بيانات وصفية (مواصفات OpenAPI) وليس منطقاً
    files: ["src/server/openapi*.ts"],
    rules: { "max-lines-per-function": "off" },
  },
  {
    files: ["**/*.test.ts", "prisma/**"],
    rules: { "no-console": "off", "max-lines-per-function": "off" },
  },
  {
    ignores: ["node_modules/**", ".next/**", "out/**", "build/**", "next-env.d.ts", "coverage/**"],
  },
];

export default eslintConfig;
