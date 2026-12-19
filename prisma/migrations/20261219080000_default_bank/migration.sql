-- بنك افتراضي للفرع الرئيسي حتى تعمل مبيعات الشبكة والتحويل من أول يوم؛ يُعدَّل اسمه ورقمه من الإعدادات
INSERT INTO "Account" ("id", "code", "name", "nameEn", "type", "parentId", "level", "isGroup", "cashFlow")
VALUES ('acc_110201', '110201', 'البنك الرئيسي', 'Main bank', 'ASSET', 'acc_1102', 4, false, 'OPERATING')
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "Bank" ("id", "code", "name", "branchId", "accountId")
SELECT 'bank_main', 'MAIN', 'البنك الرئيسي', 'br_main', a."id" FROM "Account" a WHERE a."code" = '110201'
ON CONFLICT DO NOTHING;

UPDATE "Branch" SET "defaultBankId" = 'bank_main'
WHERE "id" = 'br_main' AND "defaultBankId" IS NULL AND EXISTS (SELECT 1 FROM "Bank" WHERE "id" = 'bank_main');
