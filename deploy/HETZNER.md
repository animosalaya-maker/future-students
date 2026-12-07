# نشر «طلاب المستقبل» على سيرفر Hetzner

كل شي بيشتغل على سيرفر واحد: قاعدة البيانات + الخادم ولوحة التحكم + HTTPS تلقائي (Caddy) + نسخة احتياطية يومية.

## المطلوب
- سيرفر Hetzner Cloud بنظام **Ubuntu 24.04** (يكفي CX22 للبداية: 2 معالج، 4GB رام). للمدارس الكثيرة: CX32 أو أكبر.
- **دومين** (مثلاً `app.futurestudents.com`) وسجل **A** فيه يشاور على IP السيرفر.

## التنصيب لأول مرة (مرة وحدة)
```bash
ssh root@IP-السيرفر
git clone https://github.com/animosalaya-maker/future-students.git
cd future-students
sudo ./deploy/install.sh
```
السكربت:
1. بينصّب Docker إذا مو موجود.
2. بيفتح بالجدار الناري بس المنافذ 22 و80 و443 (قاعدة البيانات ما بتنفتح للإنترنت أبداً).
3. بيسألك عن الدومين وإيميل مدير المنصة، وبيولّد كل كلمات السر والمفاتيح السرية عشوائياً بملف `.env` (ما بينرفع على GitHub).
4. بيطبع **كلمة سر مدير المنصة** — احفظها وغيّرها بعد أول دخول.
5. بيشغّل كل شي، وبعد دقيقة بتفتح: `https://الدومين/dashboard/`

> المستودع Private: على السيرفر استعمل `git clone` مع **Deploy key** أو Personal Access Token للقراءة فقط.

## التحديث (كل ما ينرفع شغل جديد)
```bash
cd future-students && ./deploy/update.sh
```
بيسحب آخر نسخة، وبيبني، وبيطبّق تحديثات قاعدة البيانات تلقائياً بدون ما يضيع أي شي.

## إعدادات إضافية بملف `.env`
| المتغير | لشو |
|---|---|
| `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` / `TWILIO_FROM` | الدخول برمز SMS |
| `GOOGLE_CLIENT_IDS` | الدخول بحساب Google (معرّفات Android/iOS/Web من Google Cloud) |
| `FCM_SERVICE_ACCOUNT_JSON` | إشعارات الموبايل (من Firebase، على سطر واحد) |
| `DEMO_DATA=true` | تحميل المدرسة والجامعة التجريبيتين (للتجربة فقط، مش للإنتاج) |

بعد أي تعديل: `docker compose up -d`

## النسخ الاحتياطي
- تلقائي كل يوم بمجلد `backups/` (قاعدة البيانات + الملفات المرفوعة)، وبينحذف الأقدم من 14 يوم.
- **مهم:** فعّل **Backups** من لوحة Hetzner للسيرفر كمان، أو انسخ مجلد `backups/` لـ Hetzner Storage Box.
- الاستعادة:
```bash
docker compose exec -T db sh -c 'PGOPTIONS="-c app.bypass_rls=on" pg_restore --clean --if-exists --no-owner -U postgres -d edu' < backups/db-XXXX.dump
```

## أوامر مفيدة
```bash
docker compose ps                  # حالة الخدمات
docker compose logs api --tail 100 # سجل الخادم
docker compose restart api         # إعادة تشغيل الخادم
```

## الأمان
- الخادم بيشتغل بحساب قاعدة بيانات **محدود** (`edu_app`)، فعزل بيانات كل مدرسة مطبّق من قاعدة البيانات نفسها.
- حساب `postgres` الإداري بيستعمل بس للتحديثات والنسخ الاحتياطي.
- HTTPS إجباري مع شهادة مجانية بتتجدد لحالها.
