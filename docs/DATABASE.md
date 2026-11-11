# قاعدة البيانات

PostgreSQL 16. المخطط الكامل في [`backend/migrations/001_init.sql`](../backend/migrations/001_init.sql) (يُطبَّق تلقائياً عند تشغيل الخادم أو بـ `npm run migrate`).

## عزل بيانات المؤسسات (Multi-tenant)

- كل جدول خاص بمؤسسة فيه عمود `institution_id`.
- كل هذه الجداول عليها **Row Level Security** مع `FORCE` (تنطبق حتى على مالك الجداول):
  `USING (app_bypass() OR institution_id = app_tenant())`.
- الخادم يفتح كل طلب داخل معاملة (transaction) ويضبط `app.institution_id` لمؤسسة المستخدم، فلا يمكن لأي استعلام — حتى لو نسي المبرمج شرط `WHERE` — أن يقرأ أو يكتب بيانات مؤسسة أخرى. هذا مُختبَر في `test/02-isolation-rbac.test.js`.
- الوضع المنصّي (`app.bypass_rls = on`) يُستخدم فقط في كود تسجيل الدخول ولوحة مدير المنصة والنسخ الاحتياطي.
- ⚠️ يجب أن يتصل الخادم بمستخدم قاعدة بيانات **عادي** (ليس superuser وليس BYPASSRLS)، وإلا يتجاوز Postgres سياسات العزل. الخادم يرفض التشغيل في الإنتاج إذا كان المستخدم superuser.
- ملاحظة: العزل على مستوى قاعدة البيانات هو حماية إضافية ضد أخطاء الكود؛ من يملك كلمة سر قاعدة البيانات يستطيع تجاوزه، لذلك تُحفظ بيانات الاتصال كأسرار على الخادم فقط.

## الجداول

| المجموعة | الجداول |
|---|---|
| المنصة | `institutions`, `institution_settings`, `plans`, `subscriptions`, `payments`, `languages`, `platform_settings`, `error_reports` |
| الهوية | `users`, `user_roles`, `permissions`, `role_permissions`, `sessions`, `otp_codes`, `login_attempts`, `device_tokens` |
| الهيكل | `academic_years`, `semesters`, `holidays`, `stages` (مدرسة), `colleges`, `departments` (جامعة), `classes`, `sections`, `rooms`, `subjects`, `courses` |
| الأشخاص | `students`, `teachers`, `parents`, `parent_student_relations`, `enrollments`, `teacher_assignments` |
| التعليم | `timetables`, `timetable_periods`, `assignments`, `assignment_attachments`, `assignment_submissions`, `submission_attachments`, `exams`, `exam_questions`, `exam_attempts`, `grades`, `certificates` |
| الحضور والغياب | `attendance`, `absence_requests`, `absence_attachments`, `absence_request_events` |
| التواصل | `announcements`, `announcement_attachments`, `messages`, `message_reports`, `user_blocks`, `notifications` |
| الرقابة | `audit_logs` (إضافة فقط — trigger يمنع UPDATE / DELETE / TRUNCATE) |
| الملفات | `files` (مخزنة خارج قاعدة البيانات، روابط تنزيل موقّعة مؤقتة) |

قيود مهمة في قاعدة البيانات نفسها:
- لا حساب مكرر لنفس البريد / الهاتف / حساب Google داخل نفس المؤسسة (فهارس فريدة).
- طالب واحد في شعبة نشطة واحدة فقط.
- سجل حضور واحد لكل طالب/يوم/حصة.
- علامة واحدة لكل طالب لكل وظيفة/امتحان، والعلامة لا تتجاوز العلامة العظمى.
- حصة واحدة لكل رقم حصة في اليوم للشعبة.

## المخطط (ERD مختصر)

```mermaid
erDiagram
  institutions ||--|| institution_settings : has
  institutions ||--o{ users : has
  users ||--o{ user_roles : has
  institutions ||--o{ classes : has
  stages ||--o{ classes : groups
  colleges ||--o{ departments : has
  departments ||--o{ classes : "study years"
  classes ||--o{ sections : has
  sections ||--o{ enrollments : has
  users ||--o{ enrollments : "student"
  users ||--o{ parent_student_relations : "parent"
  users ||--o{ parent_student_relations : "student"
  users ||--o{ teacher_assignments : teacher
  sections ||--o{ teacher_assignments : ""
  subjects ||--o{ teacher_assignments : ""
  sections ||--|| timetables : "active"
  timetables ||--o{ timetable_periods : has
  sections ||--o{ assignments : ""
  assignments ||--o{ assignment_submissions : ""
  sections ||--o{ exams : ""
  exams ||--o{ exam_questions : ""
  exams ||--o{ exam_attempts : ""
  users ||--o{ grades : student
  users ||--o{ attendance : student
  users ||--o{ absence_requests : student
  absence_requests ||--o{ absence_attachments : ""
  absence_requests ||--o{ absence_request_events : history
  absence_requests ||--o{ attendance : "approved -> excused_approved"
  timetable_periods ||--o{ absence_requests : "lecture scope"
  files ||--o{ absence_attachments : ""
  users ||--o{ notifications : ""
  users ||--o{ messages : ""
  institutions ||--o{ audit_logs : ""
```

## النسخ الاحتياطي والاستعادة

- `backend/scripts/backup.sh`: نسخة مضغوطة من قاعدة البيانات + أرشيف الملفات المرفوعة، مع حذف النسخ الأقدم من `RETENTION_DAYS` (افتراضياً 14 يوم). في `docker-compose.yml` خدمة `backup` تشغله يومياً.
- `backend/scripts/restore.sh <db.dump> [files.tar.gz]`: الاستعادة.
- تمت تجربة نسخ ← استعادة على قاعدة جديدة والتأكد من تطابق عدد السجلات.
- **مهم:** انسخ مجلد النسخ الاحتياطية إلى تخزين خارجي (Object Storage مع versioning). جرّب الاستعادة على قاعدة تجريبية مرة كل شهر.
