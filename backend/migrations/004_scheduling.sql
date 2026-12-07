-- Education levels, subject plans, teacher constraints, bell schedule, automatic timetable generation,
-- teacher absences and substitutions.

-- ------------------------------------------------------------ levels
ALTER TABLE stages
  ADD COLUMN kind text NOT NULL DEFAULT 'other'
    CHECK (kind IN ('kindergarten','primary','basic','middle','secondary','baccalaureate','other'));
ALTER TABLE classes
  ADD COLUMN track text CHECK (track IN ('general','scientific','literary','vocational','technical'));

-- ------------------------------------------------------------ school week & bell schedule
ALTER TABLE institution_settings
  ADD COLUMN school_days int[] NOT NULL DEFAULT '{0,1,2,3,4}',     -- 0 = Sunday
  ADD COLUMN periods_per_day int NOT NULL DEFAULT 6 CHECK (periods_per_day BETWEEN 1 AND 14),
  ADD COLUMN substitution_notify_parents boolean NOT NULL DEFAULT false,
  ADD COLUMN max_substitutions_per_teacher_day int NOT NULL DEFAULT 2;

-- period times; stage_id NULL = institution default, else timings for one stage (e.g. kindergarten ends earlier)
CREATE TABLE bell_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  stage_id uuid REFERENCES stages(id) ON DELETE CASCADE,
  period_no int NOT NULL CHECK (period_no > 0),
  starts_at time NOT NULL,
  ends_at time NOT NULL CHECK (ends_at > starts_at)
);
CREATE UNIQUE INDEX bell_periods_slot ON bell_periods (institution_id, coalesce(stage_id, '00000000-0000-0000-0000-000000000000'::uuid), period_no);

-- ------------------------------------------------------------ subject plans (curriculum hours)
-- how many periods per week a subject has in a class (applies to all its sections)
CREATE TABLE class_subject_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  class_id uuid NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  periods_per_week int NOT NULL CHECK (periods_per_week BETWEEN 1 AND 30),
  max_per_day int NOT NULL DEFAULT 2 CHECK (max_per_day BETWEEN 1 AND 8),
  allow_double boolean NOT NULL DEFAULT false,          -- two consecutive periods allowed (labs, sports)
  room_kind text CHECK (room_kind IN ('classroom','hall','lab','other')),
  prefer_morning boolean NOT NULL DEFAULT false,         -- hard subjects early in the day
  UNIQUE (class_id, subject_id)
);

-- per teacher-class-subject override of the weekly count (e.g. "English teacher: 3 periods this year")
ALTER TABLE teacher_assignments ADD COLUMN periods_per_week int CHECK (periods_per_week BETWEEN 0 AND 30);

-- ------------------------------------------------------------ teacher constraints
ALTER TABLE teachers
  ADD COLUMN max_periods_per_week int CHECK (max_periods_per_week BETWEEN 0 AND 60),
  ADD COLUMN max_periods_per_day int CHECK (max_periods_per_day BETWEEN 0 AND 14),
  ADD COLUMN work_days int[];                            -- NULL = every school day; e.g. {2} = comes once a week

-- slots a teacher cannot teach (period_no NULL = the whole day)
CREATE TABLE teacher_unavailability (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  teacher_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day_of_week int NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  period_no int CHECK (period_no > 0),
  note text
);
CREATE UNIQUE INDEX teacher_unavailability_slot ON teacher_unavailability (teacher_user_id, day_of_week, coalesce(period_no, 0));

-- ------------------------------------------------------------ generation runs
ALTER TABLE timetable_periods ADD COLUMN locked boolean NOT NULL DEFAULT false;  -- kept as-is by the generator
-- a dated period with replaces_day = true replaces the whole weekly day of that class (one-off week timetables)
ALTER TABLE timetable_periods ADD COLUMN replaces_day boolean NOT NULL DEFAULT false;

CREATE TABLE timetable_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  created_by uuid NOT NULL REFERENCES users(id),
  scope text NOT NULL CHECK (scope IN ('weekly','week')),
  week_start date,                                       -- scope = week: one-off timetable for that week only
  section_ids uuid[] NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','applied','discarded')),
  stats jsonb NOT NULL DEFAULT '{}',
  unplaced jsonb NOT NULL DEFAULT '[]',
  warnings jsonb NOT NULL DEFAULT '[]',
  created_at timestamptz NOT NULL DEFAULT now(),
  applied_at timestamptz,
  CHECK (scope = 'weekly' OR week_start IS NOT NULL)
);
CREATE TABLE timetable_run_periods (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  run_id uuid NOT NULL REFERENCES timetable_runs(id) ON DELETE CASCADE,
  section_id uuid NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
  day_of_week int NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
  period_no int NOT NULL,
  subject_id uuid NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  teacher_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  room_id uuid REFERENCES rooms(id) ON DELETE SET NULL,
  starts_at time NOT NULL,
  ends_at time NOT NULL,
  locked boolean NOT NULL DEFAULT false
);
CREATE INDEX timetable_run_periods_run ON timetable_run_periods (run_id, section_id);

-- ------------------------------------------------------------ teacher absences & substitutions
CREATE TABLE teacher_absences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  teacher_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  starts_on date NOT NULL,
  ends_on date NOT NULL CHECK (ends_on >= starts_on),
  period_nos int[],                                       -- NULL = whole days
  reason text,
  source text NOT NULL DEFAULT 'admin' CHECK (source IN ('admin','leave','self')),
  leave_id uuid,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','cancelled')),
  created_by uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX teacher_absences_dates ON teacher_absences (teacher_user_id, starts_on, ends_on) WHERE status = 'active';

CREATE TABLE substitutions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  institution_id uuid NOT NULL REFERENCES institutions(id) ON DELETE CASCADE,
  absence_id uuid NOT NULL REFERENCES teacher_absences(id) ON DELETE CASCADE,
  date date NOT NULL,
  timetable_period_id uuid NOT NULL REFERENCES timetable_periods(id) ON DELETE CASCADE,
  section_id uuid NOT NULL REFERENCES sections(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  period_no int NOT NULL,
  starts_at time NOT NULL,
  ends_at time NOT NULL,
  original_teacher_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  substitute_teacher_id uuid REFERENCES users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','assigned','free_period','cancelled')),
  note text,
  assigned_by uuid REFERENCES users(id),
  assigned_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX substitutions_slot ON substitutions (timetable_period_id, date) WHERE status <> 'cancelled';
CREATE INDEX substitutions_sub_teacher ON substitutions (substitute_teacher_id, date);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['bell_periods','class_subject_plans','teacher_unavailability','timetable_runs',
                           'timetable_run_periods','teacher_absences','substitutions'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (app_bypass() OR institution_id = app_tenant()) WITH CHECK (app_bypass() OR institution_id = app_tenant())', t);
  END LOOP;
END $$;
