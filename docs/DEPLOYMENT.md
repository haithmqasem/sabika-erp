# النشر التلقائي على السيرفر

كل دمج في فرع `main` يمر بهذه المراحل تلقائياً:

```
push إلى main
   │
   ├─ 1. فحص الكود (أنواع، ESLint، تنسيق، اختبارات، migrations، بناء)
   │        └─ فشل؟ ← يتوقف، ولا يُنشر شيء
   │
   ├─ 2. بناء صورة Docker ورفعها إلى GitHub Container Registry
   │
   └─ 3. على السيرفر (deploy/deploy.sh):
            a. سحب الصورة الجديدة          ← فشل؟ لا يتغير شيء
            b. نسخة احتياطية من قاعدة البيانات
            c. تطبيق تحديثات قاعدة البيانات   ← فشل؟ استعادة النسخة الاحتياطية + إبقاء القديم
            d. تشغيل النسخة الجديدة
            e. فحص /api/health لمدة دقيقة    ← فشل؟ استعادة قاعدة البيانات + تشغيل النسخة السابقة
            f. ✅ تسجيل النسخة كنسخة حالية
```

عند أي فشل يظهر الـ workflow باللون الأحمر في تبويب **Actions**، ويرسل لك GitHub بريداً.

### ما تم اختباره فعلياً

| السيناريو                                       | النتيجة                                                        |
| ----------------------------------------------- | -------------------------------------------------------------- |
| نسخة لا تعمل عند التشغيل                        | ↩️ عادت النسخة السابقة تلقائياً                                 |
| تحديث قاعدة بيانات خاطئ                         | ↩️ قاعدة البيانات لم تتغير، والنسخة السابقة مستمرة             |
| تحديث قاعدة بيانات ناجح لكن النظام لا يعمل بعده | ↩️ استُعيدت قاعدة البيانات لحالتها السابقة وعادت النسخة السابقة |
| نسخة سليمة                                      | ✅ نُشرت                                                        |
| تراجع يدوي بـ `rollback.sh`                     | ✅ عادت النسخة السابقة                                         |

---

## الإعداد لأول مرة

### 1. السيرفر

أي سيرفر Linux (VPS) بذاكرة 2GB على الأقل، مثل Hetzner أو DigitalOcean أو Contabo. ثبّت Docker:

```bash
curl -fsSL https://get.docker.com | sh
sudo adduser deploy && sudo usermod -aG docker deploy
sudo mkdir -p /opt/sabika && sudo chown deploy:deploy /opt/sabika
```

### 2. ملف الإعدادات على السيرفر

انسخ `deploy/.env.example` إلى `/opt/sabika/.env` واملأ القيم:

```bash
openssl rand -hex 32   # استخدم الناتج في AUTH_SECRET
openssl rand -hex 16   # استخدم الناتج في POSTGRES_PASSWORD
```

> ⚠️ **HTTPS إلزامي:** تسجيل الدخول لا يعمل على `http://` في وضع الإنتاج لأسباب أمنية. ضع اسم النطاق في `DOMAIN`، ووجّه سجل DNS من نوع A إلى عنوان السيرفر.

### 3. مفتاح SSH للنشر

على جهازك:

```bash
ssh-keygen -t ed25519 -f sabika_deploy -N ""
ssh-copy-id -i sabika_deploy.pub deploy@SERVER_IP
ssh-keyscan SERVER_IP          # احفظ الناتج لـ DEPLOY_KNOWN_HOSTS
```

### 4. الأسرار في GitHub

من المستودع: **Settings ← Secrets and variables ← Actions ← New repository secret**

| الاسم                | القيمة                                    |
| -------------------- | ----------------------------------------- |
| `DEPLOY_HOST`        | عنوان IP للسيرفر                          |
| `DEPLOY_USER`        | `deploy`                                  |
| `DEPLOY_SSH_KEY`     | محتوى ملف `sabika_deploy` (المفتاح الخاص) |
| `DEPLOY_KNOWN_HOSTS` | ناتج `ssh-keyscan`                        |
| `DEPLOY_PATH`        | (اختياري) الافتراضي `/opt/sabika`         |
| `DEPLOY_PORT`        | (اختياري) الافتراضي `22`                  |

حتى تضيف `DEPLOY_HOST`، يكتفي الـ workflow ببناء الصورة ويعرض تنبيهاً، دون أن يفشل.

### 5. أول نشر

ادمج أي تغيير في `main` أو شغّل الـ workflow يدوياً من تبويب **Actions**. ولتفعيل HTTPS عبر Caddy، نفّذ مرة واحدة على السيرفر:

```bash
cd /opt/sabika && docker compose --profile https up -d caddy
```

### (اختياري) موافقة قبل كل نشر

من **Settings ← Environments ← production** فعّل **Required reviewers**، فلن يُنشر أي تحديث قبل موافقتك.

---

## العمليات اليومية

```bash
cd /opt/sabika
cat .deploy/current_tag            # النسخة الحالية
./rollback.sh                      # التراجع للنسخة السابقة
./rollback.sh <commit-sha>         # التراجع لنسخة محددة
docker compose logs -f app         # سجل النظام
ls backups/                        # النسخ الاحتياطية (آخر 14)
```

### استعادة قاعدة البيانات يدوياً من نسخة احتياطية

```bash
cd /opt/sabika && docker compose stop app
docker compose exec -T db psql -U sabika -d sabika -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"
docker compose exec -T db psql -U sabika -d sabika < backups/<الملف>.sql
docker compose start app
```

### ملاحظات مهمة

- **التراجع التلقائي يستعيد قاعدة البيانات** من النسخة المأخوذة قبل التحديث بثوانٍ. أي بيانات أُدخلت خلال تلك الثواني (أثناء فشل النسخة الجديدة) تُفقد، وهي عملياً لا شيء لأن النظام كان متوقفاً.
- **النسخ الاحتياطية على نفس السيرفر.** انسخ مجلد `backups` دورياً إلى مكان آخر، مثل التخزين السحابي، حتى لا تضيع إن تعطّل السيرفر.
- **انقطاع قصير أثناء التحديث** (ثوانٍ) بين إيقاف النسخة القديمة وتشغيل الجديدة.
