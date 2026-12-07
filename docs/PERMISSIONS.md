# الصلاحيات (RBAC)

هذا الجدول مولَّد من `backend/src/lib/rbac.js` (المصدر الوحيد للصلاحيات). الخادم يتحقق من كل صلاحية، والتطبيق والواجهة يخفيان الأزرار فقط.

| الصلاحية | الوصف | مدير المنصة | مدير المدرسة | مدير/رئيس الجامعة | نائب المدير/الوكيل | المشرف التعليمي | المدرس/الآنسة | الدكتور الجامعي | الطالب | ولي الأمر | الموظف الإداري |
|---|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| `platform.manage` | Manage institutions, plans, subscriptions, platform settings | ✅ |  |  |  |  |  |  |  |  |  |
| `institution.settings` | Edit institution profile and settings |  | ✅ | ✅ |  |  |  |  |  |  |  |
| `users.manage` | Create, edit, import, approve and suspend accounts |  | ✅ | ✅ | ✅ |  |  |  |  |  | ✅ |
| `users.view` | View the institution directory |  | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |  |  | ✅ |
| `structure.manage` | Manage stages, classes, sections, subjects, colleges, departments, rooms, years |  | ✅ | ✅ | ✅ |  |  |  |  |  | ✅ |
| `enrollment.manage` | Enroll students, link parents, assign teachers |  | ✅ | ✅ | ✅ |  |  |  |  |  | ✅ |
| `timetable.manage` | Create and change timetables |  | ✅ | ✅ | ✅ |  |  |  |  |  | ✅ |
| `assignments.create` | Create homework for assigned sections |  |  |  |  |  | ✅ | ✅ |  |  |  |
| `assignments.view_all` | View all homework in the institution |  | ✅ | ✅ | ✅ | ✅ |  |  |  |  |  |
| `exams.create` | Create exams for assigned sections |  |  |  |  |  | ✅ | ✅ |  |  |  |
| `exams.view_all` | View all exams in the institution |  | ✅ | ✅ | ✅ | ✅ |  |  |  |  |  |
| `grades.enter` | Enter grades for assigned sections |  |  |  |  |  | ✅ | ✅ |  |  |  |
| `grades.view_all` | View all grades in the institution |  | ✅ | ✅ | ✅ | ✅ |  |  |  |  |  |
| `attendance.record` | Record attendance |  | ✅ | ✅ | ✅ |  | ✅ | ✅ |  |  | ✅ |
| `attendance.view_all` | View attendance for the whole institution |  | ✅ | ✅ | ✅ | ✅ |  |  |  |  | ✅ |
| `absence.submit` | Submit absence requests |  |  |  |  |  |  |  | ✅ | ✅ |  |
| `absence.review` | Approve or reject absence requests |  | ✅ | ✅ | ✅ |  | ✅ | ✅ |  |  |  |
| `absence.reopen` | Reopen / override a decided absence request |  | ✅ | ✅ | ✅ |  |  |  |  |  |  |
| `monitoring.view` | Teacher monitoring dashboard |  | ✅ | ✅ | ✅ | ✅ |  |  |  |  |  |
| `audit.view` | Read the audit log | ✅ | ✅ | ✅ | ✅ |  |  |  |  |  |  |
| `reports.view` | Institution reports |  | ✅ | ✅ | ✅ | ✅ |  |  |  |  |  |
| `announcements.create` | Publish announcements |  | ✅ | ✅ | ✅ |  | ✅ | ✅ |  |  | ✅ |
| `messages.send` | Send direct messages |  | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |  | ✅ | ✅ |
| `messages.moderate` | Handle message reports, hide messages |  | ✅ | ✅ | ✅ |  |  |  |  |  |  |
| `certificates.issue` | Issue certificates |  | ✅ | ✅ | ✅ |  |  |  |  |  |  |
| `fees.manage` | Fee plans, invoices, payments, receipts and refunds (accountant work) |  | ✅ | ✅ | ✅ |  |  |  |  |  | ✅ |
| `fees.view` | View invoices, balances and fee reports of all students |  | ✅ | ✅ | ✅ |  |  |  |  |  | ✅ |
| `transport.manage` | Buses, routes, stops, riders and trip records |  | ✅ | ✅ | ✅ |  |  |  |  |  | ✅ |
| `library.manage` | Library catalog, loans, returns and reservations |  | ✅ | ✅ | ✅ |  |  |  |  |  | ✅ |
| `admissions.manage` | Review admission applications and enroll accepted applicants |  | ✅ | ✅ | ✅ |  |  |  |  |  | ✅ |
| `staff.manage` | Staff profiles and approval of leave requests |  | ✅ | ✅ | ✅ |  |  |  |  |  |  |
| `leave.request` | Submit own leave requests |  | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |  |  | ✅ |
| `bookings.create` | Book rooms and labs |  | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |  |  | ✅ |
| `bookings.manage` | Approve, reject and cancel room bookings |  | ✅ | ✅ | ✅ |  |  |  |  |  | ✅ |

## قيود إضافية على مستوى البيانات (فوق الجدول)

- **عزل المؤسسات:** كل استعلام يمر عبر Row Level Security في PostgreSQL؛ قاعدة البيانات نفسها ترفض قراءة أو كتابة صف لمؤسسة أخرى.
- **المدرس/الدكتور:** يرسل وظائف وامتحانات ويدخل علامات ويسجل حضوراً **فقط** للشعبة والمادة المكلف بها (`teacher_assignments`) أو كمربي صف.
- **مراجعة طلب الغياب:** المدرسون المكلفون بشعبة الطالب (أو دكتور المحاضرة المحددة في الجامعة) + المدير/النائب. بعد القرار لا يستطيع أحد تغييره إلا بإعادة فتح من الإدارة (`absence.reopen`) إذا سمحت سياسة المؤسسة.
- **ولي الأمر:** يرى فقط الأبناء المرتبطين بعلاقة **موثّقة** من الإدارة. العلامات المخفية عن الأهل (`visible_to_parent=false`) لا تظهر له.
- **المرفقات الطبية:** يراها فقط مقدّم الطلب، الطالب، أهله الموثقون، مدرسو شعبته، والإدارة. كل فتح يُسجّل في السجل الرقابي. المشرف والموظف ومدرسو الصفوف الأخرى لا يرونها.
- **الموظف الإداري:** لا يستطيع إنشاء أو تعديل حسابات إدارية (مدير/نائب) — فقط المدير.
- **الرسائل:** الطلاب لا يستخدمون الرسائل المباشرة (حماية الأطفال). ولي الأمر يراسل الإدارة ومدرسي أبنائه فقط. المدرس يراسل الإدارة والزملاء وأهالي طلابه.
- **السجل الرقابي:** لا يوجد أي API للتعديل أو الحذف، وقاعدة البيانات ترفض UPDATE/DELETE/TRUNCATE عليه.
- **مدير المنصة:** يدخل مؤسسة معينة فقط بإرسال `X-Institution-Id`، وكل ما يفعله يُسجل باسمه.
