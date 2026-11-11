-- Smart Education Platform - initial schema
-- Multi-tenant: every institution-owned row has institution_id and is protected
-- by Row Level Security. The API sets app.institution_id per transaction;
-- platform-level code (super admin, auth) sets app.bypass_rls = 'on'.

CREATE EXTENSION IF NOT EXISTS citext;

-- ---------------------------------------------------------------- helpers
CREATE OR REPLACE FUNCTION app_tenant() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.institution_id', true), '')::uuid
$$;
CREATE OR REPLACE FUNCTION app_bypass() RETURNS boolean LANGUAGE sql STABLE AS $$
  SELECT coalesce(current_setting('app.bypass_rls', true), '') = 'on'
$$;
CREATE OR REPLACE FUNCTION app_user() RETURNS uuid LANGUAGE sql STABLE AS $$
  SELECT nullif(current_setting('app.user_id', true), '')::uuid
$$;
CREATE OR REPLACE FUNCTION touch_updated_at() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END $$;

-- ---------------------------------------------------------------- platform
CREATE TABLE plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  max_students int,
  price_monthly numeric(12,2) NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'USD',
  features jsonb NOT NULL DEFAULT '{}',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE languages (
  code text PRIMARY KEY,           -- ar, en, tr ...
  name text NOT NULL,
  direction text NOT NULL DEFAULT 'ltr' CHECK (direction IN ('ltr','rtl')),
  is_active boolean NOT NULL DEFAULT true
);

CREATE TABLE platform_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE error_reports (
  id bigserial PRIMARY KEY,
  institution_id uuid,
  user_id uuid,
  source text NOT NULL,           -- api | mobile | dashboard
  message text NOT NULL,
  details jsonb NOT NULL DEFAULT '{}',
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE institutions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,      -- short code used at login / registration
  name text NOT NULL,
  type text NOT NULL CHECK (type IN ('school','university')),
  logo_file_id uuid,
  country text,
  city text,
  address text,
  phone text,
  email text,
  principal_user_id uuid,
  current_academic_year_id uuid,
  subscription_status text NOT NULL DEFAULT 'trial'
    CHECK (subscription_status IN ('trial','active','past_due','suspended','expired')),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER institutions_touch BEFORE UPDATE ON institutions FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

CREATE TABLE institution_settings (
  institution_id uuid PRIMARY KEY REFERENCES institutions(id) ON DELETE CASCADE,
  timezone text NOT NULL DEFAULT 'UTC',
  default_locale text NOT NULL DEFAULT 'ar',
  -- absence requests
  absence_lead_days int NOT NULL DEFAULT 1 CHECK (absence_lead_days >= 0),
  allow_emergency_absence boolean NOT NULL DEFAULT true,
  allow_student_absence_requests boolean NOT NULL DEFAULT false,
  document_required_reasons text[] NOT NULL DEFAULT '{}',
  admin_can_override_decision boolean NOT NULL DEFAULT true,
  -- attendance
  notify_parents_on_absence boolean NOT NULL DEFAULT true,
  notify_parents_on_late boolean NOT NULL DEFAULT false,
  -- accounts
  allow_self_registration boolean NOT NULL DEFAULT false,
  require_parental_consent_under int NOT NULL DEFAULT 13,
  -- notifications that users cannot switch off
  mandatory_notification_types text[] NOT NULL DEFAULT
    '{absence_request_decided,absence_recorded,timetable_changed,admin_message}',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES plans(id),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('trial','active','past_due','cancelled','expired')),
  starts_on date NOT NULL,
  ends_on date,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  subscription_id uuid REFERENCES subscriptions(id),
  amount numeric(12,2) NOT NULL,
  currency text NOT NULL DEFAULT 'USD',
  method text,
  reference text,
  paid_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- identity
CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid REFERENCES institutions(id) ON DELETE CASCADE, -- NULL only for super admins
  full_name text NOT NULL,
  email citext,
  phone text,                       -- E.164
  password_hash text,
  google_sub text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','pending','suspended')),
  locale text NOT NULL DEFAULT 'ar',
  notification_prefs jsonb NOT NULL DEFAULT '{}',
  must_change_password boolean NOT NULL DEFAULT false,
  last_login_at timestamptz,
  last_active_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (email IS NOT NULL OR phone IS NOT NULL)
);
-- No duplicate accounts for the same person inside one institution
CREATE UNIQUE INDEX users_email_per_inst ON users (coalesce(institution_id, '00000000-0000-0000-0000-000000000000'::uuid), email) WHERE email IS NOT NULL;
CREATE UNIQUE INDEX users_phone_per_inst ON users (coalesce(institution_id, '00000000-0000-0000-0000-000000000000'::uuid), phone) WHERE phone IS NOT NULL;
CREATE UNIQUE INDEX users_google_per_inst ON users (coalesce(institution_id, '00000000-0000-0000-0000-000000000000'::uuid), google_sub) WHERE google_sub IS NOT NULL;
CREATE TRIGGER users_touch BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION touch_updated_at();

ALTER TABLE institutions ADD CONSTRAINT institutions_principal_fk FOREIGN KEY (principal_user_id) REFERENCES users(id) ON DELETE SET NULL;

CREATE TABLE permissions (
  code text PRIMARY KEY,
  description text NOT NULL
);
CREATE TABLE role_permissions (
  role text NOT NULL,
  permission_code text NOT NULL REFERENCES permissions(code) ON DELETE CASCADE,
  PRIMARY KEY (role, permission_code)
);

CREATE TABLE user_roles (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('super_admin','school_principal','university_president','vice_principal',
                                     'supervisor','teacher','professor','student','parent','staff')),
  institution_id uuid REFERENCES institutions(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, role)
);

CREATE TABLE sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_hash text NOT NULL UNIQUE,
  user_agent text,
  ip text,
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE otp_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone text NOT NULL,
  code_hash text NOT NULL,
  attempts int NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX otp_codes_phone ON otp_codes (phone, created_at DESC);

CREATE TABLE login_attempts (
  id bigserial PRIMARY KEY,
  identifier text NOT NULL,
  ip text,
  success boolean NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX login_attempts_lookup ON login_attempts (identifier, created_at DESC);
CREATE INDEX login_attempts_ip ON login_attempts (ip, created_at DESC);

CREATE TABLE device_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  institution_id uuid REFERENCES institutions(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  platform text NOT NULL CHECK (platform IN ('android','ios','web')),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- files
CREATE TABLE files (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  uploaded_by uuid NOT NULL REFERENCES users(id),
  original_name text NOT NULL,
  mime_type text NOT NULL,
  size_bytes bigint NOT NULL,
  storage_key text NOT NULL,
  is_sensitive boolean NOT NULL DEFAULT false,   -- medical reports etc.
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- academic structure
CREATE TABLE academic_years (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  name text NOT NULL,
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  is_current boolean NOT NULL DEFAULT false,
  UNIQUE (institution_id, name)
);
CREATE TABLE semesters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  academic_year_id uuid NOT NULL REFERENCES academic_years(id) ON DELETE CASCADE,
  name text NOT NULL,
  starts_on date NOT NULL,
  ends_on date NOT NULL
);
CREATE TABLE holidays (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  name text NOT NULL,
  starts_on date NOT NULL,
  ends_on date NOT NULL
);
-- school
CREATE TABLE stages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  name text NOT NULL,
  sort int NOT NULL DEFAULT 0,
  UNIQUE (institution_id, name)
);
-- university
CREATE TABLE colleges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  name text NOT NULL,
  UNIQUE (institution_id, name)
);
CREATE TABLE departments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  college_id uuid REFERENCES colleges(id) ON DELETE CASCADE,
  name text NOT NULL,
  UNIQUE (institution_id, college_id, name)
);
-- "class" = school grade (stage_id) or university study year in a department (department_id)
CREATE TABLE classes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  stage_id uuid REFERENCES stages(id) ON DELETE SET NULL,
  department_id uuid REFERENCES departments(id) ON DELETE CASCADE,
  name text NOT NULL,
  level int NOT NULL DEFAULT 1,
  UNIQUE (institution_id, department_id, name)
);
CREATE TABLE rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  name text NOT NULL,
  kind text NOT NULL DEFAULT 'classroom' CHECK (kind IN ('classroom','hall','lab','other')),
  capacity int,
  UNIQUE (institution_id, name)
);
CREATE TABLE subjects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  name text NOT NULL,
  code text,
  department_id uuid REFERENCES departments(id) ON DELETE SET NULL,
  credits numeric(4,1),
  UNIQUE (institution_id, name)
);

-- ---------------------------------------------------------------- people profiles
CREATE TABLE teachers (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  employee_no text,
  specialization text,
  UNIQUE (institution_id, employee_no)
);
CREATE TABLE parents (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE
);

-- section = school "شعبة" or university group
CREATE TABLE sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  academic_year_id uuid REFERENCES academic_years(id) ON DELETE SET NULL,
  name text NOT NULL,
  homeroom_teacher_id uuid REFERENCES users(id) ON DELETE SET NULL,
  UNIQUE (class_id, academic_year_id, name)
);

CREATE TABLE students (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  student_no text,
  date_of_birth date,
  is_minor boolean NOT NULL DEFAULT true,
  parental_consent_at timestamptz,
  parental_consent_by uuid REFERENCES users(id),
  UNIQUE (institution_id, student_no)
);

-- university course offering: subject taught to a class (study year) in a semester
CREATE TABLE courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  class_id uuid REFERENCES classes(id) ON DELETE CASCADE,
  semester_id uuid REFERENCES semesters(id) ON DELETE SET NULL,
  title text,
  UNIQUE (subject_id, class_id, semester_id)
);

CREATE TABLE parent_student_relations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  parent_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  relation text NOT NULL DEFAULT 'guardian' CHECK (relation IN ('father','mother','guardian')),
  verified_at timestamptz,          -- only verified links grant access
  verified_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (parent_user_id, student_user_id)
);

CREATE TABLE enrollments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  student_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  section_id uuid NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','transferred','graduated','withdrawn')),
  enrolled_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (student_user_id, section_id)
);
-- a student has at most one active section
CREATE UNIQUE INDEX enrollments_one_active ON enrollments (student_user_id) WHERE status = 'active';

CREATE TABLE teacher_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  teacher_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  section_id uuid NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  planned_assignments int,           -- expected tasks per term (subject plan)
  planned_exams int,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (teacher_user_id, section_id, subject_id)
);

-- ---------------------------------------------------------------- timetable
CREATE TABLE timetables (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  section_id uuid NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
  semester_id uuid REFERENCES semesters(id) ON DELETE SET NULL,
  name text NOT NULL DEFAULT 'default',
  is_active boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX timetables_one_active ON timetables (section_id) WHERE is_active;

CREATE TABLE timetable_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  timetable_id uuid NOT NULL REFERENCES timetables(id) ON DELETE CASCADE,
  day_of_week int CHECK (day_of_week BETWEEN 0 AND 6),   -- 0 = Sunday
  specific_date date,                                    -- one-off change for a date
  period_no int NOT NULL CHECK (period_no > 0),
  subject_id uuid NOT NULL REFERENCES subjects(id),
  teacher_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  room_id uuid REFERENCES rooms(id) ON DELETE SET NULL,
  starts_at time NOT NULL,
  ends_at time NOT NULL,
  CHECK (ends_at > starts_at),
  CHECK (day_of_week IS NOT NULL OR specific_date IS NOT NULL)
);
CREATE UNIQUE INDEX timetable_periods_slot ON timetable_periods
  (timetable_id, coalesce(day_of_week, -1), coalesce(specific_date, '1900-01-01'::date), period_no);

-- ---------------------------------------------------------------- assignments (homework)
CREATE TABLE assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  teacher_user_id uuid NOT NULL REFERENCES users(id),
  section_id uuid NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES subjects(id),
  title text NOT NULL,
  description text,
  instructions text,
  max_score numeric(6,2) NOT NULL DEFAULT 100,
  published_at timestamptz NOT NULL DEFAULT now(),
  due_at timestamptz NOT NULL,
  reminder_sent_at timestamptz,
  is_deleted boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX assignments_section ON assignments (section_id, published_at DESC);
CREATE TABLE assignment_attachments (
  assignment_id uuid NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  file_id uuid NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  PRIMARY KEY (assignment_id, file_id)
);
CREATE TABLE assignment_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  assignment_id uuid NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  student_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  answer_text text,
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','late','graded','returned')),
  submitted_at timestamptz NOT NULL DEFAULT now(),
  score numeric(6,2),
  feedback text,
  graded_by uuid REFERENCES users(id),
  graded_at timestamptz,
  UNIQUE (assignment_id, student_user_id)
);
CREATE TABLE submission_attachments (
  submission_id uuid NOT NULL REFERENCES assignment_submissions(id) ON DELETE CASCADE,
  file_id uuid NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  PRIMARY KEY (submission_id, file_id)
);

-- ---------------------------------------------------------------- exams
CREATE TABLE exams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  teacher_user_id uuid NOT NULL REFERENCES users(id),
  section_id uuid NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES subjects(id),
  title text NOT NULL,
  instructions text,
  duration_minutes int NOT NULL CHECK (duration_minutes > 0),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  max_attempts int NOT NULL DEFAULT 1,
  results_visibility text NOT NULL DEFAULT 'after_publish' CHECK (results_visibility IN ('immediate','after_publish')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published','closed')),
  results_published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);
CREATE TABLE exam_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  exam_id uuid NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('mcq','true_false','text','file')),
  prompt text NOT NULL,
  image_file_id uuid REFERENCES files(id) ON DELETE SET NULL,
  options jsonb,                 -- for mcq: ["a","b","c"]
  correct_answer jsonb,          -- mcq: index, true_false: boolean
  points numeric(6,2) NOT NULL DEFAULT 1,
  sort int NOT NULL DEFAULT 0
);
CREATE TABLE exam_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  exam_id uuid NOT NULL REFERENCES exams(id) ON DELETE CASCADE,
  student_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  attempt_no int NOT NULL DEFAULT 1,
  started_at timestamptz NOT NULL DEFAULT now(),
  deadline_at timestamptz NOT NULL,
  submitted_at timestamptz,
  answers jsonb NOT NULL DEFAULT '{}',    -- {question_id: answer | {file_id}}
  question_scores jsonb NOT NULL DEFAULT '{}',
  auto_score numeric(8,2),
  manual_score numeric(8,2),
  total_score numeric(8,2),
  status text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress','submitted','graded')),
  UNIQUE (exam_id, student_user_id, attempt_no)
);

-- ---------------------------------------------------------------- grades
CREATE TABLE grades (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  student_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES subjects(id),
  section_id uuid REFERENCES sections(id) ON DELETE SET NULL,
  semester_id uuid REFERENCES semesters(id) ON DELETE SET NULL,
  source text NOT NULL CHECK (source IN ('assignment','exam','manual','term_report','evaluation')),
  source_id uuid,
  title text NOT NULL,
  score numeric(8,2) NOT NULL,
  max_score numeric(8,2) NOT NULL,
  comment text,
  visible_to_parent boolean NOT NULL DEFAULT true,
  entered_by uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (score >= 0 AND score <= max_score)
);
CREATE UNIQUE INDEX grades_source_unique ON grades (student_user_id, source, source_id) WHERE source_id IS NOT NULL;

CREATE TABLE certificates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  student_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title text NOT NULL,
  file_id uuid REFERENCES files(id),
  issued_by uuid NOT NULL REFERENCES users(id),
  issued_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- attendance
CREATE TABLE attendance (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  student_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  section_id uuid REFERENCES sections(id) ON DELETE SET NULL,
  date date NOT NULL,
  timetable_period_id uuid REFERENCES timetable_periods(id) ON DELETE SET NULL, -- NULL = whole day
  status text NOT NULL CHECK (status IN ('present','absent','late','excused','unexcused','excused_approved')),
  note text,
  absence_request_id uuid,
  recorded_by uuid NOT NULL REFERENCES users(id),
  recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX attendance_unique ON attendance
  (student_user_id, date, (coalesce(timetable_period_id, '00000000-0000-0000-0000-000000000000'::uuid)));
CREATE INDEX attendance_section_date ON attendance (section_id, date);

-- ---------------------------------------------------------------- absence requests
CREATE TABLE absence_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  student_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  submitted_by uuid NOT NULL REFERENCES users(id),
  section_id uuid REFERENCES sections(id) ON DELETE SET NULL,
  kind text NOT NULL DEFAULT 'advance' CHECK (kind IN ('advance','emergency')),
  scope text NOT NULL DEFAULT 'full_day' CHECK (scope IN ('full_day','lecture')),
  absence_date date NOT NULL,
  timetable_period_id uuid REFERENCES timetable_periods(id) ON DELETE SET NULL,
  subject_id uuid REFERENCES subjects(id),
  professor_user_id uuid REFERENCES users(id),
  reason text NOT NULL CHECK (reason IN ('illness','doctor_visit','family','travel','official_appointment','personal','other')),
  details text,
  status text NOT NULL DEFAULT 'pending'
    CHECK (status IN ('draft','submitting','pending','approved','rejected','cancelled','needs_admin_review')),
  submitted_at timestamptz,
  decided_by uuid REFERENCES users(id),
  decided_at timestamptz,
  decision_note text,
  version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (scope = 'full_day' OR timetable_period_id IS NOT NULL)
);
CREATE INDEX absence_requests_status ON absence_requests (institution_id, status, absence_date);
CREATE TRIGGER absence_requests_touch BEFORE UPDATE ON absence_requests FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
ALTER TABLE attendance ADD CONSTRAINT attendance_absence_fk FOREIGN KEY (absence_request_id) REFERENCES absence_requests(id) ON DELETE SET NULL;

CREATE TABLE absence_attachments (
  absence_request_id uuid NOT NULL REFERENCES absence_requests(id) ON DELETE CASCADE,
  file_id uuid NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  PRIMARY KEY (absence_request_id, file_id)
);
-- full history of every decision on a request (approvals, rejections, reopen, cancel)
CREATE TABLE absence_request_events (
  id bigserial PRIMARY KEY,
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  absence_request_id uuid NOT NULL REFERENCES absence_requests(id) ON DELETE CASCADE,
  actor_user_id uuid NOT NULL REFERENCES users(id),
  action text NOT NULL,
  from_status text,
  to_status text NOT NULL,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------- communication
CREATE TABLE announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  author_user_id uuid NOT NULL REFERENCES users(id),
  scope text NOT NULL CHECK (scope IN ('institution','section','department')),
  section_id uuid REFERENCES sections(id) ON DELETE CASCADE,
  department_id uuid REFERENCES departments(id) ON DELETE CASCADE,
  audience text[] NOT NULL DEFAULT '{}',    -- empty = everyone in scope; else roles
  title text NOT NULL,
  body text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE announcement_attachments (
  announcement_id uuid NOT NULL REFERENCES announcements(id) ON DELETE CASCADE,
  file_id uuid NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  PRIMARY KEY (announcement_id, file_id)
);
CREATE TABLE messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  sender_user_id uuid NOT NULL REFERENCES users(id),
  recipient_user_id uuid NOT NULL REFERENCES users(id),
  body text NOT NULL,
  file_id uuid REFERENCES files(id),
  is_hidden boolean NOT NULL DEFAULT false,   -- hidden by moderator
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX messages_pair ON messages (institution_id, sender_user_id, recipient_user_id, created_at);
CREATE TABLE message_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  message_id uuid NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  reporter_user_id uuid NOT NULL REFERENCES users(id),
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','dismissed','actioned')),
  handled_by uuid REFERENCES users(id),
  handled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (message_id, reporter_user_id)
);
CREATE TABLE user_blocks (
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  blocker_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  blocked_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_user_id, blocked_user_id)
);

CREATE TABLE notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid REFERENCES institutions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  data jsonb NOT NULL DEFAULT '{}',
  read_at timestamptz,
  pushed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notifications_user ON notifications (user_id, created_at DESC);

-- ---------------------------------------------------------------- audit log (append-only)
CREATE TABLE audit_logs (
  id bigserial PRIMARY KEY,
  institution_id uuid REFERENCES institutions(id) ON DELETE SET NULL,
  actor_user_id uuid,
  actor_name text,
  actor_roles text[],
  action text NOT NULL,
  entity_type text,
  entity_id text,
  details jsonb NOT NULL DEFAULT '{}',
  ip text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_inst ON audit_logs (institution_id, created_at DESC);
CREATE INDEX audit_logs_actor ON audit_logs (actor_user_id, created_at DESC);

CREATE OR REPLACE FUNCTION audit_logs_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only (% not allowed)', TG_OP USING ERRCODE = 'insufficient_privilege';
END $$;
CREATE TRIGGER audit_logs_no_update BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION audit_logs_immutable();
CREATE TRIGGER audit_logs_no_truncate BEFORE TRUNCATE ON audit_logs
  FOR EACH STATEMENT EXECUTE FUNCTION audit_logs_immutable();

-- ---------------------------------------------------------------- row level security
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'institution_settings','subscriptions','payments','files','academic_years','semesters','holidays',
    'stages','colleges','departments','classes','rooms','subjects','teachers','parents','sections',
    'students','courses','parent_student_relations','enrollments','teacher_assignments','timetables',
    'timetable_periods','assignments','assignment_attachments','assignment_submissions',
    'submission_attachments','exams','exam_questions','exam_attempts','grades','certificates',
    'attendance','absence_requests','absence_attachments','absence_request_events','announcements',
    'announcement_attachments','messages','message_reports','user_blocks'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (app_bypass() OR institution_id = app_tenant()) WITH CHECK (app_bypass() OR institution_id = app_tenant())', t);
  END LOOP;
END $$;

-- users / notifications / audit_logs / device_tokens / institutions: institution_id may be NULL (platform rows)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE users FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON users USING (app_bypass() OR institution_id = app_tenant() OR id = app_user())
  WITH CHECK (app_bypass() OR institution_id = app_tenant() OR (id = app_user() AND institution_id IS NULL));

ALTER TABLE user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_roles FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON user_roles USING (app_bypass() OR institution_id = app_tenant())
  WITH CHECK (app_bypass() OR (institution_id = app_tenant() AND role <> 'super_admin'));

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON notifications USING (app_bypass() OR institution_id = app_tenant() OR user_id = app_user())
  WITH CHECK (app_bypass() OR institution_id = app_tenant());

ALTER TABLE device_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE device_tokens FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON device_tokens USING (app_bypass() OR institution_id = app_tenant())
  WITH CHECK (app_bypass() OR institution_id = app_tenant());

ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs FORCE ROW LEVEL SECURITY;
CREATE POLICY audit_read ON audit_logs FOR SELECT USING (app_bypass() OR institution_id = app_tenant());
CREATE POLICY audit_insert ON audit_logs FOR INSERT WITH CHECK (app_bypass() OR institution_id = app_tenant());

ALTER TABLE institutions ENABLE ROW LEVEL SECURITY;
ALTER TABLE institutions FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_read ON institutions FOR SELECT USING (app_bypass() OR id = app_tenant());
CREATE POLICY tenant_update ON institutions FOR UPDATE USING (app_bypass() OR id = app_tenant());
CREATE POLICY platform_insert ON institutions FOR INSERT WITH CHECK (app_bypass());
CREATE POLICY platform_delete ON institutions FOR DELETE USING (app_bypass());
