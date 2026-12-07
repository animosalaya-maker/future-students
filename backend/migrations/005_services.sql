-- Phase 6 service modules: fees & invoices, school transport, library, admissions,
-- staff / HR (profiles + leave), room & lab bookings.
-- Every table is institution-owned and protected by the same tenant_isolation RLS policy as 001.

-- ------------------------------------------------------------ settings
ALTER TABLE institution_settings
  ADD COLUMN currency text NOT NULL DEFAULT 'USD' CHECK (currency ~ '^[A-Z]{3}$'),
  ADD COLUMN fee_reminder_days int NOT NULL DEFAULT 3 CHECK (fee_reminder_days BETWEEN 0 AND 60),
  ADD COLUMN library_max_loans int NOT NULL DEFAULT 3 CHECK (library_max_loans BETWEEN 0 AND 100),
  ADD COLUMN library_loan_days int NOT NULL DEFAULT 14 CHECK (library_loan_days BETWEEN 1 AND 365),
  ADD COLUMN annual_leave_days int NOT NULL DEFAULT 14 CHECK (annual_leave_days BETWEEN 0 AND 365),
  ADD COLUMN bookings_need_approval boolean NOT NULL DEFAULT false,
  ADD COLUMN admissions_open boolean NOT NULL DEFAULT true;

-- per-institution running numbers (invoice, receipt, refund, application)
CREATE TABLE service_counters (
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  kind text NOT NULL,
  last_value bigint NOT NULL DEFAULT 0,
  PRIMARY KEY (institution_id, kind)
);

-- ------------------------------------------------------------ fees & invoices
CREATE TABLE fee_types (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  name text NOT NULL,
  category text NOT NULL CHECK (category IN ('tuition','transport','books','uniform','exam','other')),
  default_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (default_amount >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (institution_id, name)
);

-- a fee plan: what a class / stage pays in a year, split into installments
CREATE TABLE fee_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  name text NOT NULL,
  academic_year_id uuid REFERENCES academic_years(id) ON DELETE SET NULL,
  class_id uuid REFERENCES classes(id) ON DELETE SET NULL,
  stage_id uuid REFERENCES stages(id) ON DELETE SET NULL,
  currency text NOT NULL,
  total_amount numeric(12,2) NOT NULL CHECK (total_amount >= 0),
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (institution_id, name)
);
CREATE TABLE fee_plan_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES fee_plans(id) ON DELETE CASCADE,
  fee_type_id uuid NOT NULL REFERENCES fee_types(id),
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  UNIQUE (plan_id, fee_type_id)
);
CREATE TABLE fee_plan_installments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES fee_plans(id) ON DELETE CASCADE,
  seq int NOT NULL CHECK (seq > 0),
  label text,
  due_on date NOT NULL,
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),
  UNIQUE (plan_id, seq)
);

-- a plan assigned to a student, with an optional discount (scholarship, sibling ...)
CREATE TABLE student_fee_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  student_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id uuid NOT NULL REFERENCES fee_plans(id),
  discount_type text NOT NULL DEFAULT 'none' CHECK (discount_type IN ('none','percent','fixed')),
  discount_value numeric(12,2) NOT NULL DEFAULT 0 CHECK (discount_value >= 0),
  discount_category text CHECK (discount_category IN ('scholarship','sibling','staff_child','merit','other')),
  discount_reason text,
  gross_amount numeric(12,2) NOT NULL,
  discount_amount numeric(12,2) NOT NULL DEFAULT 0,
  net_amount numeric(12,2) NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','cancelled')),
  assigned_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (discount_amount >= 0 AND discount_amount <= gross_amount AND net_amount = gross_amount - discount_amount)
);
CREATE UNIQUE INDEX student_fee_plans_once ON student_fee_plans (student_user_id, plan_id) WHERE status = 'active';

CREATE TABLE invoices (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  number text NOT NULL,
  student_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  student_fee_plan_id uuid REFERENCES student_fee_plans(id) ON DELETE SET NULL,
  installment_seq int,
  fee_type_id uuid REFERENCES fee_types(id) ON DELETE SET NULL,
  description text NOT NULL,
  currency text NOT NULL,
  amount numeric(12,2) NOT NULL CHECK (amount >= 0),          -- before discount
  discount numeric(12,2) NOT NULL DEFAULT 0 CHECK (discount >= 0),
  total numeric(12,2) NOT NULL CHECK (total >= 0),              -- amount - discount (what is owed)
  paid_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0), -- payments minus refunds
  due_on date NOT NULL,
  status text NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid','partially_paid','paid','overdue','cancelled')),
  issued_at timestamptz NOT NULL DEFAULT now(),
  cancelled_at timestamptz,
  cancel_reason text,
  reminder_due_sent_at timestamptz,       -- "due in N days" reminder (once)
  reminder_overdue_sent_at timestamptz,   -- "overdue" reminder (once)
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  UNIQUE (institution_id, number),
  CHECK (total = amount - discount),
  CHECK (paid_amount <= total)
);
CREATE INDEX invoices_student ON invoices (student_user_id, due_on);
CREATE INDEX invoices_open ON invoices (institution_id, due_on) WHERE status IN ('unpaid','partially_paid','overdue');

CREATE TABLE fee_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  invoice_id uuid NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
  student_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'payment' CHECK (kind IN ('payment','refund')),
  receipt_no text NOT NULL,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  currency text NOT NULL,
  method text NOT NULL CHECK (method IN ('cash','bank','card','online')),
  reference text,
  notes text,
  refund_of uuid REFERENCES fee_payments(id),
  received_by uuid REFERENCES users(id) ON DELETE SET NULL,
  paid_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (institution_id, receipt_no),
  CHECK ((kind = 'refund') = (refund_of IS NOT NULL))
);
CREATE INDEX fee_payments_invoice ON fee_payments (invoice_id);
CREATE INDEX fee_payments_student ON fee_payments (student_user_id, paid_at);

-- ------------------------------------------------------------ school transport
CREATE TABLE buses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  name text NOT NULL,
  plate text NOT NULL,
  capacity int NOT NULL CHECK (capacity > 0),
  driver_name text,
  driver_phone text,
  escort_user_id uuid REFERENCES users(id) ON DELETE SET NULL,   -- supervisor riding the bus (may record trips)
  escort_name text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (institution_id, plate)
);
CREATE TABLE bus_routes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  name text NOT NULL,
  bus_id uuid REFERENCES buses(id) ON DELETE SET NULL,
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (institution_id, name)
);
CREATE TABLE bus_stops (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  route_id uuid NOT NULL REFERENCES bus_routes(id) ON DELETE CASCADE,
  seq int NOT NULL CHECK (seq > 0),
  name text NOT NULL,
  pickup_time time,     -- morning (to school)
  dropoff_time time,    -- afternoon (back home)
  lat numeric(9,6) CHECK (lat BETWEEN -90 AND 90),
  lng numeric(9,6) CHECK (lng BETWEEN -180 AND 180)
);
CREATE INDEX bus_stops_route ON bus_stops (route_id, seq);
CREATE TABLE transport_assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  student_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  route_id uuid NOT NULL REFERENCES bus_routes(id) ON DELETE CASCADE,
  stop_id uuid NOT NULL REFERENCES bus_stops(id),
  is_active boolean NOT NULL DEFAULT true,
  assigned_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  ended_at timestamptz
);
CREATE UNIQUE INDEX transport_assignments_one_active ON transport_assignments (student_user_id) WHERE is_active;
CREATE TABLE bus_trips (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  route_id uuid NOT NULL REFERENCES bus_routes(id) ON DELETE CASCADE,
  bus_id uuid REFERENCES buses(id) ON DELETE SET NULL,
  trip_date date NOT NULL,
  direction text NOT NULL CHECK (direction IN ('to_school','from_school')),
  status text NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress','completed')),
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  started_by uuid REFERENCES users(id) ON DELETE SET NULL,
  UNIQUE (route_id, trip_date, direction)
);
CREATE TABLE bus_trip_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  trip_id uuid NOT NULL REFERENCES bus_trips(id) ON DELETE CASCADE,
  student_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status text NOT NULL CHECK (status IN ('boarded','absent','dropped_off')),
  recorded_by uuid REFERENCES users(id) ON DELETE SET NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (trip_id, student_user_id)
);
CREATE TABLE bus_trip_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  trip_id uuid NOT NULL REFERENCES bus_trips(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('started','delay','message','completed')),
  delay_minutes int,
  message text,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------ library
CREATE TABLE library_books (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  title text NOT NULL,
  author text,
  isbn text,
  category text,
  publisher text,
  published_year int,
  description text,
  copies_total int NOT NULL DEFAULT 1 CHECK (copies_total >= 0),   -- 0 = e-book only
  digital_file_id uuid REFERENCES files(id) ON DELETE SET NULL,     -- e-book (PDF) readable by every member
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX library_books_digital ON library_books (digital_file_id) WHERE digital_file_id IS NOT NULL;
CREATE TABLE library_loans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  book_id uuid NOT NULL REFERENCES library_books(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  loaned_at timestamptz NOT NULL DEFAULT now(),
  due_on date NOT NULL,
  returned_at timestamptz,
  renew_count int NOT NULL DEFAULT 0,
  loaned_by uuid REFERENCES users(id) ON DELETE SET NULL,
  returned_to uuid REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX library_loans_open ON library_loans (user_id) WHERE returned_at IS NULL;
CREATE INDEX library_loans_book_open ON library_loans (book_id) WHERE returned_at IS NULL;
CREATE TABLE library_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  book_id uuid NOT NULL REFERENCES library_books(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','ready','fulfilled','cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  ready_at timestamptz,
  closed_at timestamptz
);
CREATE UNIQUE INDEX library_reservations_once ON library_reservations (book_id, user_id) WHERE status IN ('waiting','ready');

-- ------------------------------------------------------------ admissions
CREATE TABLE admission_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  number text NOT NULL,
  child_name text NOT NULL,
  date_of_birth date NOT NULL,
  gender text CHECK (gender IN ('male','female')),
  desired_class_id uuid REFERENCES classes(id) ON DELETE SET NULL,
  desired_stage_id uuid REFERENCES stages(id) ON DELETE SET NULL,
  desired_level text,
  previous_school text,
  guardian_name text NOT NULL,
  guardian_relation text NOT NULL DEFAULT 'guardian' CHECK (guardian_relation IN ('father','mother','guardian')),
  guardian_phone text NOT NULL,
  guardian_email citext,
  applicant_notes text,
  status text NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted','under_review','interview_scheduled','accepted','rejected','waitlisted','enrolled')),
  interview_at timestamptz,
  interview_location text,
  staff_notes text,
  student_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  parent_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  submitted_ip text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (institution_id, number)
);
CREATE INDEX admission_applications_status ON admission_applications (institution_id, status, created_at);
CREATE TABLE admission_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  application_id uuid NOT NULL REFERENCES admission_applications(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  action text NOT NULL,
  from_status text,
  to_status text,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- documents are uploaded by staff after receiving them (no anonymous uploads)
CREATE TABLE admission_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  application_id uuid NOT NULL REFERENCES admission_applications(id) ON DELETE CASCADE,
  file_id uuid NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'other' CHECK (kind IN ('birth_certificate','id_card','previous_report','photo','medical','other')),
  added_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (application_id, file_id)
);

-- ------------------------------------------------------------ staff / HR
CREATE TABLE staff_profiles (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  employee_no text,
  job_title text,
  department text,
  hire_date date,
  contract_type text CHECK (contract_type IN ('full_time','part_time','contract','temporary','volunteer')),
  salary numeric(12,2) CHECK (salary >= 0),       -- visible to the principal only
  annual_leave_days int CHECK (annual_leave_days BETWEEN 0 AND 365),  -- NULL = institution default
  notes text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (institution_id, employee_no)
);
CREATE TABLE leave_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('annual','sick','emergency','unpaid')),
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  days int NOT NULL CHECK (days > 0),
  reason text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected','cancelled')),
  decided_by uuid REFERENCES users(id) ON DELETE SET NULL,
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_on >= starts_on)
);
CREATE INDEX leave_requests_user ON leave_requests (user_id, starts_on);
CREATE TABLE leave_attachments (
  leave_request_id uuid NOT NULL REFERENCES leave_requests(id) ON DELETE CASCADE,
  file_id uuid NOT NULL REFERENCES files(id) ON DELETE CASCADE,
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  PRIMARY KEY (leave_request_id, file_id)
);

-- ------------------------------------------------------------ room & lab bookings
CREATE TABLE room_bookings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  room_id uuid NOT NULL REFERENCES rooms(id) ON DELETE CASCADE,
  booked_by uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  booking_date date NOT NULL,          -- institution local date
  starts_at time NOT NULL,             -- institution local time
  ends_at time NOT NULL,
  purpose text NOT NULL,
  status text NOT NULL DEFAULT 'approved' CHECK (status IN ('pending','approved','rejected','cancelled')),
  decided_by uuid REFERENCES users(id) ON DELETE SET NULL,
  decided_at timestamptz,
  decision_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);
CREATE INDEX room_bookings_day ON room_bookings (room_id, booking_date) WHERE status IN ('pending','approved');

-- ------------------------------------------------------------ row level security
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'service_counters','fee_types','fee_plans','fee_plan_items','fee_plan_installments','student_fee_plans',
    'invoices','fee_payments','buses','bus_routes','bus_stops','transport_assignments','bus_trips',
    'bus_trip_records','bus_trip_events','library_books','library_loans','library_reservations',
    'admission_applications','admission_events','admission_documents','staff_profiles','leave_requests',
    'leave_attachments','room_bookings'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (app_bypass() OR institution_id = app_tenant()) WITH CHECK (app_bypass() OR institution_id = app_tenant())', t);
  END LOOP;
END $$;
