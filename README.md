# منصة إدارة المدارس والجامعات الذكية

منصة واحدة لعدة مدارس وجامعات: كل مؤسسة لها مساحة وبيانات مستقلة تماماً، وتطبيق واحد لكل المستخدمين بواجهات وصلاحيات حسب نوع الحساب.

```
edu-platform/
├── backend/     خادم API (Node.js + PostgreSQL) — منطق العمل، الصلاحيات، عزل البيانات، الإشعارات
├── dashboard/   لوحة تحكم الويب (عربي RTL + English + Türkçe) — يخدمها الخادم على /dashboard
├── mobile/      تطبيق Flutter (Android + iOS)
├── docs/        API، الصلاحيات، قاعدة البيانات، الأمان، الاختبارات
├── deploy/      سكربت تهيئة قاعدة البيانات لـ Docker
└── docker-compose.yml
```

## التشغيل السريع (للتطوير)

المتطلبات: Node.js 20+ و PostgreSQL 14+.

```bash
# 1) قاعدة البيانات (مستخدم عادي، ليس superuser)
sudo -u postgres psql -c "CREATE ROLE edu LOGIN PASSWORD 'edu';" -c "CREATE DATABASE edu OWNER edu;"

# 2) الخادم
cd edu-platform/backend
npm install
npm run seed -- --demo        # ينشئ الجداول + مدرسة وجامعة تجريبيتين مع حسابات اختبار
npm start                     # http://localhost:4000  — لوحة التحكم: http://localhost:4000/dashboard/
```

متغيرات البيئة كلها موثقة في [`.env.example`](.env.example). في التطوير تعمل القيم الافتراضية؛ في الإنتاج يرفض الخادم التشغيل بدون الأسرار.

## حسابات الاختبار (بيانات تجريبية فقط — كلمة المرور لكل الحسابات: `Demo12345`)

| المؤسسة | الحساب | الدور |
|---|---|---|
| المنصة | `admin@platform.test` | مدير المنصة الرئيسي |
| مدرسة النور (`demo-school`) | `principal@demo-school.test` | مدير المدرسة |
| | `vice@demo-school.test` | نائب المدير |
| | `supervisor@demo-school.test` | مشرف تعليمي |
| | `staff@demo-school.test` | موظف إداري |
| | `teacher.math@demo-school.test`، `teacher.science@…`، `teacher.lang@…` | مدرسون |
| | `student1@…` ، `student2@…` (الصف الأول – A)، `student3@…` (الصف الثاني – A) | طلاب |
| | `parent@demo-school.test` (أب لطفلين: يوسف وعمر، هاتف `+963900000001` للدخول برمز SMS) | ولي أمر |
| | `parent2@demo-school.test` (أم مريم) | ولي أمر |
| جامعة المستقبل (`demo-university`) | `president@demo-university.test` | رئيس الجامعة |
| | `prof.algo@…`، `prof.db@…` | دكاترة |
| | `student@demo-university.test` | طالبة جامعية |

في وضع التطوير يظهر رمز SMS في الرد (`dev_code`) بدل إرساله.

## الاختبارات

```bash
cd edu-platform/backend
sudo -u postgres psql -c "CREATE DATABASE edu_test OWNER edu;"   # مرة واحدة
npm test
```
66 اختباراً تعمل على قاعدة بيانات حقيقية (تُمسح وتُبنى من جديد في كل تشغيل)، وتعمل تلقائياً على GitHub Actions. التفاصيل وربطها بشرط التسليم النهائي في [`docs/TESTING.md`](docs/TESTING.md).

## النشر

- **Docker:** `cp .env.example .env` ثم املأ الأسرار، ثم `docker compose up -d` (قاعدة بيانات + الخادم ولوحة التحكم + نسخ احتياطي يومي). ثم أنشئ مدير المنصة: `docker compose exec api npm run seed` مع `SUPER_ADMIN_EMAIL` و `SUPER_ADMIN_PASSWORD`.
- **منصات مثل Railway / Render:** خدمة Node من مجلد `edu-platform/backend` + PostgreSQL مُدار + قرص دائم لـ `STORAGE_DIR`.
- ضع الخادم خلف HTTPS (load balancer / proxy)، و`PUBLIC_BASE_URL` بعنوان https.
- النسخ الاحتياطي والاستعادة: [`docs/DATABASE.md`](docs/DATABASE.md#النسخ-الاحتياطي-والاستعادة).
- التطبيق: [`mobile/README.md`](mobile/README.md).

## الوثائق
- [API](docs/API.md) · [الصلاحيات](docs/PERMISSIONS.md) · [قاعدة البيانات والعزل](docs/DATABASE.md) · [الأمان](docs/SECURITY.md) · [الاختبارات](docs/TESTING.md)

## حالة المتطلبات (مقارنة بوثيقة المشروع)

STATUS_TABLE_PLACEHOLDER
