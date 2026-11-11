# API Reference

Base URL: `/api`. JSON in/out. All dates `YYYY-MM-DD`, timestamps ISO-8601, ids UUID.

**Auth:** `Authorization: Bearer <access_token>` (15 min). Refresh with the refresh token (30 days, rotates on every use).
**Super admin** acting inside an institution: add header `X-Institution-Id: <id>` (gets principal-level rights there; every action is audited).

**Errors:** `{ "error": { "code": "lead_time_not_met", "message": "...", "details": {...} } }` with HTTP 400/401/403/404/409/413/429/500.
Clients should switch on `code` (stable, English) and show their own translated text.

Roles: `super_admin, school_principal, university_president, vice_principal, supervisor, teacher, professor, student, parent, staff`.
"Admin" below = principal / president / vice principal. Permissions per role: [`PERMISSIONS.md`](PERMISSIONS.md).

---

## Auth — `/api/auth`
| Method | Path | Body | Notes |
|---|---|---|---|
| POST | `/login` | `{identifier, password, institution_code?}` | identifier = email or E.164 phone. 409 `choose_institution` with `details:[{code,name}]` when the person has accounts in several institutions → resend with `institution_code`. 429 `login_locked` after 5 failures / 15 min |
| POST | `/otp/request` | `{phone}` | Sends a 6-digit SMS code (5 min). In development the response includes `dev_code` |
| POST | `/otp/verify` | `{phone, code, institution_code?}` | → session |
| POST | `/google` | `{id_token, institution_code?}` | Google ID token (Google Sign-In / Firebase). Needs `GOOGLE_CLIENT_IDS`. No account yet → 404 `google_signup_required` with `details: {signup_token (30 min), email, full_name}` |
| GET | `/institutions?q=` | – | Public search (2+ chars) of approved institutions that accept sign-ups → `[{code, name, type, city, country}]` |
| POST | `/google/register` | `{signup_token, role: parent/student/teacher/staff/principal, full_name?, phone?, locale?, institution_code (not principal), student_no? (student), children?: [{student_no, date_of_birth, relation}] (parent), new_institution?: {name, type: school/university, country?, city?, phone?, address?} (principal)}` | Creates a **pending** account. `teacher` becomes `professor` at a university. A principal applies for a NEW institution (pending until the platform admin approves). → `{status:'pending', waiting_for: institution/platform, role, institution{name, code, type}, child_links[{student_no, found}]}`. Errors: `signup_expired`, `institution_code_required`, `institution_not_found`, `registration_closed`, `duplicate_account`, `new_institution_required` |
| POST | `/refresh` | `{refresh_token}` | → new session (old refresh token is revoked; reuse revokes all sessions) |
| POST | `/logout` | `{device_token?}` | auth required |
| POST | `/logout-all` | – | |
| POST | `/change-password` | `{current_password, new_password}` | 8+ chars, letters and digits |
| POST | `/register` | `{institution_code, role: parent/student/teacher/professor, full_name, email?, phone?, password, student_no?}` | Self registration (if institution allows). Account is `pending` until approved |

Session response:
```json
{ "access_token": "...", "refresh_token": "...", "token_type": "Bearer",
  "user": { "id", "institution_id", "full_name", "email", "phone", "locale", "status", "must_change_password", "roles": ["parent"] } }
```

## Me — `/api/me`
- `GET /me` → user + `roles`, `permissions[]`, `institution{ name, type, timezone, absence_lead_days, allow_emergency_absence, allow_student_absence_requests, document_required_reasons[] ... }`, `student{section_id, section_name}` (students). `institution.today` = today's date in the institution's time zone.
- `PATCH /me` `{locale?, notification_prefs?: {"assignment_created": false}}`
- `GET /me/children` → parent's verified children `[{id, full_name, relation, student_no, section_id, section_name}]`
- `POST /me/devices` `{token, platform: android|ios|web}` — FCM token

## Notifications — `/api/notifications`
`GET /?unread=true&before=<ts>` (50 per page) · `GET /unread-count` · `POST /:id/read` · `POST /read-all`
Notification: `{id, type, title, body, data:{...ids}, read_at, created_at}`.
Types: `assignment_created, assignment_updated, assignment_due_soon, assignment_graded, submission_received, timetable_changed, announcement, absence_recorded, absence_request_submitted, absence_request_decided, absence_request_reopened, absence_request_cancelled, absence_approved_info, exam_scheduled, exam_results, exam_needs_grading, grade_published, message, admin_message, message_reported, registration_pending, account_approved, parent_link_verified, certificate_issued`.

---

## Platform (super admin) — `/api/platform`
`GET /stats` (schools, universities, teachers, students, parents, active_users_7d, open_errors) · `GET /usage` (per institution)
`GET/POST /institutions` (`?approval_status=pending` for applications) · `POST /institutions/:id/approve {code?, note?}` (activates the institution and its principal) · `POST /institutions/:id/reject {note}` · `PATCH /institutions/:id` (`is_active:false` suspends; `subscription_status`) · `POST /institutions/:id/principal` `{full_name, email|phone, password?}` → `{user, temporary_password}`
`GET/POST /plans` · `PATCH /plans/:id` · `GET/POST /subscriptions` · `GET/POST /payments` · `GET /languages` · `PUT /languages/:code` · `GET /settings` · `PUT /settings/:key {value}` · `GET /errors` · `POST /errors/:id/resolve` · `GET /audit?institution_id&action&before_id` (200 per page)

Institution body: `{name, code (a-z0-9-), type: school|university, country?, city?, address?, phone?, email?, subscription_status?, timezone?, default_locale?}`

## Institution — `/api/institution`
`GET /` → institution + `settings` · `PATCH /` `{name?, address?, ..., logo_file_id?, settings: {timezone, absence_lead_days, allow_emergency_absence, allow_student_absence_requests, document_required_reasons[], admin_can_override_decision, notify_parents_on_absence, notify_parents_on_late, allow_self_registration, mandatory_notification_types[]}}` (principal)

## Academic structure — `/api/structure`
Generic CRUD (`GET /x`, `POST /x`, `PATCH /x/:id`, `DELETE /x/:id`) for:
`academic-years {name, starts_on, ends_on, is_current}`, `semesters {academic_year_id, name, starts_on, ends_on}`, `holidays`, `stages {name, sort}` (school), `colleges {name}`, `departments {name, college_id}` (university), `classes {name, level, stage_id?, department_id?}`, `rooms {name, kind, capacity}`, `subjects {name, code?, department_id?, credits?}`, `courses {subject_id, class_id, semester_id, title}`.
Sections (class groups, e.g. "الصف الأول – A"): `GET /sections` (only those the user is connected to, admins: all; includes `display_name`, `student_count`) · `GET /sections/:id` (students, teachers+subjects) · `POST /sections {class_id, name, homeroom_teacher_id?}` · `PATCH` · `DELETE`.

## Users — `/api/users`
- `GET /?role=&q=&status=&section_id=` → `[{id, full_name, email, phone, status, roles[], student_no, section_id, section_name, last_active_at}]`
- `POST /` `{full_name, email?, phone?, password?, roles[], student_no?, section_id?, date_of_birth?, employee_no?, specialization?, children?[], relation?}` → `{user, temporary_password}`. 409 `duplicate_account`.
- `GET /:id` (profile, student info, parents, children, teaching) · `PATCH /:id` `{full_name?, email?, phone?, status: active|suspended, roles?, student_no?, date_of_birth?, employee_no?, specialization?}` (activating a `pending` user approves the registration; pending users carry `signup_note {role, student_no, children}`) · `POST /:id/reset-password` → `{temporary_password}`
- `POST /import` multipart `file` (.xlsx/.csv), `?dry_run=true`. Columns (Arabic or English headers): `full_name|الاسم, email|البريد, phone|الهاتف, role|الدور (طالب/مدرس/دكتور/ولي أمر/موظف), student_no|رقم الطالب, section|الشعبة ("الصف الأول – A"), password, parent_of|رقم الابن`. → `{total, created, failed, results:[{row, ok, error?, temporary_password?}]}`
- `POST /:id/enroll {section_id}` · `POST /:id/parental-consent`

Parent links `/api/parent-links`: `GET /?pending=true` · `POST / {parent_user_id, student_user_id, relation}` (verified) · `POST /request {student_no, date_of_birth, relation}` (parent asks; pending) · `POST /:id/verify` · `DELETE /:id`
Teacher assignments `/api/teacher-assignments`: `GET /?teacher_id=` · `POST / {teacher_user_id, section_id, subject_id, planned_assignments?, planned_exams?}` · `DELETE /:id`

## Files — `/api/files`
`POST /` multipart `files` (max 10, 15 MB each; images, PDF, Word, Excel; `?sensitive=true`) → `[{id, original_name, mime_type, size_bytes}]`
`GET /:id/link` → `{url, expires_at, name, mime_type}` — a 5-minute signed link (after a permission check). Download with a plain GET of `url` (no auth header). Add `&inline=1` to preview images/PDFs in the browser.

## Homework — `/api/assignments`
- `POST /` `{section_id, subject_id, title, description?, instructions?, due_at, max_score?, file_ids?}` — teacher must be assigned to the section+subject (403 `not_assigned_to_section`). Notifies students + parents.
- `GET /?section_id=&student_id=&mine=true` → list with `subject_name, teacher_name, section_name, submissions_count, students_count, my_submission_status, my_score`
- `GET /:id` → + `attachments[]`; teachers/admins get `students[]` (who submitted / who did not, with files); students/parents (`?student_id=`) get `submission`
- `PATCH /:id`, `DELETE /:id` (soft)
- `POST /:id/submit` (student) `{answer_text?, file_ids?}` → status `submitted` or `late`
- `POST /:id/submissions/:sid/grade` `{score, feedback?}` → also creates a grade, notifies student + parents
- `POST /:id/students/:studentId/grade` `{score, feedback?}` — grade a student who did not submit (paper work, or zero)

## Timetable — `/api/timetables`
- `GET /section/:sectionId` → periods `[{id, day_of_week (0=Sun), specific_date, period_no, subject_name, teacher_name, room_name, starts_at, ends_at}]`
- `GET /my?date=&student_id=` → `{date, periods}` for the student / parent's child / teacher (applies one-off date changes)
- `PUT /section/:sectionId {periods:[...]}` replace weekly · `POST /section/:sectionId/periods` add (with `specific_date` = one-day change) · `PATCH /periods/:id` · `DELETE /periods/:id`
- Teacher / room clashes → 409 `teacher_clash` / `room_clash`. Every change notifies students, parents and teachers.

## Exams — `/api/exams`
- `POST /` `{section_id, subject_id, title, instructions?, duration_minutes, starts_at, ends_at, max_attempts, results_visibility: immediate|after_publish, questions:[{type: mcq, prompt, options[], correct_answer: index, points} | {type: true_false, correct_answer: bool} | {type: text} | {type: file}]}` (draft)
- `PATCH /:id` (draft only; sending `questions` replaces them) · `POST /:id/publish` · `GET /` · `GET /:id` (students see questions only during an open attempt, never answers)
- Student: `POST /:id/start` → attempt `{id, deadline_at}` · `PUT /attempts/:aid/answers {answers:{question_id: value | {file_id}}}` (autosave) · `POST /attempts/:aid/submit {answers?}` (objective questions auto-graded)
- Teacher: `GET /:id/attempts` · `POST /attempts/:aid/grade {scores:{question_id: points}}` (written/file questions) · `POST /:id/publish-results` (best attempt → grade; notifies)
- `GET /attempts/:aid` (scores hidden until results are visible) · `GET /:id/my-attempts` (student's own attempts); the list `GET /` includes `my_last_attempt_id`, `my_last_attempt_status`

## Grades — `/api/grades`
`GET /student/:id` → `{subjects:[{subject_name, items[], score, max, percent}], overall_percent, certificates[]}` (parents see only `visible_to_parent`)
`GET /section/:sectionId?subject_id=` · `POST / {section_id, subject_id, source: manual|evaluation|term_report, title, max_score, visible_to_parent, entries:[{student_user_id, score, comment?}]}` · `PATCH /:id` · `DELETE /:id` · `POST /certificates {student_user_id, title, file_id?}`

## Attendance — `/api/attendance`
- `POST /` `{section_id, date, timetable_period_id?, records:[{student_user_id, status: present|absent|late|excused|unexcused, note?}]}` — no future dates; approved-absence entries (`excused_approved`) are kept unless an admin overrides; parents notified per settings.
- `GET /section/:sectionId?date=&timetable_period_id=` → every student with current status and any absence request for that date
- `GET /student/:id?from=&to=` → `{summary:{present, absent, late, excused, unexcused, excused_approved}, records[]}`

## Absence requests — `/api/absence-requests`
Statuses: `draft, submitting (client-side only), pending, approved, rejected, cancelled, needs_admin_review`. Reasons: `illness, doctor_visit, family, travel, official_appointment, personal, other`.
- `POST /` `{student_user_id (parents), kind: advance|emergency, scope: full_day|lecture, absence_date, timetable_period_id (lecture), reason, details?, file_ids?, save_as_draft?}`
  - advance: `absence_date >= today + absence_lead_days` (institution time zone) else 400 `lead_time_not_met` with `details.earliest_date`
  - emergency: only for today, only if `allow_emergency_absence`; marked as emergency (not an advance request)
  - 400 `document_required` if the reason is in `document_required_reasons` and no file; 409 `duplicate_request` (with `details.existing_id`)
  - students may submit only if `allow_student_absence_requests`; parents only for verified children
  - notifies the responsible teacher(s) (lecture: its professor) and the principal / vice
- `PATCH /:id` `{kind?, absence_date?, reason?, details?, file_ids?}` (edit a draft) · `POST /:id/submit` (draft → pending)
- `GET /?status=pending,needs_admin_review&student_id=&section_id=&from=&to=&q=&kind=&limit=200&offset=0` — scoped: parent → own children, student → self, teacher → their classes, admin → all
- `GET /:id` → + `attachments[]`, `events[]` (full history), `can_review`, `can_reopen`
- `POST /:id/approve {note?}` · `POST /:id/reject {note}` (note required) — by the responsible teacher or admin. Approve writes `excused_approved` attendance for that date (or lecture), notifies parent + student + teachers. Already decided → 409 `already_decided` (a teacher cannot override another's rejection).
- `POST /:id/reopen {note}` (admin, if `admin_can_override_decision`) → `needs_admin_review` (removes the approved excuse); then only admins can approve/reject
- `POST /:id/cancel` (submitter / parent; pending, or approved before the date)
- `GET /reports/summary?from=&to=&section_id=` → `{totals{total, approved, rejected, pending, cancelled, emergency}, by_reason[], top_absent_students[], decisions[]}`

Medical files attached to requests are marked sensitive: only the submitter, student, verified parents, the class's teachers and admins can get a link, and each access is audited.

## Monitoring / reports / audit
- `GET /api/monitoring/teachers?days=30` → per teacher: `teaching[], assignments_total, assignments_recent, last_assignment_at, exams_total, grades_entered, attendance_records, attendance_sessions_recent, ungraded_submissions, actions_recent, planned_assignments, planned_exams, plan_completion (%), last_active_at`
- `GET /api/monitoring/teachers/:id` → `plan[]` (planned vs given per class/subject), `recent_assignments[]`, `activity[]` (audit log)
- `GET /api/reports/overview` (counts, attendance today + 30-day trend, pending requests) · `GET /api/reports/attendance?from&to&section_id` · `GET /api/reports/grades?semester_id`
- `GET /api/audit?actor_id&action&entity_id&from&to&before_id` — read only; the database rejects any UPDATE/DELETE on audit logs

## Communication
Announcements `/api/announcements`: `POST / {scope: institution|section|department, section_id?, department_id?, audience?: [roles], title, body, file_ids?}` (teachers: only their sections) · `GET /?section_id=` · `DELETE /:id`
Messages `/api/messages`: `GET /contacts` (who you may write to) · `GET /conversations` · `GET /with/:userId` · `POST / {recipient_user_id, body, file_id?}` · `POST /:id/report {reason}` · `POST /block/:userId` · moderation: `GET /reports?status=open` · `POST /reports/:id/resolve {action: dismiss|hide_message|hide_and_suspend_sender}`
Rules: students cannot use direct messages; parents ↔ administration and their children's teachers; teachers ↔ administration/colleagues.

`POST /api/client-errors {source, message, stack?}` — crash reports from apps (no auth).
