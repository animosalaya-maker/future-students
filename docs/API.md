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
| POST | `/google/register` | `{signup_token, role: parent/student/teacher/staff/principal, proof?, full_name?, phone?, locale?, institution_code (not principal), student_no? (student), children?: [{student_no, date_of_birth, relation}] (parent), new_institution?: {name, type: school/university, country?, city?, phone?, address?} (principal)}` | Creates a **pending** account. `teacher` becomes `professor` at a university. A principal applies for a NEW institution (pending until the platform admin approves). → `{status:'pending', waiting_for: institution/platform, role, institution{name, code, type}, child_links[{student_no, found}]}`. Errors: `signup_expired`, `institution_code_required`, `institution_not_found`, `registration_closed`, `duplicate_account`, `new_institution_required` |
| POST | `/refresh` | `{refresh_token}` | → new session (old refresh token is revoked; reuse revokes all sessions) |
| POST | `/logout` | `{device_token?}` | auth required |
| POST | `/logout-all` | – | |
| POST | `/change-password` | `{current_password, new_password}` | 8+ chars, letters and digits |
| POST | `/signup/otp` | `{phone}` | Sends a 6-digit code to the phone used for sign-up (3 per 10 min; `dev_code` in development) |
| POST | `/signup` | `{phone, otp_code, password, email?, role: parent/student/teacher/staff/principal, full_name, institution_code (not principal), student_no?, children?[], new_institution? {name, type, city, country, phone, address, license_no}, proof? {national_id, employee_no, job_title, note}}` | Sign-up on the website/app with a verified phone + password → same answer as `/google/register` (pending) |
| POST | `/signup/proof` | multipart `files` (≤5, photos/PDF) + `kind` (id_card, certificate, license, appointment_letter, student_card, family_book, other); header `X-Signup-Token: <proof_upload_token>` | Proof documents for the pending request (token from the sign-up answer, valid 2 h; ≤10 per request) |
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
`GET/POST /institutions` (`?approval_status=pending` for applications) · `POST /institutions/:id/approve {code?, note?}` (activates the institution and its principal) · `POST /institutions/:id/reject {note}` · `GET /institutions/:id/signup-documents` (applicant + proof documents with 5-min links) · `PATCH /institutions/:id` (`is_active:false` suspends; `subscription_status`) · `POST /institutions/:id/principal` `{full_name, email|phone, password?}` → `{user, temporary_password}`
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
- `GET /:id` (profile, student info, parents, children, teaching) · `PATCH /:id` `{full_name?, email?, phone?, status: active|suspended, roles?, student_no?, date_of_birth?, employee_no?, specialization?}` (activating a `pending` user approves the registration; pending users carry `signup_note {role, method, student_no, children, proof, license_no}`, `proof_count`, `phone_verified_at`) · `GET /:id/signup-documents` (proof documents; open with `/api/files/:id/link`) · `POST /:id/reset-password` → `{temporary_password}`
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

---

## Service modules (phase 6)
Money is `numeric(12,2)` (JSON numbers, max 2 decimals); each institution has one `currency` (ISO code, `GET/PATCH /api/fees/settings`). Every module has `GET /settings` and `PATCH /settings` (principal / `institution.settings`).
New permissions: `fees.manage`, `fees.view` (admins + staff), `transport.manage`, `library.manage`, `admissions.manage` (admins + staff), `staff.manage` (principal / president / vice), `leave.request` (all employees), `bookings.create` (employees), `bookings.manage` (admins + staff).
New notification types: `fee_invoice_issued, fee_payment_received, fee_due_soon, fee_overdue, bus_assigned, bus_trip_started, bus_student_boarded, bus_student_absent, bus_student_dropped_off, bus_delay, bus_message, library_reservation_ready, admission_submitted, admission_enrolled, leave_request_submitted, leave_request_decided, booking_requested, booking_decided`.

### Fees & invoices — `/api/fees`
- Settings: `{currency, fee_reminder_days}` (reminder N days before the due date).
- Fee types: `GET /types` · `POST /types {name, category: tuition|transport|books|uniform|exam|other, default_amount}` · `PATCH /types/:id`
- Plans: `GET /plans` · `GET /plans/:id` · `POST /plans {name, academic_year_id?, class_id?, stage_id?, notes?, items:[{fee_type_id, amount?}], installments:[{due_on, amount?, label?}] | schedule:{count, first_due_on, every_months}}` — installments without amounts (or a schedule) split the total equally, the rounding remainder goes on the last one; explicit amounts must add up (400 `installments_total_mismatch`) · `PATCH /plans/:id {name?, notes?, is_active?}`
- `POST /plans/:id/assign {student_ids? | section_id? | class_id?, discount?: {type: percent|fixed, value, category?: scholarship|sibling|staff_child|merit|other, reason?}}` → one invoice per installment per student (discount spread proportionally). Students who already have the plan are returned in `skipped`. 400 `discount_exceeds_total`, `invalid_discount`.
- `GET /student-plans?student_id&plan_id` · `POST /student-plans/:id/cancel {reason}` (cancels its invoices; 409 `invoice_has_payments`)
- Invoices: `GET /invoices?student_id&section_id&class_id&status=unpaid,partially_paid,paid,overdue,cancelled&from&to&q` (finance staff: all; parents: verified children; students: own) · `GET /invoices/:id` (+ `payments[]`) · `POST /invoices {student_user_id, fee_type_id?, description, amount, discount?, due_on}` (one-off) · `POST /invoices/:id/cancel {reason}`
  Invoice: `{number (INV-000001), amount, discount, total, paid_amount, balance, due_on, status}`. Status is `overdue` as soon as an unpaid/partially paid invoice passes its due date.
- `POST /invoices/:id/payments {amount, method: cash|bank|card|online, reference?, notes?, paid_at?}` → `{payment (receipt_no RCP-…), invoice}`; partial payments allowed, 400 `amount_exceeds_balance` (`details.balance`), 409 `invoice_already_paid` / `invoice_cancelled`.
- `POST /payments/:id/refund {amount, reason, method?}` → refund receipt `RFD-…` (400 `amount_exceeds_refundable`) · `GET /payments/:id` (receipt) · `GET /payments?from&to&student_id&method`
- `GET /students/:id/balance` → `{student, currency, totals{gross, discount, billed, paid, balance, overdue, next_due_on}, plans[], invoices[], payments[]}` (finance staff, the student, verified parents) · `GET /my` → `{currency, students:[{id, full_name, totals}]}` (parent: children, student: self)
- Reports (`fees.view`): `GET /reports/summary?from&to` → `{totals{invoices, billed, discount, collected, outstanding, overdue}, by_class[], by_month[], collections_by_month[{month, received, refunded}]}` · `GET /reports/debtors?overdue_only=true&min_balance&section_id` → students with balance, overdue amount, guardians' contacts.
- Scheduler (every 10 min): marks overdue invoices, notifies parents (and adult students) once `fee_reminder_days` before the due date and once when overdue (`reminder_due_sent_at`, `reminder_overdue_sent_at`).

### School transport — `/api/transport`
- Buses: `GET/POST /buses {name, plate, capacity, driver_name?, driver_phone?, escort_user_id?, escort_name?}` · `PATCH/DELETE /buses/:id` (409 `capacity_below_riders`)
- Routes: `GET /routes` · `GET /routes/:id` (stops + riders; staff or the bus escort) · `POST /routes {name, bus_id?, stops:[{name, pickup_time?, dropoff_time?, lat?, lng?}]}` · `PATCH/DELETE /routes/:id` · `POST /routes/:id/stops {…, seq?}` (insert in order) · `PATCH/DELETE /stops/:id` (409 `stop_in_use`)
- Riders: `GET /assignments?route_id&student_id` · `POST /assignments {student_ids[], route_id, stop_id}` (moves a student from any other route; 409 `bus_full` with `details{capacity, riders}`) · `DELETE /assignments/:id`
- Trips (staff with `transport.manage`, or the bus escort): `POST /trips {route_id, direction: to_school|from_school, message?}` (today; 409 `trip_already_started`) → parents notified · `POST /trips/:id/records {records:[{student_user_id, status: boarded|absent|dropped_off}]}` → that student's parents notified · `POST /trips/:id/events {kind: delay|message, delay_minutes?, message}` → all parents on the route · `POST /trips/:id/complete` · `GET /trips?date&route_id` · `GET /trips/:id`
- `GET /my?student_id=` (parents: verified children; students: self) → `[{student_id, route{name, stops[]}, bus{plate, driver_name, driver_phone, escort_name}, stop{name, pickup_time, dropoff_time, lat, lng}, trips:[{direction, status, my_status, events[]}]}]`

### Library — `/api/library`
- Settings: `{library_max_loans (3), library_loan_days (14)}`; a loan can be renewed twice.
- Catalog (everyone): `GET /books?q&category&digital=true` (with `available_copies, on_loan, held, waiting, has_digital, my_loan_id, my_reservation_status`) · `GET /books/:id` · `GET /categories` · `GET /books/:id/read` → signed link to the e-book
- Librarian: `POST /books {title, author?, isbn?, category?, publisher?, published_year?, description?, copies_total, digital_file_id?}` (the e-book file must be uploaded by the librarian and not sensitive: 400 `invalid_file`; it then becomes readable by every member through `GET /api/files/:id/link`) · `PATCH /books/:id` · `DELETE /books/:id` (deactivates)
- Loans: `POST /loans {book_id, user_id, due_on?}` (409 `max_loans_reached`, `has_overdue_loans`, `already_borrowed`, `no_copies_available` — copies held for the reservation queue count as taken) · `POST /loans/:id/return` (next reader in the queue is notified) · `POST /loans/:id/renew` (librarian or borrower; 409 `book_reserved`, `max_renewals`, `loan_overdue`) · `GET /loans?status=active|overdue|returned|all&user_id&book_id` (others: own; parents: `user_id` of a verified child) · `GET /loans/overdue`
- Reservations: `POST /books/:id/reserve` → `{status: waiting|ready, position}` · `GET /reservations?book_id` · `DELETE /reservations/:id` · `GET /my` → `{max_loans, active_loans, can_borrow, loans[], reservations[]}`

### Admissions — `/api/public` (no login) and `/api/admissions` (`admissions.manage`)
- `GET /api/public/institutions/:code/admissions` → `{institution, open, stages[], classes[]}`
- `POST /api/public/institutions/:code/admissions {child_name, date_of_birth, gender?, desired_class_id?, desired_stage_id?, desired_level?, previous_school?, guardian_name, guardian_relation, guardian_phone (E.164), guardian_email?, applicant_notes?}` → `{id, number (APP-000001), status}`. Limited per IP (`ADMISSIONS_RATE_PER_HOUR`, default 10 → 429 `too_many_applications`); 409 `duplicate_application`; 403 `admissions_closed` (setting `admissions_open`). No anonymous uploads: the office attaches documents later. Admins and staff are notified.
- `GET /api/admissions?status&q&class_id` · `GET /summary` · `GET /:id` (+ `events[]`, `documents[]`) · `PATCH /:id` (edit data, `staff_notes`)
- `POST /:id/status {status, note?}` — `submitted → under_review | accepted | rejected | waitlisted`, …; `rejected` needs a note; 409 `invalid_transition` (with `details.allowed`) · `POST /:id/interview {interview_at, location?, note?}` → `interview_scheduled` · `POST /:id/documents {file_ids, kind: birth_certificate|id_card|previous_report|photo|medical|other}`
- `POST /:id/enroll {section_id, student_email? | student_phone?, student_no?, student_password?, create_parent (true), parent_user_id?, parent_email?, parent_phone?, parent_password?}` (accepted only, 409 `not_accepted`) → creates the student in the section and the guardian's parent account (verified link), or links an existing parent with the guardian's phone/email (siblings) → `{application, student{user, temporary_password}, parent{user, temporary_password?, existing}}`

### Staff & leave — `/api/staff`
- Settings: `{annual_leave_days (14)}` (per-person override in the profile).
- `GET /` (`staff.manage`) → employees with profile, `on_leave_today` · `GET /:userId` (self or `staff.manage`; + `leave_balance`) · `PUT /:userId {employee_no?, job_title?, department?, hire_date?, contract_type: full_time|part_time|contract|temporary|volunteer, salary?, annual_leave_days?, notes?}` — `salary` is returned to and changed by the principal / president only (403 `salary_principal_only`)
- Leave (`leave.request`): `POST /leaves {kind: annual|sick|emergency|unpaid, starts_on, ends_on, reason?, file_ids?}` (calendar days; 400 `insufficient_leave_balance`, `date_in_past` (annual/unpaid), `leave_spans_years`; 409 `overlapping_leave`) → admins notified · `GET /leaves?status&user_id&from&to` (own; all with `staff.manage`) · `GET /leaves/:id` · `POST /leaves/:id/cancel` (own, pending)
- `POST /leaves/:id/approve {note?}` · `POST /leaves/:id/reject {note}` (`staff.manage`; 403 `cannot_decide_own_leave`, 409 `already_decided`) → requester notified. Approving a teacher's / professor's leave calls `onTeacherLeaveApproved()` (`src/lib/hooks.js`) in the same transaction.
- `GET /leave-balance?user_id&year` → `{allowance, used, pending, remaining, available, approved_by_kind[]}`

### Room & lab bookings — `/api/bookings`
- Settings: `{bookings_need_approval (false)}`. Times are institution-local `HH:MM`.
- `GET /availability?date&room_id&kind` → rooms with `busy[]` (bookings and timetable lessons) · `GET /?date&from&to&room_id&status&mine=true` · `GET /:id`
- `POST / {room_id, date, starts_at, ends_at, purpose}` (`bookings.create`) → `approved`, or `pending` when approval is required (admins notified). 409 `booking_conflict` (`details.conflicts[]`), `room_in_use_by_timetable`; 400 `date_in_past`.
- `POST /:id/approve` · `POST /:id/reject {note}` (`bookings.manage`) · `POST /:id/cancel` (owner or manager) → booker notified.
